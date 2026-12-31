#!/usr/bin/env python3
"""Prepare and apply seam-centered crisp pixel-art inpainting for all 9 remaining forest-bridge joins.

Zero blur, zero feather, zero mirror. Slices cleanly back at x=240 with alpha=255.

Usage:
  python scripts/inpaint-all-seams.py prepare
  python scripts/inpaint-all-seams.py apply
"""

from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RUINS = ROOT / "assets" / "ruins"
RAW = RUINS / "raw"
REFS = RAW / "refs"

# (join_id, side: 'L' means scene R | bridge L; 'R' means bridge R | scene L, bridge_tag, scene_name)
JOINS = [
    ("00-01-R", "R", "00-01", "scene-admin"),
    ("01-02-L", "L", "01-02", "scene-admin"),
    ("01-02-R", "R", "01-02", "scene-games"),
    ("03-04-L", "L", "03-04", "scene-math"),
    ("03-04-R", "R", "03-04", "scene-class"),
    ("05-06-L", "L", "05-06", "scene-ai"),
    ("05-06-R", "R", "05-06", "scene-automation"),
    ("07-00-L", "L", "07-00", "scene-hardware"),
    ("07-00-R", "R", "07-00", "scene-hero"),
]

# Full list of 10 forest-bridge joins for the final 4x QA overview sheet
ALL_BRIDGES = [
    ("00-01", "scene-hero", "scene-admin"),
    ("01-02", "scene-admin", "scene-games"),
    ("03-04", "scene-math", "scene-class"),
    ("05-06", "scene-ai", "scene-automation"),
    ("07-00", "scene-hardware", "scene-hero"),
]

BAND_X0 = 208
BAND_X1 = 276
BAND_Y1 = 270
OV = 44


def prepare() -> None:
    REFS.mkdir(parents=True, exist_ok=True)
    for join_id, side, btag, sname in JOINS:
        sc = np.asarray(Image.open(RUINS / f"{sname}.png").convert("RGBA"), dtype=np.uint8).copy()
        raw_b = np.asarray(Image.open(RAW / f"bridge-{btag}.png").convert("RGBA"), dtype=np.uint8)
        proc_b = np.asarray(Image.open(RUINS / f"bridge-{btag}.png").convert("RGBA"), dtype=np.uint8)

        if side == "L":
            # Scene right half (x=240..480) on left | unblurred bridge left half on right
            left_h = sc[:, 240:480, :].copy()
            left_h[:, :, 3] = 255
            right_h = raw_b[:, 64:304, :].copy()
            right_h[:, :, 3] = 255
            # Use phase-locked cobblestone walkway (y=206..270) from processed bridge
            right_h[206:, :, :3] = proc_b[206:, OV:OV + 240, :3]
        else:
            # Unblurred bridge right half on left | scene left half (x=0..240) on right
            left_h = raw_b[:, 304:544, :].copy()
            left_h[:, :, 3] = 255
            left_h[206:, :, :3] = proc_b[206:, OV + 240:OV + 480, :3]
            right_h = sc[:, 0:240, :].copy()
            right_h[:, :, 3] = 255

        canvas = np.concatenate([left_h, right_h], axis=1)
        img = Image.fromarray(canvas, mode="RGBA")
        out_inpaint = REFS / f"seam-{join_id}-inpaint.png"
        out_guide = REFS / f"seam-{join_id}-guide.png"
        img.save(out_inpaint, format="PNG")

        guide = img.copy()
        draw = ImageDraw.Draw(guide)
        draw.rectangle([(BAND_X0, 0), (BAND_X1, BAND_Y1 - 1)], outline=(255, 0, 255, 255), width=1)
        draw.line([(240, 0), (240, 269)], fill=(255, 220, 80, 160), width=1)
        guide.save(out_guide, format="PNG")
        print(f"[OK] Prepared {out_inpaint.name} (band x={BAND_X0}..{BAND_X1}, seam at x=240)")


