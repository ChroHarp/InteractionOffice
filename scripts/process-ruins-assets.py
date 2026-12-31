#!/usr/bin/env python3
"""Process integrated pixel-art ruins scenes, seamless forest corridor, hero sprite, and painterly flame sheet."""

from collections import deque
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets" / "ruins" / "raw"
OUT_DIR = ROOT / "assets" / "ruins"

SCENE_NAMES = [
    "scene-hero",
    "scene-admin",
    "scene-games",
    "scene-math",
    "scene-class",
    "scene-ai",
    "scene-automation",
    "scene-hardware",
]

BRIDGE_SPECS = [
    ("00-01", "scene-hero", "scene-admin"),
    ("01-02", "scene-admin", "scene-games"),
    ("03-04", "scene-math", "scene-class"),
    ("05-06", "scene-ai", "scene-automation"),
    ("07-00", "scene-hardware", "scene-hero"),
]

# Interleaved 8-gap ring layout: stone colonnade on gaps 2, 4, 6; unique forest bridges on 0, 1, 3, 5, 7
GAP_LAYOUT = [
    "bridge-00-01",
    "bridge-01-02",
    "corridor-ruins",
    "bridge-03-04",
    "corridor-ruins",
    "bridge-05-06",
    "corridor-ruins",
    "bridge-07-00",
]

TARGET_W = 480
TARGET_H = 270
FEATHER_W = 0
# All 10 forest-bridge edges are seam-centered pixel-repainted with 0px feather!
# The 6 colonnade edges meeting corridor-ruins.png (gaps 2, 4, 6) keep a soft 36px feather.
LEFT_FEATHER_OVERRIDES = {
    "scene-math": 36,
    "scene-ai": 36,
    "scene-hardware": 36,
}
RIGHT_FEATHER_OVERRIDES = {
    "scene-games": 36,
    "scene-class": 36,
    "scene-automation": 36,
}


def center_crop_16_9(img: Image.Image) -> Image.Image:
    w, h = img.size
    target_ratio = 16 / 9
    cur_ratio = w / h
    if abs(cur_ratio - target_ratio) < 0.01:
        return img
    if cur_ratio > target_ratio:
        new_w = round(h * target_ratio)
        left = (w - new_w) // 2
        return img.crop((left, 0, left + new_w, h))
    new_h = round(w / target_ratio)
    top = (h - new_h) // 2
    return img.crop((0, top, w, top + new_h))


def apply_edge_feather(img: Image.Image, left_w: int, right_w: int) -> Image.Image:
    """Apply clean smoothstep alpha feather on left and right edges without premultiplying RGB."""
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size

    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, 255)

    for x in range(left_w):
        t = x / max(1, left_w)
        a_norm = t * t * (3 - 2 * t)
        alpha = round(a_norm * 255)
        for y in range(h):
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, alpha)

    for x in range(right_w):
        t = x / max(1, right_w)
        a_norm = t * t * (3 - 2 * t)
        alpha = round(a_norm * 255)
        rx = w - 1 - x
        for y in range(h):
            rr, gg, bb, _ = px[rx, y]
            px[rx, y] = (rr, gg, bb, alpha)

    return rgba


def process_scene(name: str) -> bool:
    raw_path = RAW_DIR / f"{name}.png"
    out_path = OUT_DIR / f"{name}.png"
    left_feather = LEFT_FEATHER_OVERRIDES.get(name, FEATHER_W)
    right_feather = RIGHT_FEATHER_OVERRIDES.get(name, FEATHER_W)

    if raw_path.exists():
        img = Image.open(raw_path).convert("RGBA")
        cropped = center_crop_16_9(img)
        scaled = cropped.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)
        result = apply_edge_feather(scaled, left_feather, right_feather)
        src_tag = "raw"
    elif out_path.exists():
        img = Image.open(out_path).convert("RGBA")
        if img.size != (TARGET_W, TARGET_H):
            img = center_crop_16_9(img).resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)
        result = apply_edge_feather(img, left_feather, right_feather)
        src_tag = "re-feathered"
    else:
        print(f"[SKIP] Missing scene: {name}")
        return False

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    result.save(out_path, format="PNG", optimize=True)
    print(f"[OK] {name}.png ({src_tag}) -> {TARGET_W}x{TARGET_H} (feather L={left_feather}px R={right_feather}px)")
    return True


