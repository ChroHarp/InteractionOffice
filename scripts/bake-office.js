'use strict';
/**
 * Build-time pre-baking script for InteractionOffice HD-2D miniature study.
 * Generates:
 *   - assets/office.splats.bin   (raw Float32Array splat buffer, 16 floats/splat)
 *   - assets/office.meta.json    (palette, camera, object anchors, dust pool metadata)
 *   - assets/office-fallback.png (1280x720 CPU-rendered fallback image)
 *   - Updates fallbackHotspot { xPct, yPct, leftPct, topPct, widthPct, heightPct } in data/categories.json
 */
const fs = require('fs');
const path = require('path');

const ink = require('@shapeshift-labs/ink-studio');
const PNG = require('@shapeshift-labs/ink-studio/cli/png.js');
const { makeBuilder, makeSculpt, KIT: K, CameraLens } = ink.load();

const root = path.resolve(__dirname, '..');
const assetsDir = path.join(root, 'assets');
const categoriesPath = path.join(root, 'data', 'categories.json');
fs.mkdirSync(assetsDir, { recursive: true });

// 52-color HD-2D miniature teacher study palette (max 64 in WebGL2)
const PALETTE = [
  0x090c16, // 0: void night indigo
  0x261a14, 0x4d3123, 0x7a4e36, 0xb37b52, // 1-4: dark walnut / oak wood
  0x593d29, 0x8c6342, 0xbf8f60, 0xe3ba88, // 5-8: honey birch / light oak
  0x141a2b, 0x222c46, 0x344366, 0x4f638f, // 9-12: slate-navy room walls
  0x5a5864, 0x8e8991, 0xc7c0c2, 0xf2ebdf, // 13-16: paper / chalk / cream
  0x11241c, 0x1e4031, 0x32664e, 0x63a682, // 17-20: chalkboard / sage green
  0x5e340e, 0x9c5a18, 0xde9128, 0xffd973, // 21-24: warm amber / brass / lamp glow
  0x113647, 0x1e647d, 0x3aa3bf, 0x8cf0ff, // 25-28: cyan monitor / LED / crystal
  0x4a161c, 0x8a2831, 0xc94449, 0xff8078, // 29-32: coral / books / toolbox
  0x291a45, 0x4c2f7a, 0x7c52b8, 0xc49eff, // 33-36: violet AI LED glow
  0x181c24, 0x2d3442, 0x535e73,           // 37-39: charcoal steel / printer frame
  0x1f3d24, 0x346b39, 0x529954, 0x85c97a, // 40-43: botanical plant greens
  0x6b2f1f, 0x9c4932, 0xc4674b,           // 44-46: terracotta clay pot
  0x1b2b4d, 0x2f4d7a, 0x5c8ad1,           // 47-49: twilight window sky
  0x2e221b, 0x453227                      // 50-51: dark wainscoting / espresso
];

const SEED = 20261207;
const B = makeBuilder(SEED, PALETTE, { initialCapacity: 1 << 18 });
const S = K.sculpt(makeSculpt(B));

// Lighting budget: 1 directional key light + 4 local point lights
S.sun = B.norm([-0.46, 0.84, 0.44]);
S.amb = 0.24;
S.sky = 0.26;
S.sunK = 0.68;
S.aoR = 0.22;
S.aoK = 1.35;
S.shK = 8;
S.wob = 0.012;
S.lights = [
  // Point light 1: warm amber banker's desk lamp illuminating admin desk & left bookcase
  { p: [-2.85, 1.85, 0.75], r: 6.5, s: 0.70, sh: true },
  // Point light 2: soft violet/cool glow illuminating AI station & games area
  { p: [1.75, 2.0, 4.0], r: 6.2, s: 0.50, sh: false },
  // Point light 3: back-wall gallery light illuminating chalkboard, geometry models & server rack
  { p: [-1.2, 2.8, -4.6], r: 7.5, s: 0.45, sh: false },
  // Point light 4: maker corner & front-left twilight window fill
  { p: [-4.8, 2.2, 4.1], r: 5.8, s: 0.48, sh: false }
];