def apply() -> None:
    applied = 0
    for join_id, side, btag, sname in JOINS:
        fixed_path = RAW / f"seam-{join_id}-fixed.png"
        inpaint_path = REFS / f"seam-{join_id}-inpaint.png"
        if not fixed_path.exists():
            print(f"[SKIP] Missing {fixed_path.name}")
            continue

        orig = np.asarray(Image.open(inpaint_path).convert("RGBA"), dtype=np.uint8)
        fixed = np.asarray(Image.open(fixed_path).convert("RGBA"), dtype=np.uint8).copy()
        assert fixed.shape == (270, 480, 4), f"{fixed_path.name}: got {fixed.shape}"
        fixed[:, :, 3] = 255

        # Strictly lock untouched outer regions verbatim
        fixed[:, :BAND_X0, :] = orig[:, :BAND_X0, :]
        fixed[:, BAND_X1 + 1:, :] = orig[:, BAND_X1 + 1:, :]

        sc_path = RUINS / f"{sname}.png"
        br_path = RUINS / f"bridge-{btag}.png"
        sc_arr = np.asarray(Image.open(sc_path).convert("RGBA"), dtype=np.uint8).copy()
        br_arr = np.asarray(Image.open(br_path).convert("RGBA"), dtype=np.uint8).copy()

        if side == "L":
            sc_arr[:, 240:480, :3] = fixed[:, 0:240, :3]
            sc_arr[:, 240:480, 3] = 255  # 0px right feather!
            br_arr[:, OV:OV + 240, :3] = fixed[:, 240:480, :3]
            br_arr[:, OV:OV + 240, 3] = 255
            # Keep hidden 44px left overlap identical to adjacent scene edge
            br_arr[:, 0:OV, :3] = sc_arr[:, 480 - OV:480, :3]
            br_arr[:, 0:OV, 3] = 255
        else:
            br_arr[:, OV + 240:OV + 480, :3] = fixed[:, 0:240, :3]
            br_arr[:, OV + 240:OV + 480, 3] = 255
            sc_arr[:, 0:240, :3] = fixed[:, 240:480, :3]
            sc_arr[:, 0:240, 3] = 255  # 0px left feather!
            # Keep hidden 44px right overlap identical to adjacent scene edge
            br_arr[:, OV + 480:OV + 480 + OV, :3] = sc_arr[:, 0:OV, :3]
            br_arr[:, OV + 480:OV + 480 + OV, 3] = 255

        Image.fromarray(sc_arr, mode="RGBA").save(sc_path, format="PNG", optimize=True)
        Image.fromarray(br_arr, mode="RGBA").save(br_path, format="PNG", optimize=True)
        applied += 1
        print(f"[OK] Applied {join_id} -> {sname}.png & bridge-{btag}.png (0px feather)")

    print(f"Applied {applied}/{len(JOINS)} seam repairs.")
    build_zoom_qa()


def build_zoom_qa() -> None:
    zoom = 4
    win_half = 36  # 72px wide centered on exact join
    win_w = win_half * 2
    cw = win_w * zoom
    ch = 270 * zoom
    sheet = Image.new("RGBA", (cw * 5, ch * 2), (10, 12, 20, 255))

    idx = 0
    for btag, left_name, right_name in ALL_BRIDGES:
        strip = Image.new("RGBA", (1440, 270), (8, 12, 28, 255))
        g_img = Image.open(RUINS / f"bridge-{btag}.png").convert("RGBA")
        strip.alpha_composite(g_img, (720 - g_img.width // 2, 0))
        strip.alpha_composite(Image.open(RUINS / f"{left_name}.png").convert("RGBA"), (0, 0))
        strip.alpha_composite(Image.open(RUINS / f"{right_name}.png").convert("RGBA"), (960, 0))

        # Exact join boundaries are x=480 and x=960 (0px feather!)
        for cx in (480, 960):
            crop = strip.crop((cx - win_half, 0, cx + win_half, 270)).resize((cw, ch), Image.Resampling.NEAREST)
            col = idx % 5
            row = idx // 5
            sheet.paste(crop, (col * cw, row * ch))
            idx += 1

    out = RAW / "_seam_zoom_qa.png"
    sheet.save(out, format="PNG")
    print(f"[OK] Rebuilt {out.name} -> {sheet.size[0]}x{sheet.size[1]} (all 10 joins @ {zoom}x zoom)")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "prepare":
        prepare()
    elif cmd == "apply":
        apply()
    else:
        raise SystemExit(f"Unknown command: {cmd}")
