#!/usr/bin/env python3
"""Process and rigorously register protagonist idle (6-frame) and walk (8-frame) sprite sheets.

Outputs:
  assets/ruins/hero-idle-sheet.png  (384x64, 6 frames @ 64x64)
  assets/ruins/hero-walk-sheet.png  (512x64, 8 frames @ 64x64)
  assets/ruins/raw/_hero_qa.png     (visual QA sheet with baseline y=62 & head y=8 guides)
"""

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets" / "ruins" / "raw"
OUT_DIR = ROOT / "assets" / "ruins"

CELL = 64
TARGET_BOTTOM_Y = 62  # Matches restored hero-sheet.png bottom boot sole
TARGET_HEIGHT = 54    # Matches restored hero-sheet.png Frame 0 height (8..62)


def is_magenta(rgb) -> bool:
    r, g, b = int(rgb[0]), int(rgb[1]), int(rgb[2])
    return r > 160 and b > 160 and g < 115 and (r - g) > 55 and (b - g) > 55


def color_dist(c1, c2) -> int:
    return abs(int(c1[0]) - int(c2[0])) + abs(int(c1[1]) - int(c2[1])) + abs(int(c1[2]) - int(c2[2]))


def remove_bg(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba)
    trans_ratio = float((arr[:, :, 3] < 16).mean())
    if trans_ratio > 0.25:
        out = arr.copy()
        out[out[:, :, 3] < 48, 3] = 0
        return Image.fromarray(out, mode="RGBA")

    w, h = rgba.size
    px = rgba.load()
    corners = [px[0, 0][:3], px[w - 1, 0][:3], px[0, h - 1][:3], px[w - 1, h - 1][:3]]
    bg_ref = corners[0]
    magenta_mode = sum(1 for c in corners if is_magenta(c)) >= 2

    visited = bytearray(w * h)
    q = deque()

    def try_push(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        r, g, b, a = px[x, y]
        if a < 16 or color_dist((r, g, b), bg_ref) <= 85 or (magenta_mode and is_magenta((r, g, b))):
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
        # Remove isolated magenta pockets & despill fringe
        arr = np.asarray(rgba, dtype=np.float32).copy()
        r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
        fg = a > 0
        hard_mag = fg & (r > 155) & (b > 155) & (g < 115) & ((r - g) > 55) & ((b - g) > 55)
        arr[hard_mag, 3] = 0

        # Border despill pass: clean outer magenta fringe without touching interior muted purple cloak
        fg_mask = arr[:, :, 3] > 0
        eroded = ndimage.binary_erosion(fg_mask, iterations=2)
        edge = fg_mask & ~eroded
        fringe = edge & ((r - g) > 28) & ((b - g) > 28) & (r > 110) & (b > 110)
        arr[fringe, 3] = 0
        # Also neutralize faint dark-pink spill pixels remaining on the 1px outer border
        fg_mask = arr[:, :, 3] > 0
        outer1 = fg_mask & ~ndimage.binary_erosion(fg_mask, iterations=1)
        pink_spill = outer1 & ((r - g) > 16) & ((b - g) > 16) & (r > 55) & (b > 55)
        if np.any(pink_spill):
            cap = g[pink_spill] + 8.0
            arr[pink_spill, 0] = np.minimum(r[pink_spill], cap * 0.85)
            arr[pink_spill, 2] = np.minimum(b[pink_spill], cap * 0.95)
        arr[arr[:, :, 3] < 48, 3] = 0
        rgba = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA")

    return rgba


def slice_frames(rgba: Image.Image, expected: int) -> list[Image.Image]:
    arr = np.asarray(rgba)
    col_active = (arr[:, :, 3] > 28).any(axis=0).tolist()
    w, h = rgba.size

    # Bridge tiny internal gaps up to 4px
    gap = 0
    for x in range(w):
        if not col_active[x]:
            gap += 1
        else:
            if 0 < gap <= 4 and x - gap > 0 and col_active[x - gap - 1]:
                for gx in range(x - gap, x):
                    col_active[gx] = True
            gap = 0

    runs = []
    in_run = False
    start = 0
    min_w = max(12, w // (expected * 8))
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
        print(f"[WARN] Detected {len(runs)} runs (expected {expected}); falling back to equal slices.")
        cell_w = w // expected
        runs = [(i * cell_w, (i + 1) * cell_w) for i in range(expected)]

    frames = []
    for x0, x1 in runs:
        sub = rgba.crop((x0, 0, x1, h))
        # Clear tiny isolated stray pixels
        sarr = np.asarray(sub).copy()
        mask = sarr[:, :, 3] > 28
        labeled, ncomp = ndimage.label(mask)
        if ncomp > 1:
            sizes = ndimage.sum(mask, labeled, range(1, ncomp + 1))
            max_sz = max(sizes)
            keep = np.zeros(ncomp + 1, dtype=bool)
            for idx, sz in enumerate(sizes, start=1):
                if sz >= max(6, max_sz * 0.02):
                    keep[idx] = True
            sarr[~keep[labeled], 3] = 0
            sub = Image.fromarray(sarr, mode="RGBA")
        bbox = sub.getbbox()
        if bbox:
            sub = sub.crop(bbox)
        frames.append(sub)
    return frames


def process_sheet(name: str, expected: int, out_name: str, max_jitter: int = 2) -> tuple[Image.Image | None, list[tuple]]:
    raw_path = RAW_DIR / name
    if not raw_path.exists():
        print(f"[SKIP] Missing {raw_path}")
        return None, []

    img = Image.open(raw_path).convert("RGBA")
    clean = remove_bg(img)
    frames = slice_frames(clean, expected=expected)

    # Use median height for uniform scale so one slightly taller hair/scarf pixel doesn't shrink the whole set
    heights = sorted(f.size[1] for f in frames if f.size[1] > 0)
    ref_h = heights[len(heights) // 2] if heights else 1
    shared_scale = TARGET_HEIGHT / ref_h

    strip = Image.new("RGBA", (CELL * expected, CELL), (0, 0, 0, 0))
    bboxes = []
    for i, frame in enumerate(frames[:expected]):
        fw, fh = frame.size
        nw = max(1, min(CELL - 4, round(fw * shared_scale)))
        nh = max(1, min(CELL - 4, round(fh * shared_scale)))
        resized = frame.resize((nw, nh), Image.Resampling.NEAREST)

        # Align horizontally by center of mass of torso/head (lower 80% excludes trailing scarf spikes)
        rarr = np.asarray(resized)
        alpha = rarr[:, :, 3] > 28
        ys, xs = np.where(alpha)
        # Keep boots planted strictly on TARGET_BOTTOM_Y
        dx = i * CELL + (CELL - nw) // 2
        dy = TARGET_BOTTOM_Y - nh
        strip.paste(resized, (dx, dy))

        cell_crop = strip.crop((i * CELL, 0, (i + 1) * CELL, CELL))
        bb = cell_crop.getbbox()
        bboxes.append(bb)

    tops = [b[1] for b in bboxes if b]
    jitter = (max(tops) - min(tops)) if tops else 0
    status = "OK" if jitter <= max_jitter else "WARN_JITTER"
    print(f"[{status}] {out_name}: {strip.size[0]}x{strip.size[1]} ({expected} frames, scale={shared_scale:.4f}, head_y={tops}, jitter={jitter}px)")

    out_path = OUT_DIR / out_name
    strip.save(out_path, format="PNG", optimize=True)
    return strip, bboxes


def build_qa_sheet(idle_strip: Image.Image | None, walk_strip: Image.Image | None) -> None:
    scale = 3
    cw = CELL * scale
    ch = CELL * scale
    cols = 8
    rows = 2
    qa = Image.new("RGBA", (cols * cw, rows * ch), (24, 28, 42, 255))
    draw = ImageDraw.Draw(qa)

    for row, (label, strip, count) in enumerate([("IDLE 6f", idle_strip, 6), ("WALK 8f", walk_strip, 8)]):
        if strip is None:
            continue
        # Horizontal guide lines: head top y=8, boot sole y=62
        y_head = row * ch + 8 * scale
        y_foot = row * ch + TARGET_BOTTOM_Y * scale
        draw.line([(0, y_head), (cols * cw, y_head)], fill=(120, 220, 255, 180), width=1)
        draw.line([(0, y_foot), (cols * cw, y_foot)], fill=(255, 190, 90, 220), width=1)
        for i in range(count):
            cell = strip.crop((i * CELL, 0, (i + 1) * CELL, CELL)).resize((cw, ch), Image.Resampling.NEAREST)
            qa.alpha_composite(cell, (i * cw, row * ch))
            draw.rectangle([(i * cw, row * ch), ((i + 1) * cw - 1, (row + 1) * ch - 1)], outline=(70, 80, 110, 160))
            draw.text((i * cw + 4, row * ch + 4), f"{label} #{i}", fill=(240, 235, 220, 255))

    out = RAW_DIR / "_hero_qa.png"
    qa.save(out, format="PNG")
    print(f"[OK] {out.name} -> {qa.size}")


def main() -> None:
    idle_strip, _ = process_sheet("hero-idle-sheet.png", 6, "hero-idle-sheet.png", max_jitter=2)
    walk_strip, _ = process_sheet("hero-walk-sheet.png", 8, "hero-walk-sheet.png", max_jitter=3)
    build_qa_sheet(idle_strip, walk_strip)


if __name__ == "__main__":
    main()