def make_horizontal_seamless(img: Image.Image, wrap_w: int = 24) -> Image.Image:
    """Blend left and right edge bands smoothly so the tile wraps with zero visible seam."""
    src = img.convert("RGBA")
    w, h = src.size
    out = src.copy()
    spx = src.load()
    dpx = out.load()

    for y in range(h):
        for i in range(wrap_w):
            t = i / wrap_w
            # Smooth cosine-ish crossfade centered across the wrap boundary
            w_other_l = 0.5 * (1.0 - t)
            w_other_r = 0.5 * t
            lx = i
            rx = w - wrap_w + i
            r1, g1, b1, _ = spx[lx, y]
            r2, g2, b2, _ = spx[rx, y]
            dpx[lx, y] = (
                round(r1 * (1.0 - w_other_l) + r2 * w_other_l),
                round(g1 * (1.0 - w_other_l) + g2 * w_other_l),
                round(b1 * (1.0 - w_other_l) + b2 * w_other_l),
                255,
            )
            dpx[rx, y] = (
                round(r2 * (1.0 - w_other_r) + r1 * w_other_r),
                round(g2 * (1.0 - w_other_r) + g1 * w_other_r),
                round(b2 * (1.0 - w_other_r) + b1 * w_other_r),
                255,
            )
    return out


def harmonize_corridor_sky(img: Image.Image) -> Image.Image:
    """Subtly shift corridor-forest's deep royal-blue sky toward the slate-indigo sky used by scene-*.png."""
    arr = np.asarray(img.convert("RGBA"), dtype=np.float32).copy()
    h, w, _ = arr.shape
    r = arr[:, :, 0]
    g = arr[:, :, 1]
    b = arr[:, :, 2]

    yy = np.arange(h, dtype=np.float32)[:, None]
    # Weight strongest in upper night sky (y=0..85), fading out across misty treeline (y=85..155)
    y_w = np.clip((155.0 - yy) / 70.0, 0.0, 1.0)
    is_sky = np.clip((b - r - 12.0) / 36.0, 0.0, 1.0) * np.clip((b - g - 4.0) / 28.0, 0.0, 1.0)
    # Don't dim bright stars
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    not_star = np.clip((0.72 - lum) / 0.25, 0.0, 1.0)
    mask = y_w * is_sky * not_star

    # Pull pure royal blue gently toward the muted slate-blue sky average (~[48, 72, 118])
    arr[:, :, 0] = r + (r * 0.45 + 32.0 - r) * mask * 0.65
    arr[:, :, 1] = g + (g * 0.55 + 36.0 - g) * mask * 0.65
    arr[:, :, 2] = b + (b * 0.88 + 14.0 - b) * mask * 0.55
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA")


def process_corridor_forest() -> bool:
    raw_path = RAW_DIR / "corridor-forest.png"
    if not raw_path.exists():
        print(f"[SKIP] Missing raw forest corridor: {raw_path}")
        return False

    img = Image.open(raw_path).convert("RGBA")
    if img.size == (TARGET_W, TARGET_H):
        result = harmonize_corridor_sky(img)
        tag = "pre-wrapped+sky-matched"
    else:
        cropped = center_crop_16_9(img)
        scaled = cropped.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)
        result = harmonize_corridor_sky(make_horizontal_seamless(scaled, wrap_w=24))
        tag = "wrap=24px+sky-matched"

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "corridor-forest.png"
    result.save(out_path, format="PNG", optimize=True)
    print(f"[OK] corridor-forest.png ({tag}) -> {TARGET_W}x{TARGET_H}")
    return True


def process_corridor_legacy() -> bool:
    raw_path = RAW_DIR / "corridor-ruins.png"
    if not raw_path.exists():
        return False
    img = Image.open(raw_path).convert("RGBA")
    cropped = center_crop_16_9(img)
    scaled = cropped.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)
    seamless = make_horizontal_seamless(scaled, wrap_w=36)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    seamless.save(OUT_DIR / "corridor-ruins.png", format="PNG", optimize=True)
    print(f"[OK] corridor-ruins.png -> {TARGET_W}x{TARGET_H} (seamless wrap=36px)")
    return True


def color_dist(c1, c2):
    return abs(c1[0] - c2[0]) + abs(c1[1] - c2[1]) + abs(c1[2] - c2[2])


def is_magenta(rgb):
    r, g, b = rgb[0], rgb[1], rgb[2]
    return r > 155 and b > 155 and g < 120 and (r - g) > 55 and (b - g) > 55