// Helper to build a 3x3 orthonormal [U, V, W] frame for S.torus where V is the ring normal
function torusFrame(nx, ny, nz) {
  const V = B.norm([nx, ny, nz]);
  const ref = Math.abs(V[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const U = B.norm([
    ref[1] * V[2] - ref[2] * V[1],
    ref[2] * V[0] - ref[0] * V[2],
    ref[0] * V[1] - ref[1] * V[0]
  ]);
  const W = [
    V[1] * U[2] - V[2] * U[1],
    V[2] * U[0] - V[0] * U[2],
    V[0] * U[1] - V[1] * U[0]
  ];
  return [U, V, W];
}

// Materials
const MAT = {
  darkWood: { r: [1, 2, 3, 4], mod: (x, y, z) => 0.1 * Math.sin(z * 9 + x * 0.35) },
  lightWood: { r: [5, 6, 7, 8], mod: (x, y, z) => 0.08 * (B.n3(x * 2.5, y * 2.5, z * 2.5) - 0.5) },
  wainscot: { r: [50, 51, 2, 3], mod: (x, y, z) => 0.07 * Math.sin((x + z) * 14) },
  wall: { r: [9, 10, 11, 12], mod: (x, y, z) => 0.06 * (B.n3(x * 1.3, y * 1.3, z * 1.3) - 0.5) },
  cream: { r: [13, 14, 15, 16] },
  chalkboard: { r: [17, 17, 18, 19] },
  amber: { r: [21, 22, 23, 24] },
  amberGlow: { r: [22, 23, 24], em: true, v: 0.92 },
  cyan: { r: [25, 26, 27, 28] },
  cyanGlow: { r: [26, 27, 28], em: true, v: 0.95 },
  red: { r: [29, 30, 31, 32] },
  redGlow: { r: [30, 31, 32], em: true, v: 0.88 },
  violet: { r: [33, 34, 35, 36] },
  violetGlow: { r: [34, 35, 36], em: true, v: 0.95 },
  steel: { r: [37, 38, 39, 14] },
  rug: { r: [17, 18, 19, 20], mod: (x, y, z) => 0.14 * Math.sin(x * 7) * Math.sin(z * 7) },
  foliage: { r: [40, 41, 42, 43], mod: (x, y, z) => 0.12 * (B.n3(x * 4, y * 4, z * 4) - 0.5) },
  terracotta: { r: [44, 45, 46] },
  twilightGlow: { r: [47, 48, 49], em: true, v: 0.78 }
};

// =====================================================================
// 1. EXPANDED ROOM SHELL & ARCHITECTURAL DETAILS (14.4 x 13.0, floor y=0)
// =====================================================================
S.box([0, -0.22, 0], [7.2, 0.22, 6.5], MAT.darkWood, { res: 0.14, rd: 0.04 });     // floor slab
S.box([0, 2.5, -6.58], [7.2, 2.5, 0.16], MAT.wall, { res: 0.14 });               // back wall
S.box([-7.28, 2.5, 0], [0.16, 2.5, 6.5], MAT.wall, { res: 0.14 });               // left wall

// Baseboards, wood wainscoting, chair-rail & crown molding
S.box([0, 0.13, -6.38], [7.1, 0.13, 0.05], MAT.lightWood, { res: 0.11 });
S.box([-7.08, 0.13, 0], [0.05, 0.13, 6.4], MAT.lightWood, { res: 0.11 });
S.box([0, 0.62, -6.40], [7.1, 0.46, 0.03], MAT.wainscot, { res: 0.12 });
S.box([-7.10, 0.62, 0], [0.03, 0.46, 6.4], MAT.wainscot, { res: 0.12 });
S.box([0, 1.15, -6.37], [7.1, 0.045, 0.06], MAT.lightWood, { res: 0.10 });
S.box([-7.07, 1.15, 0], [0.06, 0.045, 6.4], MAT.lightWood, { res: 0.10 });
S.box([0, 4.90, -6.36], [7.1, 0.09, 0.08], MAT.lightWood, { res: 0.11 });
S.box([-7.06, 4.90, 0], [0.08, 0.09, 6.4], MAT.lightWood, { res: 0.11 });

// Recessed 4-pane studio window on front-left wall (x = -7.1, z[1.6..4.4], y[1.4..3.8])
S.box([-7.09, 2.6, 3.0], [0.04, 1.18, 1.38], MAT.darkWood, { res: 0.08 });       // recessed backing
S.box([-7.04, 2.6, 3.0], [0.03, 1.04, 1.24], MAT.twilightGlow, { res: 0.065 }); // twilight sky glass
// Outer frame bars (top, bottom, left, right) + center mullions
S.box([-7.02, 3.72, 3.0], [0.07, 0.09, 1.42], MAT.lightWood, { res: 0.065 });
S.box([-6.98, 1.42, 3.0], [0.11, 0.08, 1.48], MAT.lightWood, { res: 0.065 });
S.box([-7.02, 2.6, 1.66], [0.07, 1.12, 0.09], MAT.lightWood, { res: 0.065 });
S.box([-7.02, 2.6, 4.34], [0.07, 1.12, 0.09], MAT.lightWood, { res: 0.065 });
S.box([-6.99, 2.6, 3.0], [0.04, 1.08, 0.05], MAT.lightWood, { res: 0.055 }); // vertical mullion
S.box([-6.99, 2.6, 3.0], [0.04, 0.05, 1.28], MAT.lightWood, { res: 0.055 }); // horizontal mullion

// Potted corner plant ([-5.9, 0, -5.5])
S.lathe([-5.9, 0.0, -5.5], 0.58, [0.24, 0.33], MAT.terracotta, { res: 0.065 });
S.box([-5.9, 0.57, -5.5], [0.26, 0.04, 0.26], MAT.darkWood, { res: 0.065 });
S.tube([[-5.9, 0.58, -5.5], [-5.95, 1.05, -5.45], [-5.88, 1.48, -5.52]], 0.05, 0.03, MAT.darkWood, { res: 0.055 });
S.ball([-5.92, 1.35, -5.5], 0.42, MAT.foliage, { res: 0.06 });
S.ball([-6.22, 1.15, -5.32], 0.28, MAT.foliage, { res: 0.058 });
S.ball([-5.58, 1.22, -5.65], 0.30, MAT.foliage, { res: 0.058 });
S.ball([-5.85, 1.68, -5.42], 0.26, MAT.foliage, { res: 0.055 });

// Woven emerald-and-gold area rug beneath main admin desk (x[-4.2..0.4], z[-0.8..3.0])
S.box([-1.9, 0.025, 1.1], [2.3, 0.025, 1.9], MAT.rug, { res: 0.095, rd: 0.02 });
S.box([-1.9, 0.032, 1.1], [2.05, 0.02, 1.65], { r: [22, 23, 24] }, { res: 0.09 });
S.box([-1.9, 0.036, 1.1], [1.85, 0.018, 1.45], MAT.rug, { res: 0.09 });

// =====================================================================
// 2. OBJECT 3 — 📐 黑板／幾何模型區 (math) | x[-3.6..1.2], z[-6.4..-4.5]
// =====================================================================
// Large framed green chalkboard on back wall facing +Z
S.box([-1.2, 2.95, -6.36], [2.15, 0.98, 0.07], MAT.lightWood, { res: 0.08 });
S.box([-1.2, 2.95, -6.31], [2.0, 0.85, 0.03], MAT.chalkboard, { res: 0.075 });
// Chalk tray, colored chalk sticks & felt eraser
S.box([-1.2, 1.97, -6.22], [2.06, 0.045, 0.11], MAT.lightWood, { res: 0.06 });
S.box([-2.2, 2.03, -6.19], [0.11, 0.025, 0.05], MAT.steel, { res: 0.048 });   // eraser
S.box([-1.65, 2.02, -6.19], [0.06, 0.016, 0.018], MAT.cream, { res: 0.045 });
S.box([-1.45, 2.02, -6.19], [0.06, 0.016, 0.018], MAT.cyanGlow, { res: 0.045 });
S.box([-1.25, 2.02, -6.19], [0.06, 0.016, 0.018], MAT.amberGlow, { res: 0.045 });
// Crisp chalk equations & geometry diagrams
S.box([-2.38, 3.25, -6.28], [0.55, 0.028, 0.015], MAT.cream, { res: 0.05 });
S.box([-2.28, 2.98, -6.28], [0.68, 0.026, 0.015], MAT.cyanGlow, { res: 0.05 });
S.box([-2.35, 2.70, -6.28], [0.46, 0.026, 0.015], MAT.cream, { res: 0.05 });
S.torus([-0.95, 3.0, -6.26], 0.34, 0.028, MAT.amberGlow, { res: 0.048, ax: torusFrame(0, 0, 1) });
S.box([-0.95, 3.0, -6.28], [0.44, 0.018, 0.012], MAT.cream, { res: 0.048 });
S.box([-0.95, 3.0, -6.28], [0.018, 0.44, 0.012], MAT.cream, { res: 0.048 });
S.box([0.12, 3.12, -6.28], [0.40, 0.28, 0.015], MAT.cream, { res: 0.055 });
S.box([0.12, 3.12, -6.27], [0.32, 0.20, 0.012], MAT.chalkboard, { res: 0.052 });

// Oak credenza cabinet below chalkboard (z = -5.45)
S.box([-1.2, 0.56, -5.45], [2.1, 0.54, 0.56], MAT.darkWood, { res: 0.085, rd: 0.02 });
S.box([-1.2, 1.13, -5.45], [2.18, 0.05, 0.60], MAT.lightWood, { res: 0.075 });
for (const dx of [-2.7, -1.7, -0.7, 0.3]) {
  S.box([dx, 0.56, -4.88], [0.44, 0.42, 0.03], MAT.lightWood, { res: 0.07 });
  S.box([dx + (dx < -1.2 ? 0.14 : -0.14), 0.62, -4.84], [0.025, 0.09, 0.025], MAT.amber, { res: 0.05 });
}
// Display pedestals & geometric polyhedra models
S.box([-2.45, 1.24, -5.42], [0.24, 0.06, 0.24], MAT.steel, { res: 0.055 });
S.regular('d8', [-2.45, 1.60, -5.42], 0.30, MAT.cyanGlow, { res: 0.052 });
S.box([-1.2, 1.24, -5.38], [0.26, 0.06, 0.26], MAT.steel, { res: 0.055 });
S.torus([-1.2, 1.66, -5.38], 0.26, 0.075, MAT.amberGlow, { res: 0.05, ax: torusFrame(0.22, 0.35, 0.91) });
S.box([0.05, 1.24, -5.42], [0.24, 0.06, 0.24], MAT.steel, { res: 0.055 });
S.regular('d20', [0.05, 1.58, -5.42], 0.28, MAT.violetGlow, { res: 0.052 });
// Stacked math volumes on right end
S.box([0.74, 1.22, -5.42], [0.18, 0.05, 0.24], MAT.red, { res: 0.055 });
S.box([0.72, 1.32, -5.42], [0.16, 0.045, 0.22], MAT.cream, { res: 0.055 });
S.box([0.74, 1.40, -5.42], [0.15, 0.04, 0.20], MAT.cyan, { res: 0.055 });

// =====================================================================
// 3. OBJECT 6 — ⚙️ 工具架／伺服器主機 (automation) | x[2.6..6.4], z[-6.4..-4.3]
// =====================================================================
// Tall 42U server rack tower (x = 3.45, z = -5.35, facing +Z)
S.box([3.45, 1.56, -5.35], [0.65, 1.56, 0.62], MAT.steel, { res: 0.08, rd: 0.02 });
S.box([3.45, 3.16, -5.35], [0.60, 0.05, 0.56], MAT.darkWood, { res: 0.07 }); // top vent cap
// Vertical rack rails
S.box([2.86, 1.56, -4.72], [0.05, 1.46, 0.03], MAT.cream, { res: 0.06 });
S.box([4.04, 1.56, -4.72], [0.05, 1.46, 0.03], MAT.cream, { res: 0.06 });
// 6 distinct blade units with glowing cyan/amber status LEDs
for (let row = 0; row < 6; row++) {
  const ly = 0.52 + row * 0.44;
  S.box([3.45, ly, -4.71], [0.50, 0.14, 0.025], MAT.wainscot, { res: 0.055 });
  S.box([3.45, ly - 0.04, -4.69], [0.42, 0.03, 0.015], MAT.steel, { res: 0.048 });
  S.box([3.06, ly + 0.05, -4.68], [0.045, 0.025, 0.015], row % 2 === 0 ? MAT.cyanGlow : MAT.amberGlow, { res: 0.045 });
  S.box([3.20, ly + 0.05, -4.68], [0.045, 0.025, 0.015], MAT.cyanGlow, { res: 0.045 });
  S.box([3.34, ly + 0.05, -4.68], [0.045, 0.025, 0.015], row % 3 === 0 ? MAT.redGlow : MAT.amberGlow, { res: 0.045 });
}

// Wall pegboard with hanging wrench, gear & calipers (x = 5.35, z = -6.34)
S.box([5.35, 2.65, -6.34], [0.82, 0.88, 0.05], MAT.steel, { res: 0.075 });
S.box([4.88, 2.82, -6.27], [0.055, 0.34, 0.035], MAT.cream, { res: 0.05 }); // wrench handle
S.box([4.88, 3.16, -6.27], [0.10, 0.06, 0.04], MAT.cream, { res: 0.05 });  // wrench jaw
S.torus([5.42, 2.86, -6.24], 0.20, 0.045, MAT.amber, { res: 0.048, ax: torusFrame(0, 0, 1) }); // gear
S.box([5.86, 2.78, -6.27], [0.04, 0.30, 0.03], MAT.cyan, { res: 0.05 });   // calipers
S.box([5.78, 3.00, -6.27], [0.12, 0.04, 0.03], MAT.cyan, { res: 0.05 });

// 3-drawer red rolling tool chest + portable top toolbox (x = 5.35, z = -5.25)
for (const cx of [4.80, 5.90]) {
  for (const cz of [-5.65, -4.85]) {
    S.ball([cx, 0.07, cz], 0.07, MAT.steel, { res: 0.055 });
  }
}
S.box([5.35, 0.72, -5.25], [0.68, 0.58, 0.52], MAT.red, { res: 0.075, rd: 0.02 });
for (const dy of [0.40, 0.72, 1.04]) {
  S.box([5.35, dy, -4.72], [0.58, 0.12, 0.025], MAT.wainscot, { res: 0.055 });
  S.box([5.35, dy + 0.02, -4.68], [0.34, 0.022, 0.02], MAT.cream, { res: 0.048 });
}
S.box([5.35, 1.44, -5.25], [0.42, 0.14, 0.26], MAT.red, { res: 0.06, rd: 0.02 });
S.box([5.35, 1.62, -5.25], [0.18, 0.025, 0.03], MAT.steel, { res: 0.048 });

// =====================================================================
// 4. OBJECT 4 — 🏫 班級公佈欄／書櫃 (class) | x[-7.1..-5.1], z[-5.0..0.4]
// =====================================================================
// Tall 4-tier walnut bookcase facing +X (x = -6.38, z[-4.8..-2.3])
S.box([-6.50, 1.78, -3.55], [0.46, 1.78, 1.18], MAT.darkWood, { res: 0.085 });
S.box([-6.42, 3.58, -3.55], [0.54, 0.08, 1.24], MAT.lightWood, { res: 0.075 }); // cornice
for (const sy of [0.42, 1.18, 1.94, 2.70, 3.44]) {
  S.box([-6.36, sy, -3.55], [0.46, 0.045, 1.10], MAT.lightWood, { res: 0.07 });
}
// Book spines across shelves
const bookMats = [MAT.red, MAT.cyan, MAT.amber, MAT.cream, MAT.violet, MAT.foliage];
let bi = 0;
for (const sy of [0.76, 1.52, 2.28, 3.04]) {
  for (let bz = -4.48; bz <= -2.62; bz += 0.22) {
    const bh = 0.24 + (bi % 4) * 0.035;
    S.box([-6.22, sy + (bh - 0.26) * 0.5, bz], [0.18, bh, 0.085], bookMats[bi % bookMats.length], { res: 0.055 });
    bi++;
  }
}
// Small golden trophy cup on top of bookcase
S.lathe([-6.32, 3.66, -3.55], 0.34, [0.11, 0.14], MAT.amberGlow, { res: 0.05 });

// Framed cork bulletin board facing +X (x = -7.02, z[-1.9..0.3])
S.box([-7.02, 2.45, -0.8], [0.07, 1.05, 1.05], MAT.lightWood, { res: 0.075 });
S.box([-6.96, 2.45, -0.8], [0.04, 0.93, 0.93], MAT.amber, { res: 0.07 });
// Pinned notices, sticky notes, red pushpins & gold honor plaque
S.box([-6.91, 2.86, -1.32], [0.025, 0.24, 0.24], MAT.cream, { res: 0.052 });
S.box([-6.91, 2.78, -0.78], [0.025, 0.28, 0.30], MAT.cyanGlow, { res: 0.052 });
S.box([-6.91, 2.82, -0.22], [0.025, 0.22, 0.22], MAT.amberGlow, { res: 0.052 });
S.box([-6.91, 2.08, -1.25], [0.025, 0.22, 0.28], MAT.red, { res: 0.052 });
S.box([-6.91, 2.04, -0.74], [0.025, 0.18, 0.18], MAT.cream, { res: 0.052 });
S.box([-6.90, 2.06, -0.22], [0.032, 0.25, 0.30], MAT.amberGlow, { res: 0.05 }); // honor plaque
for (const [py, pz] of [[3.05, -1.32], [3.00, -0.78], [2.98, -0.22], [2.25, -1.25]]) {
  S.ball([-6.88, py, pz], 0.032, MAT.redGlow, { res: 0.045 });
}

// =====================================================================
// 5. OBJECT 1 — 💻 辦公桌電腦 (admin) | x[-3.4..-0.4], z[0.2..2.4]
// =====================================================================
// Wide oak executive desk facing +Z (x = -1.9, z = 1.05)
S.box([-1.9, 1.04, 1.05], [1.32, 0.06, 0.72], MAT.lightWood, { res: 0.072, rd: 0.02 });
// Left legs
for (const lz of [0.48, 1.62]) {
  S.box([-3.08, 0.49, lz], [0.075, 0.49, 0.075], MAT.darkWood, { res: 0.075 });
}
// Right drawer pedestal + 3 brass handles
S.box([-0.92, 0.49, 1.05], [0.32, 0.49, 0.62], MAT.darkWood, { res: 0.075 });
for (const dy of [0.24, 0.50, 0.76]) {
  S.box([-0.92, dy, 1.68], [0.26, 0.10, 0.025], MAT.lightWood, { res: 0.055 });
  S.box([-0.92, dy, 1.71], [0.10, 0.02, 0.02], MAT.amber, { res: 0.045 });
}
// Desk mat
S.box([-2.05, 1.108, 1.18], [0.58, 0.012, 0.32], MAT.steel, { res: 0.055 });
// Ultrawide thin-bezel monitor + stand + UI screen glow
S.box([-2.0, 1.17, 0.66], [0.20, 0.07, 0.12], MAT.steel, { res: 0.055 });
S.box([-2.0, 1.42, 0.62], [0.06, 0.22, 0.05], MAT.steel, { res: 0.052 });
S.box([-2.0, 1.68, 0.64], [0.68, 0.36, 0.038], MAT.steel, { res: 0.055, rd: 0.015 });
S.box([-2.0, 1.68, 0.685], [0.62, 0.30, 0.015], MAT.cyanGlow, { res: 0.048 });
S.box([-2.22, 1.78, 0.70], [0.18, 0.04, 0.01], MAT.amberGlow, { res: 0.045 });
// Mechanical keyboard, mouse, coffee mug & stacked document folders
S.box([-2.05, 1.135, 1.16], [0.36, 0.022, 0.13], MAT.steel, { res: 0.05 });
S.box([-1.52, 1.13, 1.16], [0.055, 0.022, 0.085], MAT.cream, { res: 0.048 });
S.lathe([-1.32, 1.10, 0.92], 0.16, [0.07, 0.075], MAT.cream, { res: 0.048 });
S.box([-0.94, 1.16, 0.88], [0.22, 0.06, 0.26], MAT.red, { res: 0.058 });
S.box([-0.92, 1.26, 0.88], [0.20, 0.045, 0.24], MAT.cream, { res: 0.058 });
// Warm brass banker's desk lamp
S.lathe([-2.92, 1.10, 0.72], 0.11, [0.14, 0.09], MAT.amber, { res: 0.055 });
S.tube([[-2.92, 1.21, 0.72], [-2.88, 1.64, 0.76], [-2.70, 1.74, 0.82]], 0.035, 0.028, MAT.amber, { res: 0.05 });
S.lathe([-2.68, 1.62, 0.84], 0.18, [0.22, 0.10], MAT.amberGlow, { res: 0.052 });
// 5-star swivel chair in front of desk (facing -Z)
S.lathe([-2.0, 0.05, 1.92], 0.38, [0.28, 0.06], MAT.steel, { res: 0.068 });
S.box([-2.0, 0.50, 1.92], [0.30, 0.055, 0.28], MAT.steel, { res: 0.06, rd: 0.03 });
S.box([-2.0, 0.88, 2.16], [0.28, 0.34, 0.055], MAT.steel, { res: 0.06, rd: 0.03 });
S.box([-2.32, 0.66, 1.92], [0.045, 0.12, 0.18], MAT.steel, { res: 0.055 });
S.box([-1.68, 0.66, 1.92], [0.045, 0.12, 0.18], MAT.steel, { res: 0.055 });

// =====================================================================
// 6. OBJECT 2 — 🕹️ 遊戲展示櫃／桌遊桌 (games) | x[3.6..6.6], z[-0.4..2.6]
// =====================================================================
// Retro arcade cabinet facing +Z (x = 5.72, z = 0.38)
S.box([5.72, 1.22, 0.32], [0.54, 1.22, 0.46], MAT.darkWood, { res: 0.072 });
S.box([5.72, 1.66, 0.78], [0.42, 0.32, 0.04], MAT.cyanGlow, { res: 0.05 });   // CRT screen
S.box([5.72, 2.24, 0.78], [0.44, 0.12, 0.06], MAT.amberGlow, { res: 0.052 }); // marquee
S.box([5.72, 1.16, 0.86], [0.46, 0.06, 0.14], MAT.red, { res: 0.055 });       // control deck
S.box([5.46, 1.27, 0.88], [0.025, 0.07, 0.025], MAT.cream, { res: 0.045 });   // joystick shaft
S.ball([5.46, 1.36, 0.88], 0.048, MAT.redGlow, { res: 0.045 });               // joystick ball
S.ball([5.72, 1.24, 0.88], 0.035, MAT.cyanGlow, { res: 0.045 });              // button 1
S.ball([5.86, 1.24, 0.88], 0.035, MAT.amberGlow, { res: 0.045 });             // button 2
S.box([5.72, 0.56, 0.78], [0.28, 0.24, 0.03], MAT.steel, { res: 0.055 });     // coin door

// Board game table (x = 4.35, z = 1.48)
S.lathe([4.35, 0.0, 1.48], 0.82, [0.24, 0.10], MAT.steel, { res: 0.068 });
S.box([4.35, 0.88, 1.48], [0.72, 0.055, 0.78], MAT.lightWood, { res: 0.065, rd: 0.03 });
// Checkered board & glowing pieces & stacked board game boxes
S.box([4.20, 0.95, 1.48], [0.40, 0.025, 0.40], MAT.cream, { res: 0.05 });
S.box([4.20, 0.975, 1.48], [0.26, 0.015, 0.26], MAT.chalkboard, { res: 0.048 });
S.ball([4.08, 1.04, 1.36], 0.065, MAT.redGlow, { res: 0.045 });
S.ball([4.32, 1.04, 1.60], 0.065, MAT.cyanGlow, { res: 0.045 });
S.ball([4.34, 1.03, 1.36], 0.055, MAT.amberGlow, { res: 0.045 });
S.box([4.78, 1.01, 1.12], [0.18, 0.08, 0.22], MAT.red, { res: 0.055 });
S.box([4.78, 1.14, 1.12], [0.16, 0.05, 0.19], MAT.amber, { res: 0.055 });
S.box([4.78, 1.24, 1.12], [0.14, 0.045, 0.16], MAT.violet, { res: 0.055 });
// Two wooden stools
for (const sx of [3.86, 4.86]) {
  S.lathe([sx, 0.0, 2.34], 0.54, [0.18, 0.08], MAT.darkWood, { res: 0.06 });
  S.box([sx, 0.56, 2.34], [0.20, 0.045, 0.20], MAT.lightWood, { res: 0.055, rd: 0.02 });
}

// =====================================================================
// 7. OBJECT 7 — 🛠️ 3D 列印機／創客角 (hardware) | x[-6.0..-3.6], z[3.2..5.6]
// =====================================================================
// Heavy maker workbench facing +Z (x = -4.8, z = 4.4)
S.box([-4.8, 0.96, 4.4], [1.08, 0.06, 0.76], MAT.lightWood, { res: 0.07, rd: 0.02 });
for (const lx of [-5.74, -3.86]) {
  for (const lz of [3.76, 5.04]) {
    S.box([lx, 0.45, lz], [0.075, 0.45, 0.075], MAT.steel, { res: 0.07 });
  }
}
// Lower shelf & storage bins
S.box([-4.8, 0.26, 4.4], [0.98, 0.04, 0.66], MAT.darkWood, { res: 0.075 });
S.box([-5.25, 0.44, 4.4], [0.28, 0.14, 0.34], MAT.cyan, { res: 0.06 });
S.box([-4.35, 0.44, 4.4], [0.28, 0.14, 0.34], MAT.amber, { res: 0.06 });

// Detailed gantry 3D printer (x = -4.95, z = 4.35)
S.box([-4.95, 1.07, 4.35], [0.48, 0.055, 0.46], MAT.steel, { res: 0.058 }); // heated bed base
S.box([-4.95, 1.135, 4.35], [0.36, 0.02, 0.36], MAT.cream, { res: 0.052 }); // print plate
S.box([-5.38, 1.68, 4.35], [0.055, 0.56, 0.06], MAT.steel, { res: 0.055 }); // left Z column
S.box([-4.52, 1.68, 4.35], [0.055, 0.56, 0.06], MAT.steel, { res: 0.055 }); // right Z column
S.box([-4.95, 2.24, 4.35], [0.48, 0.055, 0.065], MAT.steel, { res: 0.055 }); // top gantry bar
S.box([-4.95, 1.64, 4.35], [0.40, 0.04, 0.04], MAT.steel, { res: 0.05 });   // X rail
// Extruder carriage + glowing orange nozzle + half-printed model
S.box([-4.95, 1.54, 4.35], [0.095, 0.11, 0.095], MAT.amberGlow, { res: 0.045 });
S.regular('d8', [-4.95, 1.28, 4.35], 0.16, MAT.amberGlow, { res: 0.045 });
// Red filament spool + guide tube
S.torus([-4.95, 2.52, 4.35], 0.18, 0.06, MAT.red, { res: 0.048, ax: torusFrame(0, 0, 1) });
S.tube([[-4.95, 2.34, 4.35], [-4.86, 2.0, 4.35], [-4.95, 1.66, 4.35]], 0.022, 0.022, MAT.redGlow, { res: 0.045 });
// Cyan Voronoi prototype & warm work lamp
S.box([-4.08, 1.14, 4.46], [0.18, 0.13, 0.18], MAT.cyan, { res: 0.055 });
S.lathe([-5.68, 1.02, 3.92], 0.08, [0.11, 0.08], MAT.steel, { res: 0.055 });
S.tube([[-5.68, 1.10, 3.92], [-5.66, 1.56, 3.98], [-5.48, 1.62, 4.10]], 0.026, 0.024, MAT.steel, { res: 0.05 });
S.ball([-5.46, 1.56, 4.12], 0.09, MAT.amberGlow, { res: 0.048 });

// =====================================================================
// 8. OBJECT 5 — 🤖 備課工作站／麥克風 (ai) | x[0.4..3.2], z[3.0..5.4]
// =====================================================================
// Modern studio workstation desk facing +Z (x = 1.8, z = 4.2)
S.box([1.8, 0.96, 4.2], [1.15, 0.055, 0.72], MAT.lightWood, { res: 0.07, rd: 0.02 });
for (const lx of [0.80, 2.80]) {
  for (const lz of [3.62, 4.78]) {
    S.box([lx, 0.46, lz], [0.065, 0.46, 0.065], MAT.steel, { res: 0.07 });
  }
}
// Rear monitor riser shelf + violet LED accent strip
S.box([1.8, 1.09, 3.84], [0.95, 0.045, 0.24], MAT.darkWood, { res: 0.06 });
S.box([1.8, 1.02, 3.55], [0.92, 0.025, 0.025], MAT.violetGlow, { res: 0.05 });
// Dual left/right studio monitor speakers
for (const sx of [0.96, 2.64]) {
  S.box([sx, 1.32, 3.86], [0.14, 0.20, 0.14], MAT.steel, { res: 0.055 });
  S.torus([sx, 1.28, 4.02], 0.075, 0.022, MAT.cyanGlow, { res: 0.045, ax: torusFrame(0, 0, 1) });
}
// Glowing violet waveform monitor + angled AI tablet
S.box([1.8, 1.54, 3.82], [0.48, 0.30, 0.036], MAT.steel, { res: 0.052 });
S.box([1.8, 1.54, 3.86], [0.42, 0.24, 0.015], MAT.violetGlow, { res: 0.048 });
S.box([1.8, 1.54, 3.875], [0.34, 0.04, 0.01], MAT.cyanGlow, { res: 0.045 });
S.box([2.38, 1.16, 4.36], [0.24, 0.16, 0.03], MAT.steel, { res: 0.05 });
S.box([2.38, 1.17, 4.39], [0.20, 0.12, 0.015], MAT.cyanGlow, { res: 0.046 });
// Articulated boom arm + condenser microphone with shock mount & glowing ring
S.box([1.05, 1.04, 3.74], [0.08, 0.04, 0.08], MAT.steel, { res: 0.055 });
S.tube([[1.05, 1.07, 3.74], [1.16, 1.72, 3.88], [1.46, 1.66, 4.22]], 0.03, 0.025, MAT.steel, { res: 0.05 });
S.lathe([1.46, 1.44, 4.24], 0.24, [0.075, 0.09], MAT.violet, { res: 0.045 });
S.ball([1.46, 1.69, 4.24], 0.08, MAT.violetGlow, { res: 0.045 });
// Compact audio mixer interface with glowing faders
S.box([1.82, 1.045, 4.44], [0.24, 0.035, 0.18], MAT.steel, { res: 0.05 });
S.box([1.74, 1.08, 4.44], [0.03, 0.015, 0.10], MAT.cyanGlow, { res: 0.045 });
S.box([1.84, 1.08, 4.44], [0.03, 0.015, 0.10], MAT.amberGlow, { res: 0.045 });

// Bake all solid SDF geometry first
S.bake();
const solidCount = B.count();

// =====================================================================
// 9. FLOATING DUST MOTES (3D drifting sway + gentle rising sparkles)
// =====================================================================
const dustStart = B.count();
const DUST_COUNT = 95;
for (let i = 0; i < DUST_COUNT; i++) {
  const x = B.rr(-6.2, 6.2);
  const y = B.rr(0.55, 4.1);
  const z = B.rr(-5.6, 5.4);
  const isWarm = i % 3 !== 0;
  const col = isWarm ? B.P[24] : B.P[28];
  const r = B.rr(0.015, 0.026);
  if (i < 55) {
    B.iso(x, y, z, r, col, 2, {
      k: 11,
      em: true,
      nd: true,
      ph: B.rr(0, B.TAU),
      sp: B.rr(0.45, 0.95),
      rg: B.rr(0.18, 0.42)
    });
  } else {
    B.iso(x, y, z, r, col, 2, {
      k: 3,
      em: true,
      nd: true,
      ph: B.rr(0, 1.0),
      sp: B.rr(0.16, 0.34),
      rg: B.rr(1.6, 3.2),
      ex: 0.12
    });
  }
}
const dustCount = B.count() - dustStart;

const OVERVIEW_CAM = {
  target: [0.0, 1.45, -0.35],
  dist: 21.8,
  yaw: 0.66,
  pitch: 0.40,
  fov: (38 * Math.PI) / 180,
  composition: [0.46, 0.5]
};

const world = B.finish({
  cam: OVERVIEW_CAM,
  detail: 18,
  dither: 0.14,
  radius: 16
});

console.log(`Baked solids: ${solidCount} splats, Dust motes: ${dustCount} splats, Total: ${world.count} splats`);

if (world.count < 80000 || world.count > 175000) {
  console.warn(`WARNING: Total splats (${world.count}) outside target budget [80k-175k]!`);
}

// Compute exact 2D fallback hotspots & bounding boxes using Ink Studio's CameraLens projection
const WIDTH = 1280;
const HEIGHT = 720;
const categories = JSON.parse(fs.readFileSync(categoriesPath, 'utf8'));
const lensFrame = CameraLens.frame(world, { camera: OVERVIEW_CAM }, WIDTH, HEIGHT);
const focal = HEIGHT / (2 * lensFrame.tangent);
const projector = CameraLens.rasterProjector({
  view: lensFrame.view,
  focal,
  ortho: lensFrame.ortho,
  width: WIDTH,
  height: HEIGHT
});

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));
const round1 = val => Math.round(val * 10) / 10;

