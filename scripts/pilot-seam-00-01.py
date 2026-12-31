#!/usr/bin/env python3
"""Pilot: Seam-centered crisp pixel-art inpainting for the 00->01 oak seam.

Zero blur, zero feather, zero mirror. Slices cleanly back at x=240 with alpha=255.

Usage:
  python scripts/pilot-seam-00-01.py prepare
  python scripts/pilot-seam-00-01.py apply
"""

from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RUINS = ROOT / "assets" / "ruins"
RAW = RUINS / "raw"
REFS = RAW / "refs"

INPAINT_PATH = REFS / "seam-00-01-inpaint.png"
GUIDE_PATH = REFS / "seam-00-01-guide.png"
FIXED_PATH = RAW / "seam-00-01-fixed.png"
QA_4X_PATH = RAW / "_pilot_00_01_seam_4x.png"

BAND_X0 = 216
BAND_X1 = 288
BAND_Y1 = 270


def prepare() -> None:
    REFS.mkdir(parents=True, exist_ok=True)

    # 1. Right half of scene-hero.png (x=240..479), restoring straight RGB to alpha=255
    hero_arr = np.asarray(Image.open(RUINS / "scene-hero.png").convert("RGBA"), dtype=np.uint8).copy()
    hero_right = hero_arr[:, 240:480, :].copy()
    hero_right[:, :, 3] = 255

    # 2. Left 240px of crisp UNBLURRED raw/bridge-00-01.png (raw x=64..303) for y=0..205
    raw_bri = np.asarray(Image.open(RAW / "bridge-00-01.png").convert("RGBA"), dtype=np.uint8)
    bri_left = raw_bri[:, 64:304, :].copy()
    bri_left[:, :, 3] = 255

    # 3. Take current phase-locked cobblestone walkway (y=206..270) from processed bridge-00-01.png (x=44..283)
    proc_bri = np.asarray(Image.open(RUINS / "bridge-00-01.png").convert("RGBA"), dtype=np.uint8)
    bri_left[206:, :, :3] = proc_bri[206:, 44:284, :3]
    bri_left[206:, :, 3] = 255

    # Stitch 480x270 canvas centered on exact world join (x=240)
    canvas = np.concatenate([hero_right, bri_left], axis=1)  # (270, 480, 4)
    img = Image.fromarray(canvas, mode="RGBA")
    img.save(INPAINT_PATH, format="PNG")

    # Save guide copy showing the exact repaint rectangle [216..288, 0..208]
    guide = img.copy()
    draw = ImageDraw.Draw(guide)
    draw.rectangle([(BAND_X0, 0), (BAND_X1, BAND_Y1)], outline=(255, 0, 255, 255), width=1)
    draw.line([(240, 0), (240, 269)], fill=(255, 220, 80, 160), width=1)
    guide.save(GUIDE_PATH, format="PNG")

    print(f"[OK] Prepared {INPAINT_PATH} (480x270) and {GUIDE_PATH.name}")
    print(f"     Inpaint band: x={BAND_X0}..{BAND_X1}, y=0..{BAND_Y1} (seam at x=240)")


def apply() -> None:
    if not FIXED_PATH.exists():
        raise FileNotFoundError(f"Missing fixed image: {FIXED_PATH}")

    inpaint_orig = np.asarray(Image.open(INPAINT_PATH).convert("RGBA"), dtype=np.uint8)
    fixed = np.asarray(Image.open(FIXED_PATH).convert("RGBA"), dtype=np.uint8).copy()
    assert fixed.shape == (270, 480, 4), f"Expected (270,480,4), got {fixed.shape}"
    fixed[:, :, 3] = 255

    # Guarantee untouched regions stay 100% pixel-exact
    fixed[:, :BAND_X0, :] = inpaint_orig[:, :BAND_X0, :]
    fixed[:, BAND_X1 + 1:, :] = inpaint_orig[:, BAND_X1 + 1:, :]
    fixed[BAND_Y1:, :, :] = inpaint_orig[BAND_Y1:, :, :]

    # Slice cleanly at x=240 back into scene-hero.png (right half) & bridge-00-01.png (x=44..284)
    hero_path = RUINS / "scene-hero.png"
    hero_arr = np.asarray(Image.open(hero_path).convert("RGBA"), dtype=np.uint8).copy()
    hero_arr[:, 240:480, :] = fixed[:, 0:240, :]
    hero_arr[:, 240:480, 3] = 255  # ZERO right feather!
    Image.fromarray(hero_arr, mode="RGBA").save(hero_path, format="PNG", optimize=True)

    bri_path = RUINS / "bridge-00-01.png"
    bri_arr = np.asarray(Image.open(bri_path).convert("RGBA"), dtype=np.uint8).copy()
    bri_arr[:, 44:284, :] = fixed[:, 240:480, :]
    bri_arr[:, 44:284, 3] = 255
    # Also make sure bridge's hidden left overlap [0..44] holds scene-hero[:, 436..480] (no stale blur!)
    bri_arr[:, 0:44, :3] = hero_arr[:, 436:480, :3]
    bri_arr[:, 0:44, 3] = 255
    Image.fromarray(bri_arr, mode="RGBA").save(bri_path, format="PNG", optimize=True)

    # Render exact 4x magnified close-up centered on x=240 (120px wide -> 480x1080)
    # Using ACTUAL runtime compositing order (bridge underneath, scene-hero on top)
    strip = np.zeros((270, 960, 4), dtype=np.uint8)
    strip_img = Image.fromarray(strip, mode="RGBA")
    strip_img.alpha_composite(Image.fromarray(bri_arr, mode="RGBA"), (480 - 44, 0))
    strip_img.alpha_composite(Image.fromarray(hero_arr, mode="RGBA"), (0, 0))

    crop = strip_img.crop((480 - 60, 0, 480 + 60, 270))
    qa = crop.resize((120 * 4, 270 * 4), Image.Resampling.NEAREST)
    qa.save(QA_4X_PATH, format="PNG")

    s_arr = np.asarray(strip_img.convert("RGB"), dtype=float)
    step_240 = np.abs(s_arr[:206, 480] - s_arr[:206, 479]).mean()
    print(f"[OK] Applied crisp slice at x=240 -> scene-hero.png (R feather=0) & bridge-00-01.png")
    print(f"[OK] Saved 4x close-up QA: {QA_4X_PATH} (upper seam mean step={step_240:.2f})")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "prepare":
        prepare()
    elif cmd == "apply":
        apply()
    else:
        raise SystemExit(f"Unknown command: {cmd}")
