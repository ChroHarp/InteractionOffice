#!/usr/bin/env python3
"""Prepare reference anchor strips for the 5 forest bridges and the protagonist master frame."""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RUINS_DIR = ROOT / "assets" / "ruins"
REFS_DIR = RUINS_DIR / "raw" / "refs"

BRIDGE_PAIRS = [
    ("00-01", "scene-hero", "scene-admin"),
    ("01-02", "scene-admin", "scene-games"),
    ("03-04", "scene-math", "scene-class"),
    ("05-06", "scene-ai", "scene-automation"),
    ("07-00", "scene-hardware", "scene-hero"),
]

ANCHOR_W = 64
GAP_W = 480
H = 270


def opaque_rgb(img: Image.Image) -> Image.Image:
    """Return RGBA image with straight RGB preserved and alpha forced to 255."""
    rgba = img.convert("RGBA")
    r, g, b, _ = rgba.split()
    a = Image.new("L", rgba.size, 255)
    return Image.merge("RGBA", (r, g, b, a))


def main() -> None:
    REFS_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Protagonist master frame 0 (4x nearest upscale for crisp Codex reference)
    hero_path = RUINS_DIR / "hero-sheet.png"
    hero = Image.open(hero_path).convert("RGBA")
    frame0 = hero.crop((0, 0, 64, 64))
    frame0_4x = frame0.resize((256, 256), Image.Resampling.NEAREST)
    # Composite onto clean flat dark-slate or magenta preview? Keep RGBA transparent AND also crisp PNG
    master_out = REFS_DIR / "hero-master-frame0.png"
    frame0_4x.save(master_out, format="PNG")
    print(f"[OK] {master_out.name} -> {frame0_4x.size}")

    # 2. Five 608x270 head-tail anchor templates
    corr_forest = opaque_rgb(Image.open(RUINS_DIR / "corridor-forest.png"))
    for tag, left_name, right_name in BRIDGE_PAIRS:
        left_img = opaque_rgb(Image.open(RUINS_DIR / f"{left_name}.png"))
        right_img = opaque_rgb(Image.open(RUINS_DIR / f"{right_name}.png"))

        canvas = Image.new("RGBA", (ANCHOR_W + GAP_W + ANCHOR_W, H), (8, 12, 28, 255))
        canvas.paste(left_img.crop((480 - ANCHOR_W, 0, 480, H)), (0, 0))
        canvas.paste(corr_forest, (ANCHOR_W, 0))
        canvas.paste(right_img.crop((0, 0, ANCHOR_W, H)), (ANCHOR_W + GAP_W, 0))

        out_path = REFS_DIR / f"ref-bridge-{tag}.png"
        canvas.save(out_path, format="PNG")
        print(f"[OK] {out_path.name} -> {canvas.size} ({left_name} R -> {right_name} L)")

    corr_ruins_exists = (RUINS_DIR / "corridor-ruins.png").exists()
    print(f"[CHECK] corridor-ruins.png exists: {corr_ruins_exists}")


if __name__ == "__main__":
    main()