for (const cat of categories) {
  const boxes = cat.hitBoxes || [cat.aabb];
  let bMinX = Infinity;
  let bMinY = Infinity;
  let bMinZ = Infinity;
  let bMaxX = -Infinity;
  let bMaxY = -Infinity;
  let bMaxZ = -Infinity;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const box of boxes) {
    bMinX = Math.min(bMinX, box.min[0]);
    bMinY = Math.min(bMinY, box.min[1]);
    bMinZ = Math.min(bMinZ, box.min[2]);
    bMaxX = Math.max(bMaxX, box.max[0]);
    bMaxY = Math.max(bMaxY, box.max[1]);
    bMaxZ = Math.max(bMaxZ, box.max[2]);

    for (const x of [box.min[0], box.max[0]]) {
      for (const y of [box.min[1], box.max[1]]) {
        for (const z of [box.min[2], box.max[2]]) {
          const vp = projector.viewPoint([x, y, z]);
          const [sx, sy] = projector.project(vp);
          minX = Math.min(minX, sx);
          maxX = Math.max(maxX, sx);
          minY = Math.min(minY, sy);
          maxY = Math.max(maxY, sy);
        }
      }
    }
  }

  const center = [
    (bMinX + bMaxX) * 0.5,
    (bMinY + bMaxY) * 0.55,
    (bMinZ + bMaxZ) * 0.5
  ];
  const vpCenter = projector.viewPoint(center);
  const [cx, cy] = projector.project(vpCenter);

  let leftPct = clamp((minX / WIDTH) * 100, 0, 95);
  let topPct = clamp((minY / HEIGHT) * 100, 0, 94);
  let widthPct = clamp(((maxX - minX) / WIDTH) * 100, 5, 100 - leftPct);
  let heightPct = clamp(((maxY - minY) / HEIGHT) * 100, 6, 100 - topPct);

  cat.fallbackHotspot = {
    xPct: round1(clamp((cx / WIDTH) * 100, 0, 100)),
    yPct: round1(clamp((cy / HEIGHT) * 100, 0, 100)),
    leftPct: round1(leftPct),
    topPct: round1(topPct),
    widthPct: round1(widthPct),
    heightPct: round1(heightPct)
  };
}
fs.writeFileSync(categoriesPath, JSON.stringify(categories, null, 2) + '\n', 'utf8');

