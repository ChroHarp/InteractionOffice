#!/usr/bin/env python3
"""Build warm-stone, style-locked v2 anchor templates for forest bridges.

Uses exact right 64px of left scene, exact left 64px of right scene, exact neutral unlit
warm mossy sandstone cobblestone walkway (x=185..295, y=214..270) from corridor-ruins.png,
and a clean muted slate-blue sky-to-mist gradient in the upper middle area (NO corridor-forest.png).
"""

from pathlib import Path
import sys
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RUINS = ROOT / "assets" / "ruins"
REFS = RUINS / "raw" / "refs"

BRIDGE_SPECS = [
    ("00-01", "scene-hero", "scene-admin"),
    ("01-02", "scene-admin", "scene-games"),
    ("03-04", "scene-math", "scene-class"),
    ("05-06", "scene-ai", "scene-automation"),
    ("07-00", "scene-hardware", "scene-hero"),
]


def opaque(img: Image.Image) -> Image.Image:
    r, g, b, _ = img.convert("RGBA").split()
    return Image.merge("RGBA", (r, g, b, Image.new("L", img.size, 255)))


def build_template(tag: str, left_name: str, right_name: str, corr_arr: np.ndarray, tile_s: np.ndarray) -> None:
    left = opaque(Image.open(RUINS / f"{left_name}.png"))
    right = opaque(Image.open(RUINS / f"{right_name}.png"))

    w, h = 608, 270
    canvas = np.zeros((h, w, 4), dtype=np.float32)

    l_arr = np.asarray(left, dtype=np.float32)
    r_arr = np.asarray(right, dtype=np.float32)

    sky_top = np.array([47.0, 68.0, 112.0], dtype=np.float32)
    sky_mid = np.array([54.0, 74.0, 108.0], dtype=np.float32)
    mist_bot = np.array([62.0, 82.0, 102.0], dtype=np.float32)

    for y in range(214):
        if y < 110:
            t = y / 110.0
            col = sky_top * (1.0 - t) + sky_mid * t
        else:
            t = (y - 110) / 104.0
            col = sky_mid * (1.0 - t) + mist_bot * t
        canvas[y, 64:544, :3] = col
        canvas[y, 64:544, 3] = 255.0

    tw = tile_s.shape[1]
    floor_strip = np.zeros((56, 480, 4), dtype=np.float32)
    for x in range(480):
        floor_strip[:, x, :] = tile_s[:, x % tw, :]

    l_floor_edge = l_arr[214:270, 479, :3]
    r_floor_edge = r_arr[214:270, 0, :3]
    for d in range(28):
        tl = (1.0 - d / 28.0) ** 2
        floor_strip[:, d, :3] += (l_floor_edge - floor_strip[:, 0, :3]) * tl * 0.65
        tr = (1.0 - d / 28.0) ** 2
        floor_strip[:, 479 - d, :3] += (r_floor_edge - floor_strip[:, 479, :3]) * tr * 0.65
    canvas[214:270, 64:544, :] = np.clip(floor_strip, 0.0, 255.0)

    canvas[:, :64, :] = l_arr[:, 480 - 64:480, :]
    canvas[:, 544:608, :] = r_arr[:, :64, :]

    out_path = REFS / f"ref-bridge-{tag}-v2.png"
    Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8), mode="RGBA").save(out_path, format="PNG")
    print(f"[OK] {out_path.name} -> {w}x{h} ({left_name} R -> {right_name} L)")


def main() -> None:
    REFS.mkdir(parents=True, exist_ok=True)
    ruins_corr = opaque(Image.open(RUINS / "corridor-ruins.png"))
    corr_arr = np.asarray(ruins_corr, dtype=np.float32)
    tile = corr_arr[214:270, 185:295, :].copy()
    tw = tile.shape[1]
    tile_s = tile.copy()
    for d in range(14):
        t = d / 14.0
        tile_s[:, d, :3] = tile[:, d, :3] * (0.5 + 0.5 * t) + tile[:, tw - 14 + d, :3] * (0.5 - 0.5 * t)
        tile_s[:, tw - 14 + d, :3] = tile[:, tw - 14 + d, :3] * (1.0 - 0.5 * t) + tile[:, d, :3] * (0.5 * t)

    all_v2 = "--all-v2" in sys.argv
    for tag, left_name, right_name in BRIDGE_SPECS:
        if not all_v2 and tag == "01-02":
            continue
        build_template(tag, left_name, right_name, corr_arr, tile_s)


if __name__ == "__main__":
    main()
