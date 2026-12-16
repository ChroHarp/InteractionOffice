#!/usr/bin/env python3
"""Process integrated pixel-art ruins scenes, seamless corridor, and 5-frame grounded hero sprite sheet."""

from collections import deque
from pathlib import Path
from PIL import Image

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

TARGET_W = 480
TARGET_H = 270
FEATHER_W = 56
RIGHT_FEATHER_OVERRIDES = {
    "scene-hero": 18,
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


def process_scene(name: str) -> bool:
    raw_path = RAW_DIR / f"{name}.png"
    if not raw_path.exists():
        print(f"[SKIP] Missing raw scene: {raw_path}")
        return False

    img = Image.open(raw_path).convert("RGBA")
    cropped = center_crop_16_9(img)
    scaled = cropped.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)
    px = scaled.load()

    right_feather = RIGHT_FEATHER_OVERRIDES.get(name, FEATHER_W)

    for x in range(FEATHER_W):
        t = x / FEATHER_W
        a_norm = t * t * (3 - 2 * t)
        alpha = round(a_norm * 255)
        for y in range(TARGET_H):
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, alpha)

    for x in range(right_feather):
        t = x / right_feather
        a_norm = t * t * (3 - 2 * t)
        alpha = round(a_norm * 255)
        rx = TARGET_W - 1 - x
        for y in range(TARGET_H):
            rr, gg, bb, _ = px[rx, y]
            px[rx, y] = (rr, gg, bb, alpha)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / f"{name}.png"
    scaled.save(out_path, format="PNG", optimize=True)
    print(f"[OK] {name}.png -> {TARGET_W}x{TARGET_H} (feather L={FEATHER_W}px R={right_feather}px)")
    return True


def process_corridor() -> bool:
    raw_path = RAW_DIR / "corridor-ruins.png"
    if not raw_path.exists():
        print(f"[SKIP] Missing raw corridor: {raw_path}")
        return False

    img = Image.open(raw_path).convert("RGBA")
    cropped = center_crop_16_9(img)
    scaled = cropped.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)

    wrap_w = 36
    src = scaled.copy()
    spx = src.load()
    dpx = scaled.load()
    for y in range(TARGET_H):
        for i in range(wrap_w):
            t = i / wrap_w
            lx = i
            rx = TARGET_W - wrap_w + i
            r1, g1, b1, _ = spx[lx, y]
            r2, g2, b2, _ = spx[rx, y]
            w_other = 0.5 * (1 - t)
            dpx[lx, y] = (
                round(r1 * (1 - w_other) + r2 * w_other),
                round(g1 * (1 - w_other) + g2 * w_other),
                round(b1 * (1 - w_other) + b2 * w_other),
                255,
            )
            w_other_r = 0.5 * t
            dpx[rx, y] = (
                round(r2 * (1 - w_other_r) + r1 * w_other_r),
                round(g2 * (1 - w_other_r) + g1 * w_other_r),
                round(b2 * (1 - w_other_r) + b1 * w_other_r),
                255,
            )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "corridor-ruins.png"
    scaled.save(out_path, format="PNG", optimize=True)
    print(f"[OK] corridor-ruins.png -> {TARGET_W}x{TARGET_H} (seamless wrap)")
    return True


def color_dist(c1, c2):
    return abs(c1[0] - c2[0]) + abs(c1[1] - c2[1]) + abs(c1[2] - c2[2])


def is_magenta(rgb):
    r, g, b = rgb[0], rgb[1], rgb[2]
    return r > 170 and b > 170 and g < 115 and (r - g) > 70 and (b - g) > 70


def remove_magenta_bg(img: Image.Image) -> Image.Image:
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


def slice_frames(rgba: Image.Image, expected=5):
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
            if 0 < gap <= 6 and x - gap > 0 and col_active[x - gap - 1]:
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
        print(f"[WARN] Detected {len(runs)} hero runs ({runs}); falling back to {expected} equal slices.")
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