// Export raw Float32Array bytes
const binPath = path.join(assetsDir, 'office.splats.bin');
const splatBytes = Buffer.from(world.data.buffer, world.data.byteOffset, world.count * 16 * 4);
fs.writeFileSync(binPath, splatBytes);

// Export scene metadata
const metaPath = path.join(assetsDir, 'office.meta.json');
const meta = {
  count: world.count,
  solidCount,
  dustStart,
  dustCount,
  pal: PALETTE,
  seed: SEED,
  cam: OVERVIEW_CAM,
  detail: world.detail,
  dither: world.dither,
  radius: world.radius,
  moving: Array.from(world.moving || [])
};
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');

// Render 1280x720 CPU fallback PNG
console.log('Rendering 1280x720 fallback PNG via Ink Studio CPU renderer...');
const rendered = ink.render(world, { w: WIDTH, h: HEIGHT, px: 1, colored: true, t: 0 });
const fallbackPath = path.join(assetsDir, 'office-fallback.png');
PNG.write(fallbackPath, rendered.w, rendered.h, rendered.rgb);

console.log(`Wrote:
  - ${binPath} (${(splatBytes.length / 1024 / 1024).toFixed(2)} MB)
  - ${metaPath}
  - ${fallbackPath} (${rendered.w}x${rendered.h})
  - Updated fallbackHotspot in ${categoriesPath}`);
