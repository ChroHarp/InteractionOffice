#!/usr/bin/env python3
"""Generate pixel-exact tangent-space normal maps and material masks for HD-2D ruins assets.

Outputs to assets/ruins/maps/:
  <name>-normal.png  RGBA (RGB: tangent-space normal +X right, +Y up, +Z out; A: source alpha)
  <name>-mat.png     RGBA (R: surface/sky-exclusion mask, G: specular/gloss, B: emissive, A: source alpha)
"""

from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
RUINS_DIR = ROOT / "assets" / "ruins"
MAPS_DIR = RUINS_DIR / "maps"

SCENE_ASSETS = [
    "corridor-forest",
    "corridor-ruins",
    "bridge-00-01",
    "bridge-01-02",
    "bridge-03-04",
    "bridge-05-06",
    "bridge-07-00",
    "scene-hero",
    "scene-admin",
    "scene-games",
    "scene-math",
    "scene-class",
    "scene-ai",
    "scene-automation",
    "scene-hardware",
]


def compute_sky_mask(rgb: np.ndarray, alpha: np.ndarray, name: str) -> np.ndarray:
    """Return float mask in [0, 1] where 1.0 = night sky (excluded from point-light wash)."""
    h, w, _ = rgb.shape
    r = rgb[:, :, 0]
    g = rgb[:, :, 1]
    b = rgb[:, :, 2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b

    # True indigo night sky & upper cool mist (excludes green/teal pine foliage where g approaches b,
    # and excludes warm lit stone arches where r approaches or exceeds b)
    is_blue_sky = (
        (b >= r + 16.0)
        & (b >= g + 5.0)
        & (lum < 138.0)
        & (r < 105.0)
    )

    if name == "scene-ai":
        # Protect the vivid glowing purple/cyan nebula & gothic stone arch interior
        nebula_box = np.zeros((h, w), dtype=bool)
        nebula_box[35:195, 170:380] = True
        high_sat = (b > 160.0) | ((r > 105.0) & (b > 135.0))
        is_blue_sky = is_blue_sky & ~(nebula_box & high_sat)

    candidate = is_blue_sky & (alpha > 16)
    # Only prevent masking ground walkway itself
    candidate[202:, :] = False

    # Flood-fill from top rows so interior dark-blue shadows on lower stones aren't masked as sky
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for y in range(min(8, h)):
        for x in range(w):
            if candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and candidate[cy - 1, cx] and not visited[cy - 1, cx]:
            visited[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and candidate[cy + 1, cx] and not visited[cy + 1, cx]:
            visited[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and candidate[cy, cx - 1] and not visited[cy, cx - 1]:
            visited[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and candidate[cy, cx + 1] and not visited[cy, cx + 1]:
            visited[cy, cx + 1] = True
            q.append((cy, cx + 1))

    # Close tiny 1-2px star holes inside the flooded sky mask
    sky_bool = ndimage.binary_closing(visited, iterations=2)
    sky_bool = ndimage.binary_fill_holes(sky_bool)
    sky_bool[200:, :] = False

    # Smooth vertical fade near horizon mist (y=130..185) so there is never a hard horizontal line
    yy = np.arange(h, dtype=np.float32)[:, None]
    horizon_fade = np.clip((188.0 - yy) / 52.0, 0.0, 1.0)
    sky_soft = ndimage.gaussian_filter(sky_bool.astype(np.float32), sigma=2.0) * horizon_fade
    return np.clip(sky_soft, 0.0, 1.0)


def compute_normal_map(rgb: np.ndarray, alpha: np.ndarray, sky_mask: np.ndarray) -> np.ndarray:
    """Compute crisp multi-scale tangent-space normal map from pixel-art luminance."""
    h, w, _ = rgb.shape
    lum = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]) / 255.0

    fine = lum - ndimage.gaussian_filter(lum, sigma=0.75)
    mid = ndimage.gaussian_filter(lum, sigma=0.6) - ndimage.gaussian_filter(lum, sigma=2.8)
    broad = ndimage.gaussian_filter(lum, sigma=1.8) - ndimage.gaussian_filter(lum, sigma=6.5)

    height = 0.65 * fine + 0.90 * mid + 0.50 * broad

    # Sobel gradients (normal strength tuned for crisp pixel-art brick/bark relief)
    strength = 4.2
    gx = ndimage.sobel(height, axis=1) * strength
    gy = ndimage.sobel(height, axis=0) * strength

    # Tangent space: +X right, +Y up, +Z toward viewer
    nx = -gx
    ny = gy
    nz = np.ones((h, w), dtype=np.float32)

    # Cobblestone walkway tilt: surface top (y=204..238) faces slightly upward so lanterns graze bricks
    yy = np.arange(h, dtype=np.float32)[:, None]
    top_ramp = np.clip((yy - 198.0) / 10.0, 0.0, 1.0) * np.clip((242.0 - yy) / 8.0, 0.0, 1.0)
    ny = ny + 0.52 * top_ramp
    nz = nz - 0.14 * top_ramp

    # Front stone curb lip (y=240..269) faces more toward the viewer
    curb_ramp = np.clip((yy - 238.0) / 6.0, 0.0, 1.0)
    ny = ny - 0.16 * curb_ramp

    # Flatten normals gently across sky pixels so sky/stars stay smooth
    surf = 1.0 - sky_mask
    nx = nx * (0.12 + 0.88 * surf)
    ny = ny * (0.12 + 0.88 * surf)

    norm_len = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= norm_len
    ny /= norm_len
    nz /= norm_len

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[:, :, 0] = np.clip((nx * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[:, :, 1] = np.clip((ny * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[:, :, 2] = np.clip((nz * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
    out[:, :, 3] = alpha.astype(np.uint8)
    return out


def compute_material_map(rgb: np.ndarray, alpha: np.ndarray, sky_mask: np.ndarray) -> np.ndarray:
    """Compute material mask: R=surface (1-sky), G=gloss/specular, B=emissive, A=source alpha."""
    h, w, _ = rgb.shape
    r = rgb[:, :, 0]
    g = rgb[:, :, 1]
    b = rgb[:, :, 2]
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0

    # R: Surface mask (0 = sky, 1 = solid geometry/ground/foliage)
    surface = np.clip(1.0 - sky_mask, 0.0, 1.0)

    # G: Specular / Glossiness
    gloss = np.full((h, w), 0.10, dtype=np.float32)

    # Brass / gold metallic highlights
    is_brass = (r > 125.0) & (g > 90.0) & (b < 118.0) & ((r - b) > 32.0)
    gloss = np.where(is_brass, np.clip(0.55 + (lum - 0.35) * 0.7, 0.45, 0.90), gloss)

    # Cyan / violet crystals, glass conduits, runes
    is_crystal = (b > 135.0) & (((b - r) > 18.0) | ((r > 120.0) & ((b - g) > 22.0)))
    gloss = np.where(is_crystal, np.clip(0.60 + (lum - 0.35) * 0.65, 0.50, 0.94), gloss)

    # Damp cobblestone sheen on walkway top
    yy = np.arange(h, dtype=np.float32)[:, None]
    on_walkway = (yy >= 202.0) & (yy <= 239.0) & (lum > 0.28)
    gloss = np.where(on_walkway, np.maximum(gloss, np.clip(0.18 + (lum - 0.28) * 0.45, 0.18, 0.38)), gloss)
    gloss = gloss * surface
    gloss = ndimage.gaussian_filter(gloss, sigma=0.55)

    # B: Emissive mask (lanterns, campfire, furnace, glowing runes, crystals, bright stars)
    warm_emit = np.clip((lum - 0.58) / 0.28, 0.0, 1.0) * np.clip((r - b - 25.0) / 80.0, 0.0, 1.0)
    cool_emit = np.clip((b - 175.0) / 70.0, 0.0, 1.0) * np.clip((lum - 0.36) / 0.35, 0.0, 1.0)
    star_emit = np.clip((lum - 0.68) / 0.22, 0.0, 1.0) * sky_mask
    emissive = np.maximum(np.maximum(warm_emit, cool_emit), star_emit)
    emissive = np.clip(ndimage.gaussian_filter(emissive, sigma=0.55), 0.0, 1.0)

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[:, :, 0] = np.clip(surface * 255.0, 0, 255).astype(np.uint8)
    out[:, :, 1] = np.clip(gloss * 255.0, 0, 255).astype(np.uint8)
    out[:, :, 2] = np.clip(emissive * 255.0, 0, 255).astype(np.uint8)
    out[:, :, 3] = alpha.astype(np.uint8)
    return out


def process_asset(name: str) -> bool:
    src_path = RUINS_DIR / f"{name}.png"
    if not src_path.exists():
        print(f"[SKIP] Missing {src_path}")
        return False

    img = Image.open(src_path).convert("RGBA")
    arr = np.asarray(img, dtype=np.float32)
    rgb = arr[:, :, :3]
    alpha = arr[:, :, 3]

    sky_mask = compute_sky_mask(rgb, alpha, name)
    normal_arr = compute_normal_map(rgb, alpha, sky_mask)
    mat_arr = compute_material_map(rgb, alpha, sky_mask)

    MAPS_DIR.mkdir(parents=True, exist_ok=True)
    Image.fromarray(normal_arr, mode="RGBA").save(MAPS_DIR / f"{name}-normal.png", format="PNG", optimize=True)
    Image.fromarray(mat_arr, mode="RGBA").save(MAPS_DIR / f"{name}-mat.png", format="PNG", optimize=True)

    sky_pct = float((sky_mask > 0.5).mean() * 100.0)
    emit_pct = float((mat_arr[:, :, 2] > 120).mean() * 100.0)
    print(f"[OK] {name}: normal + mat saved (sky={sky_pct:.1f}%, emissive={emit_pct:.1f}%)")
    return True


def main() -> None:
    count = 0
    for name in SCENE_ASSETS:
        if process_asset(name):
            count += 1
    print(f"Generated HD-2D maps for {count}/{len(SCENE_ASSETS)} assets.")


if __name__ == "__main__":
    main()