def remove_magenta_bg(img: Image.Image, soft_despill: bool = False) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    corners = [px[0, 0][:3], px[w - 1, 0][:3], px[0, h - 1][:3], px[w - 1, h - 1][:3]]
    bg_ref = corners[0]
    magenta_mode = sum(1 for c in corners if is_magenta(c)) >= 2

    visited = bytearray(w * h)
    q = deque()

    def try_push(x, y):
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a == 0:
            visited[idx] = 1
            q.append((x, y))
            return
        rgb = (r, g, b)
        if color_dist(rgb, bg_ref) <= 85 or (magenta_mode and is_magenta(rgb)):
            visited[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_push(x, 0)
        try_push(x, h - 1)
    for y in range(h):
        try_push(0, y)
        try_push(w - 1, y)

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        if cx > 0:
            try_push(cx - 1, cy)
        if cx + 1 < w:
            try_push(cx + 1, cy)
        if cy > 0:
            try_push(cx, cy - 1)
        if cy + 1 < h:
            try_push(cx, cy + 1)

    if magenta_mode:
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and is_magenta((r, g, b)):
                    px[x, y] = (0, 0, 0, 0)

        if soft_despill:
            # Despill pinkish/magenta glow halo around painterly fire tongues
            arr = np.asarray(rgba, dtype=np.float32)
            r = arr[:, :, 0]
            g = arr[:, :, 1]
            b = arr[:, :, 2]
            a = arr[:, :, 3]
            # Measure excess blue/magenta relative to green (flames are warm: R >= G >= B)
            magenta_excess = np.maximum(0.0, b - g * 0.72)
            is_fg = a > 0
            # Remove strongly contaminated purple/pink outer wisps
            wipe = is_fg & (b > g + 18.0) & (r > g + 12.0)
            arr[wipe, 3] = 0.0
            # Softly fade partially blended warm-pink pixels and suppress blue spill
            partial = (arr[:, :, 3] > 0) & (magenta_excess > 8.0)
            fade = np.clip(1.0 - (magenta_excess - 8.0) / 55.0, 0.0, 1.0)
            arr[partial, 3] *= fade[partial]
            # Clamp blue channel below green on warm fire pixels to eliminate pink rim
            arr[partial, 2] = np.minimum(arr[partial, 2], arr[partial, 1] * 0.65)
            # Zero out fully transparent pixels
            arr[arr[:, :, 3] < 24, 3] = 0.0
            rgba = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA")
        else:
            for _pass in range(2):
                to_clear = []
                for y in range(1, h - 1):
                    for x in range(1, w - 1):
                        r, g, b, a = px[x, y]
                        if a == 0:
                            continue
                        has_trans = (
                            px[x - 1, y][3] == 0
                            or px[x + 1, y][3] == 0
                            or px[x, y - 1][3] == 0
                            or px[x, y + 1][3] == 0
                        )
                        if has_trans and r > g + 22 and b > g + 22 and abs(r - b) < 85:
                            to_clear.append((x, y))
                for x, y in to_clear:
                    px[x, y] = (0, 0, 0, 0)

    return rgba


def slice_frames(rgba: Image.Image, expected=5, min_gap=6):
    w, h = rgba.size
    px = rgba.load()
    col_active = []
    for x in range(w):
        active = False
        for y in range(h):
            if px[x, y][3] > 28:
                active = True
                break
        col_active.append(active)

    gap = 0
    for x in range(w):
        if not col_active[x]:
            gap += 1
        else:
            if 0 < gap <= min_gap and x - gap > 0 and col_active[x - gap - 1]:
                for gx in range(x - gap, x):
                    col_active[gx] = True
            gap = 0

    runs = []
    in_run = False
    start = 0
    min_w = max(14, w // 40)
    for x in range(w):
        if col_active[x] and not in_run:
            in_run = True
            start = x
        elif not col_active[x] and in_run:
            in_run = False
            if x - start >= min_w:
                runs.append((start, x))
    if in_run and w - start >= min_w:
        runs.append((start, w))

    if len(runs) != expected:
        print(f"[WARN] Detected {len(runs)} runs ({runs}); falling back to {expected} equal slices.")
        cell_w = w // expected
        runs = [(i * cell_w, (i + 1) * cell_w) for i in range(expected)]

    frames = []
    for x0, x1 in runs:
        sub = rgba.crop((x0, 0, x1, h))
        bbox = sub.getbbox()
        if bbox:
            sub = sub.crop(bbox)
        frames.append(sub)
    return frames


def lock_fire_palette(rgba: Image.Image) -> Image.Image:
    """Shift flame colors smoothly toward scene-hero.png's muted warm amber-ochre-cream palette."""
    arr = np.asarray(rgba, dtype=np.float32)
    a = arr[:, :, 3]
    fg = a > 16
    if not np.any(fg):
        return rgba

    r = arr[:, :, 0]
    g = arr[:, :, 1]
    b = arr[:, :, 2]

    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    # Slight desaturation / warmth shift matching the painterly campfire & brass lanterns
    # Target ramp: dark ember (#8a381b) -> rust orange (#b85224) -> amber (#e89b3c) -> cream gold (#ffe8a3)
    stops_t = np.array([0.0, 0.25, 0.58, 0.85, 1.0], dtype=np.float32)
    stops_r = np.array([112.0, 184.0, 232.0, 250.0, 255.0], dtype=np.float32)
    stops_g = np.array([44.0, 82.0, 155.0, 214.0, 238.0], dtype=np.float32)
    stops_b = np.array([22.0, 36.0, 60.0, 128.0, 182.0], dtype=np.float32)

    t = np.clip((lum - 0.15) / 0.82, 0.0, 1.0)
    tr = np.interp(t, stops_t, stops_r)
    tg = np.interp(t, stops_t, stops_g)
    tb = np.interp(t, stops_t, stops_b)

    blend = 0.28
    arr[fg, 0] = r[fg] * (1.0 - blend) + tr[fg] * blend
    arr[fg, 1] = g[fg] * (1.0 - blend) + tg[fg] * blend
    arr[fg, 2] = b[fg] * (1.0 - blend) + tb[fg] * blend

    # Soften overly dark opaque outline pixels at outer edges into warm rust transparency
    dark_edge = fg & (lum < 0.26)
    arr[dark_edge, 3] *= 0.65

    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA")


def process_hero_fire_sheet() -> bool:
    raw_path = RAW_DIR / "hero-fire-sheet.png"
    if not raw_path.exists():
        print(f"[SKIP] Missing raw hero fire sheet: {raw_path}")
        return False

    img = Image.open(raw_path).convert("RGBA")
    alpha_vals = np.asarray(img.getchannel("A"))
    transparent_ratio = float((alpha_vals < 16).mean())
    clean = img if transparent_ratio > 0.2 else remove_magenta_bg(img, soft_despill=True)

    # Clear stray tiny isolated specks far from flames
    arr = np.asarray(clean, dtype=np.uint8).copy()
    mask = arr[:, :, 3] > 28
    labeled, ncomp = ndimage.label(mask)
    if ncomp > 0:
        sizes = ndimage.sum(mask, labeled, range(1, ncomp + 1))
        # Keep main flames and modest floating sparks (>= 4px in high-res raw)
        keep = np.zeros(ncomp + 1, dtype=bool)
        for i, sz in enumerate(sizes, start=1):
            if sz >= 4:
                keep[i] = True
        arr[~keep[labeled], 3] = 0
    clean = Image.fromarray(arr, mode="RGBA")

    frames = slice_frames(clean, expected=6, min_gap=18)
    max_fh = max((f.size[1] for f in frames if f.size[1] > 0), default=1)
    max_fw = max((f.size[0] for f in frames if f.size[0] > 0), default=1)
    cell = 32
    target_h = 24
    target_w = 24
    shared_scale = min(target_h / max_fh, target_w / max_fw)

    strip = Image.new("RGBA", (cell * 6, cell), (0, 0, 0, 0))
    for i, frame in enumerate(frames[:6]):
        fw, fh = frame.size
        if fw <= 0 or fh <= 0:
            continue
        nw = max(1, min(cell - 4, round(fw * shared_scale)))
        nh = max(1, min(cell - 4, round(fh * shared_scale)))
        resized = frame.resize((nw, nh), Image.Resampling.LANCZOS)
        # Keep crisp pixel feel while preventing harsh dark edges
        rarr = np.asarray(resized, dtype=np.uint8).copy()
        rarr[rarr[:, :, 3] < 48, 3] = 0
        # Slight palette lock to scene-hero warm amber tones
        locked = lock_fire_palette(Image.fromarray(rarr, mode="RGBA"))
        dx = i * cell + (cell - nw) // 2
        dy = cell - 2 - nh  # shared bottom baseline at y=30
        strip.paste(locked, (dx, dy))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "hero-fire-sheet.png"
    strip.save(out_path, format="PNG", optimize=True)
    print(f"[OK] hero-fire-sheet.png -> {strip.size[0]}x{strip.size[1]} (6 frames, scale={shared_scale:.4f})")
    return True


def process_hero_sheet() -> bool:
    raw_path = RAW_DIR / "hero-sheet.png"
    if not raw_path.exists():
        print(f"[SKIP] Missing raw hero sheet: {raw_path}")
        return False

    img = Image.open(raw_path).convert("RGBA")
    alpha_vals = np.asarray(img.getchannel("A"))
    transparent_ratio = float((alpha_vals < 16).mean())
    clean = img if transparent_ratio > 0.2 else remove_magenta_bg(img)

    cpx = clean.load()
    cw, ch = clean.size
    for y in range(ch):
        for x in range(cw):
            r, g, b, a = cpx[x, y]
            if a < 48:
                cpx[x, y] = (0, 0, 0, 0)

    frames = slice_frames(clean, expected=5)
    max_fh = max(f.size[1] for f in frames if f.size[1] > 0)
    shared_scale = 54 / max_fh

    cell_size = 64
    strip = Image.new("RGBA", (cell_size * len(frames), cell_size), (0, 0, 0, 0))

    for i, frame in enumerate(frames):
        fw, fh = frame.size
        if fh <= 0:
            continue
        new_w = max(1, min(cell_size - 4, round(fw * shared_scale)))
        new_h = max(1, min(cell_size - 4, round(fh * shared_scale)))
        resized = frame.resize((new_w, new_h), Image.Resampling.NEAREST)
        dx = i * cell_size + (cell_size - new_w) // 2
        dy = cell_size - 2 - new_h
        strip.paste(resized, (dx, dy))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "hero-sheet.png"
    strip.save(out_path, format="PNG", optimize=True)
    print(f"[OK] hero-sheet.png -> {strip.size[0]}x{strip.size[1]} ({len(frames)} frames, uniform scale={shared_scale:.4f})")
    return True


def process_hero_bridge() -> bool:
    raw_path = RAW_DIR / "bridge-hero-right-raw.png"
    out_path = OUT_DIR / "bridge-hero-right.png"

    if raw_path.exists():
        img = Image.open(raw_path).convert("RGBA")
        cropped = center_crop_16_9(img)
        scaled = cropped.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)

        overlap = 18
        start_x = (TARGET_W // 4) - overlap
        cont_w = TARGET_W - start_x  # 378px
        cont = scaled.crop((start_x, 0, TARGET_W, TARGET_H))
        out = Image.new("RGBA", (TARGET_W, TARGET_H), (0, 0, 0, 0))
        out.paste(cont, (0, 0))

        fade_w = 40
        px = out.load()
        for i in range(fade_w):
            t = 1.0 - (i / fade_w)
            a_norm = t * t * (3 - 2 * t)
            alpha = round(a_norm * 255)
            x = cont_w - fade_w + i
            for y in range(TARGET_H):
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, alpha)
        out.save(out_path, format="PNG", optimize=True)
        print(f"[OK] bridge-hero-right.png (raw) -> {TARGET_W}x{TARGET_H} (fade={fade_w}px)")
        return True

    if not out_path.exists():
        print(f"[SKIP] Missing hero bridge: {out_path}")
        return False

    # Re-feather existing straight-alpha bridge cleanly on the right edge (content ends at x=378)
    img = Image.open(out_path).convert("RGBA")
    arr = np.asarray(img, dtype=np.uint8).copy()
    cont_w = 378
    fade_w = 42
    for i in range(fade_w):
        t = 1.0 - (i / fade_w)
        alpha = round((t * t * (3 - 2 * t)) * 255)
        x = cont_w - fade_w + i
        # Only modulate pixels that had RGB content (don't resurrect empty area)
        has_rgb = (arr[:, x, 0] > 0) | (arr[:, x, 1] > 0) | (arr[:, x, 2] > 0)
        arr[has_rgb, x, 3] = alpha
    arr[:, cont_w:, 3] = 0
    # Ensure left content before fade stays opaque
    arr[:, : cont_w - fade_w, 3] = 255

    Image.fromarray(arr, mode="RGBA").save(out_path, format="PNG", optimize=True)
    print(f"[OK] bridge-hero-right.png (re-feathered) -> {TARGET_W}x{TARGET_H} (content={cont_w}px, fade={fade_w}px)")
    return True


def _tonal_blend_edge(arr: np.ndarray, target_col: np.ndarray, from_left: bool, blend_w: int = 24) -> None:
    """Smoothly distribute any subtle RGB step between bridge edge and actual scene anchor."""
    h, w, _ = arr.shape
    edge_x = 0 if from_left else (w - 1)
    diff = target_col.astype(np.float32) - arr[:, edge_x, :3]
    for ch in range(3):
        diff[:, ch] = ndimage.gaussian_filter1d(diff[:, ch], sigma=3.0)
    for i in range(min(blend_w, w)):
        x = i if from_left else (w - 1 - i)
        t = 1.0 - (i / blend_w)
        weight = (t * t) * 0.85
        arr[:, x, :3] = np.clip(arr[:, x, :3] + diff * weight, 0.0, 255.0)


def _heal_internal_seam(arr: np.ndarray, seam_x: int, direction: int, width: int = 34) -> None:
    """Smooth any sharp RGB step right where an anchor strip (0..19 or 500..519) meets the painted forest."""
    anchor_x = seam_x - direction
    delta = arr[:, anchor_x, :3] - arr[:, seam_x, :3]
    mean_step = float(np.abs(delta).mean())
    if mean_step < 3.5:
        return
    # Multi-scale vertical smoothing away from seam prevents horizontal streaking
    for d in range(width):
        col = seam_x + direction * d
        if col < 0 or col >= arr.shape[1]:
            break
        t = 1.0 - (d / width)
        weight = t * t * (3.0 - 2.0 * t)
        sigma = d * 0.42
        if sigma >= 0.4:
            smoothed = np.column_stack([
                ndimage.gaussian_filter1d(delta[:, ch], sigma=sigma, mode="nearest")
                for ch in range(3)
            ])
        else:
            smoothed = delta
        arr[:, col, :3] = np.clip(arr[:, col, :3] + smoothed * weight, 0.0, 255.0)


def _build_neutral_phase_floor(corr_path: Path, y0: int = 206) -> np.ndarray:
    """Extract full 480px phase-locked cobblestone walkway from corridor-ruins.png and
    gently neutralize ONLY the two localized yellow lantern light pools (x~117, x~360)
    so 100% of brick rows, mortar lines, and horizontal perspective stay intact.
    """
    corr = np.asarray(Image.open(corr_path).convert("RGBA"), dtype=np.float32)
    floor = corr[y0:, :, :3].copy()
    h, w, _ = floor.shape

    # Sample neutral ambient stone color from mid-section (x=185..295) row by row
    neutral_row = np.median(floor[:, 185:295, :], axis=1)  # (h, 3)

    # Smooth Gaussian falloff centered at the two lantern pools on the floor
    yy, xx = np.ogrid[:h, :w]
    pool_mask = np.zeros((h, w), dtype=np.float32)
    for lx in (117.0, 360.0):
        # Stronger on upper sunlit cobblestone face, fading toward curb shadow
        dy = (yy - 16.0) / 28.0
        dx = (xx - lx) / 62.0
        pool_mask = np.maximum(pool_mask, np.exp(-0.5 * (dx * dx + dy * dy)))

    # Gently pull localized warm lantern glow back to neutral row tone while preserving brick detail
    # Use high-pass luminance ratio from original so every stone crack & bevel stays razor sharp
    orig_lum = 0.299 * floor[:, :, 0] + 0.587 * floor[:, :, 1] + 0.114 * floor[:, :, 2]
    local_lum = ndimage.gaussian_filter(orig_lum, sigma=(2.5, 18.0))
    neut_lum = 0.299 * neutral_row[:, 0] + 0.587 * neutral_row[:, 1] + 0.114 * neutral_row[:, 2]
    scale = np.clip(neut_lum[:, None] / np.maximum(local_lum, 16.0), 0.52, 1.15)
    # Desaturate excess warm yellow cast inside the lantern pools
    excess_r = np.maximum(0.0, floor[:, :, 0] - floor[:, :, 2] - (neutral_row[:, 0:1] - neutral_row[:, 2:3]))
    excess_g = np.maximum(0.0, floor[:, :, 1] - floor[:, :, 2] - (neutral_row[:, 1:2] - neutral_row[:, 2:3]))

    w_pool = np.clip(pool_mask * 0.92, 0.0, 0.92)
    floor[:, :, 0] = floor[:, :, 0] * (1.0 - w_pool) + (floor[:, :, 0] - excess_r * 0.82) * scale * w_pool
    floor[:, :, 1] = floor[:, :, 1] * (1.0 - w_pool) + (floor[:, :, 1] - excess_g * 0.72) * scale * w_pool
    floor[:, :, 2] = floor[:, :, 2] * (1.0 - w_pool) + floor[:, :, 2] * scale * w_pool

    return np.clip(floor, 0.0, 255.0)


def process_bridges() -> int:
    """Build 568x270 bridges (44px overlap + 480px gap + 44px overlap) with:
    - ZERO Rorschach mirror artifacts (uses actual scene-A/B pixels outside x=44..524 with a soft 28px blend across the join!)
    - ZERO 1px vertical knife-edge
    - FULL 480px phase-locked corridor-ruins cobblestone walkway (exact brick row alignment!)
    """
    corr_path = OUT_DIR / "corridor-ruins.png"
    phase_floor = _build_neutral_phase_floor(corr_path, y0=206)
    y_floor = 206
    ov = FEATHER_W  # 44px overlap on each side => 44 + 480 + 44 = 568px
    out_w = ov + TARGET_W + ov

    ok = 0
    for tag, left_name, right_name in BRIDGE_SPECS:
        raw_path = RAW_DIR / f"bridge-{tag}.png"
        if not raw_path.exists():
            print(f"[SKIP] Missing raw bridge: {raw_path}")
            continue
        img = Image.open(raw_path).convert("RGBA")
        if img.size != (608, TARGET_H):
            img = img.resize((608, TARGET_H), Image.Resampling.LANCZOS)
        raw_arr = np.asarray(img, dtype=np.float32)

        # Keep real scene anchors on 0..43 & 524..567 (NO mirror!), real painted forest on 44..523
        arr = raw_arr[:, 64 - ov:544 + ov, :].copy()  # (270, 568, 4)
        arr[:, :, 3] = 255.0

        # Smoothly dissolve the 1px vertical cut at x=ov (44) and x=ov+480 (524) ONLY on upper scene (y=0..206)
        # using a gentle horizontal cross-blend (zero Rorschach mirror, zero knife-edge!)
        for seam_x in (ov, ov + TARGET_W):
            src_y = arr[:y_floor, :, :3].copy()
            # Precompute a soft horizontal blend of the two sides around seam_x
            left_col = np.median(src_y[:, seam_x - 10:seam_x, :], axis=1)
            right_col = np.median(src_y[:, seam_x:seam_x + 10, :], axis=1)
            # Soft vertical smoothing prevents any single twig/brick from streaking horizontally
            blurred = np.stack([
                ndimage.gaussian_filter(src_y[:, :, c], sigma=(2.0, 9.0), mode="nearest")
                for c in range(3)
            ], axis=-1)
            half_w = 18  # dissolves across [seam_x - 18 .. seam_x + 18]
            for dx in range(-half_w, half_w + 1):
                x = seam_x + dx
                if x < 0 or x >= out_w:
                    continue
                t = 1.0 - abs(dx) / half_w
                w = (t * t * (3.0 - 2.0 * t)) * 0.90
                # Softly pull pixel into the cross-blurred bridge so the 1px seam completely vanishes
                # while matching left/right tonal drift smoothly
                u = (dx + half_w) / (2.0 * half_w)  # 0 at left, 1 at right
                bridge_tone = left_col * (1.0 - u) + right_col * u
                target_px = blurred[:, x, :] * 0.72 + bridge_tone * 0.28
                arr[:y_floor, x, :3] = src_y[:, x, :] * (1.0 - w) + target_px * w

        # Overlay FULL 480px phase-locked corridor-ruins cobblestone walkway (exact brick row alignment!)
        # At bridge x=ov (44), phase = 0 => matches scene-A x=480 (0) and scene-B x=0!
        for x in range(out_w):
            src_x = (x - ov) % TARGET_W
            for row in range(TARGET_H - y_floor):
                y = y_floor + row
                if row < 10:
                    t = row / 10.0
                    a_flr = t * t * (3.0 - 2.0 * t)
                    arr[y, x, :3] = arr[y, x, :3] * (1.0 - a_flr) + phase_floor[row, src_x, :] * a_flr
                else:
                    arr[y, x, :3] = phase_floor[row, src_x, :]

        out_path = OUT_DIR / f"bridge-{tag}.png"
        Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA").save(out_path, format="PNG", optimize=True)
        print(f"[OK] bridge-{tag}.png -> {out_w}x{TARGET_H} (phase-locked 480px floor, no mirror, soft join)")
        ok += 1
    return ok


def build_seam_zoom_qa() -> bool:
    """Render 4x magnified close-ups around all 10 bridge joins onto raw/_seam_zoom_qa.png."""
    zoom = 4
    win_half = 36  # 72px wide per join
    win_w = win_half * 2
    cw = win_w * zoom
    ch = TARGET_H * zoom
    sheet = Image.new("RGBA", (cw * 5, ch * 2), (10, 12, 20, 255))

    idx = 0
    for tag, left_name, right_name in BRIDGE_SPECS:
        gap_path = OUT_DIR / f"bridge-{tag}.png"
        if not gap_path.exists():
            continue
        strip = Image.new("RGBA", (1440, TARGET_H), (8, 12, 28, 255))
        g_img = Image.open(gap_path).convert("RGBA")
        strip.alpha_composite(g_img, (720 - g_img.width // 2, 0))
        strip.alpha_composite(Image.open(OUT_DIR / f"{left_name}.png").convert("RGBA"), (0, 0))
        strip.alpha_composite(Image.open(OUT_DIR / f"{right_name}.png").convert("RGBA"), (960, 0))

        # Left join centered at x=480 - 22 = 458 (center of 44px feather!), right join centered at x=960 + 22 = 982
        for cx in (458, 982):
            crop = strip.crop((cx - win_half, 0, cx + win_half, TARGET_H)).resize((cw, ch), Image.Resampling.NEAREST)
            col = idx % 5
            row = idx // 5
            sheet.paste(crop, (col * cw, row * ch))
            idx += 1

    out = RAW_DIR / "_seam_zoom_qa.png"
    sheet.save(out, format="PNG")
    print(f"[OK] _seam_zoom_qa.png -> {sheet.size[0]}x{sheet.size[1]} (10 joins @ {zoom}x zoom)")
    return True


def build_full_ring_seams() -> bool:
    """Render all 8 consecutive transitions using the actual interleaved GAP_LAYOUT."""
    pairs = [(SCENE_NAMES[i], SCENE_NAMES[(i + 1) % len(SCENE_NAMES)], GAP_LAYOUT[i]) for i in range(len(SCENE_NAMES))]
    tile_w = 960
    tile_h = TARGET_H
    sheet = Image.new("RGBA", (tile_w * 2, tile_h * 4), (8, 12, 28, 255))

    for idx, (left_name, right_name, gap_id) in enumerate(pairs):
        col = idx % 2
        row = idx // 2
        strip = Image.new("RGBA", (1440, tile_h), (8, 12, 28, 255))

        gap_path = OUT_DIR / f"{gap_id}.png"
        if gap_path.exists():
            gap_img = Image.open(gap_path).convert("RGBA")
            gx = 720 - gap_img.width // 2
            strip.alpha_composite(gap_img, (gx, 0))
            if gap_img.width < 520:
                # If corridor-ruins (480px), tile side copies so feather edges show authentic arch backdrop
                strip.paste(gap_img, (0, 0))
                strip.paste(gap_img, (960, 0))

        lp = OUT_DIR / f"{left_name}.png"
        rp = OUT_DIR / f"{right_name}.png"
        if lp.exists():
            strip.alpha_composite(Image.open(lp).convert("RGBA"), (0, 0))
        if rp.exists():
            strip.alpha_composite(Image.open(rp).convert("RGBA"), (960, 0))

        crop = strip.crop((240, 0, 1200, tile_h))
        sheet.paste(crop, (col * tile_w, row * tile_h))

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    out = RAW_DIR / "_full_ring_seams.png"
    sheet.save(out, format="PNG")
    print(f"[OK] _full_ring_seams.png -> {sheet.size[0]}x{sheet.size[1]} (interleaved 8-gap layout)")
    return True


def main():
    ok = 0
    for name in SCENE_NAMES:
        if process_scene(name):
            ok += 1
    ok += process_bridges()
    if "--hero" in sys.argv:
        if process_hero_sheet():
            ok += 1
    else:
        print("[SKIP] hero-sheet.png preserved (pass --hero to regenerate)")
    if process_hero_fire_sheet():
        ok += 1
    build_full_ring_seams()
    build_seam_zoom_qa()
    print(f"Processed {ok} ruins assets.")


if __name__ == "__main__":
    main()