def process_hero_sheet() -> bool:
    raw_path = RAW_DIR / "hero-sheet.png"
    if not raw_path.exists():
        print(f"[SKIP] Missing raw hero sheet: {raw_path}")
        return False

    img = Image.open(raw_path).convert("RGBA")
    alpha_vals = list(img.getchannel("A").get_flattened_data() if hasattr(img.getchannel("A"), "get_flattened_data") else img.getchannel("A").getdata())
    transparent_ratio = sum(1 for a in alpha_vals if a < 16) / max(1, len(alpha_vals))
    clean = img if transparent_ratio > 0.2 else remove_magenta_bg(img)

    # Clear faint semi-transparent halo specks before measuring bbox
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
    if not raw_path.exists():
        print(f"[SKIP] Missing raw hero bridge: {raw_path}")
        return False

    img = Image.open(raw_path).convert("RGBA")
    cropped = center_crop_16_9(img)
    scaled = cropped.resize((TARGET_W, TARGET_H), Image.Resampling.NEAREST)

    # Start 18px before the x=120 cut so it overlaps seamlessly under scene-hero's 18px right feather
    overlap = 18
    start_x = (TARGET_W // 4) - overlap
    cont_w = TARGET_W - start_x  # 378px
    cont = scaled.crop((start_x, 0, TARGET_W, TARGET_H))
    out = Image.new("RGBA", (TARGET_W, TARGET_H), (0, 0, 0, 0))
    out.paste(cont, (0, 0))

    # Smooth any sharp vertical tonal step across the internal x=overlap seam
    px = out.load()
    raw_deltas = []
    for y in range(TARGET_H):
        hr, hg, hb, _ = px[overlap - 1, y]
        br, bg, bb, _ = px[overlap, y]
        raw_deltas.append((hr - br, hg - bg, hb - bb))
    smooth_deltas = []
    for y in range(TARGET_H):
        y0, y1 = max(0, y - 6), min(TARGET_H, y + 7)
        n = y1 - y0
        sr = sum(raw_deltas[yy][0] for yy in range(y0, y1)) / n
        sg = sum(raw_deltas[yy][1] for yy in range(y0, y1)) / n
        sb = sum(raw_deltas[yy][2] for yy in range(y0, y1)) / n
        smooth_deltas.append((sr, sg, sb))
    blend_w = 56
    for i in range(blend_w):
        x = overlap + i
        if x >= cont_w:
            break
        w = (1.0 - i / blend_w) ** 1.6
        for y in range(TARGET_H):
            r, g, b, a = px[x, y]
            dr, dg, db = smooth_deltas[y]
            px[x, y] = (
                max(0, min(255, round(r + dr * w))),
                max(0, min(255, round(g + dg * w))),
                max(0, min(255, round(b + db * w))),
                a,
            )

    # Also cross-soften 6px right across the seam boundary
    src_copy = out.copy()
    spx = src_copy.load()
    for dx in range(-4, 5):
        x = overlap + dx
        if x <= 0 or x >= cont_w - 1:
            continue
        t = (dx + 4) / 8.0
        for y in range(TARGET_H):
            r1, g1, b1, a1 = spx[overlap - 5, y]
            r2, g2, b2, a2 = spx[overlap + 5, y]
            r, g, b, a = spx[x, y]
            mix_w = 0.35 * (1.0 - abs(dx) / 5.0)
            tr = round(r1 * (1 - t) + r2 * t)
            tg = round(g1 * (1 - t) + g2 * t)
            tb = round(b1 * (1 - t) + b2 * t)
            px[x, y] = (
                round(r * (1 - mix_w) + tr * mix_w),
                round(g * (1 - mix_w) + tg * mix_w),
                round(b * (1 - mix_w) + tb * mix_w),
                a,
            )

    fade_w = 56
    for i in range(fade_w):
        t = 1.0 - (i / fade_w)
        a_norm = t * t * (3 - 2 * t)
        alpha = round(a_norm * 255)
        x = cont_w - fade_w + i
        for y in range(TARGET_H):
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, alpha)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "bridge-hero-right.png"
    out.save(out_path, format="PNG", optimize=True)
    print(f"[OK] bridge-hero-right.png -> {TARGET_W}x{TARGET_H} (overlap={overlap}px, content={cont_w}px, fade={fade_w}px)")
    return True


def build_seam_preview():
    corr = Image.open(OUT_DIR / "corridor-ruins.png").convert("RGBA")
    bridge_path = OUT_DIR / "bridge-hero-right.png"
    bridge = Image.open(bridge_path).convert("RGBA") if bridge_path.exists() else None
    strips = [
        ("hero_to_admin", ["scene-hero", "bridge-hero-right", "scene-admin"]),
        ("ai_lab_bridge", ["corridor-ruins", "scene-ai", "corridor-ruins"]),
    ]
    preview = Image.new("RGBA", (TARGET_W * 3, TARGET_H * 2), (8, 12, 28, 255))
    for row_idx, (_, names) in enumerate(strips):
        y = row_idx * TARGET_H
        for col_idx in range(3):
            preview.paste(corr, (col_idx * TARGET_W, y))
        for col_idx, name in enumerate(names):
            if name == "corridor-ruins":
                continue
            if name == "bridge-hero-right" and bridge is not None:
                preview.alpha_composite(bridge, (col_idx * TARGET_W - 18, y))
                continue
            p = OUT_DIR / f"{name}.png"
            if p.exists():
                sc = Image.open(p).convert("RGBA")
                preview.alpha_composite(sc, (col_idx * TARGET_W, y))
    out = RAW_DIR / "_seam_preview.png"
    preview.save(out, format="PNG")
    print(f"[OK] _seam_preview.png -> {preview.size[0]}x{preview.size[1]}")


def main():
    ok = 0
    for name in SCENE_NAMES:
        if process_scene(name):
            ok += 1
    if process_corridor():
        ok += 1
    if process_hero_sheet():
        ok += 1
    if process_hero_bridge():
        ok += 1
    build_seam_preview()
    print(f"Processed {ok}/11 ruins assets.")


if __name__ == "__main__":
    main()
