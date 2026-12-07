'use strict';
/**
 * Build-time pre-baking script for 2nd-tier High-Detail close-up objects.
 * Each HD model is baked in exact office world coordinates with matching room lighting,
 * containing ONLY the hero furniture/props so it can replace the low-res object in-place
 * inside the live office room.
 */
const fs = require('fs');
const path = require('path');

const ink = require('@shapeshift-labs/ink-studio');
const { makeBuilder, makeSculpt, KIT: K } = ink.load();

const root = path.resolve(__dirname, '..');
const hdDir = path.join(root, 'assets', 'hd');
fs.mkdirSync(hdDir, { recursive: true });

// Exact 52-color palette shared with assets/office.splats.bin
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

function createWorldStudio() {
  const B = makeBuilder(SEED, PALETTE, { initialCapacity: 1 << 18 });
  const S = K.sculpt(makeSculpt(B));

  // Match scripts/bake-office.js room lighting exactly for seamless blending
  S.sun = B.norm([-0.46, 0.84, 0.44]);
  S.amb = 0.24;
  S.sky = 0.26;
  S.sunK = 0.68;
  S.aoR = 0.16;
  S.aoK = 1.35;
  S.shK = 8;
  S.wob = 0.004;
  S.lights = [
    { p: [-2.85, 1.85, 0.75], r: 6.5, s: 0.70, sh: true },
    { p: [1.75, 2.0, 4.0], r: 6.2, s: 0.50, sh: false },
    { p: [-1.2, 2.8, -4.6], r: 7.5, s: 0.45, sh: false },
    { p: [-4.8, 2.2, 4.1], r: 5.8, s: 0.48, sh: false }
  ];

  const MAT = {
    darkWood: { r: [1, 2, 3, 4], mod: (x, y, z) => 0.08 * Math.sin(z * 11 + x * 0.4) },
    lightWood: { r: [5, 6, 7, 8], mod: (x, y, z) => 0.06 * (B.n3(x * 3.5, y * 3.5, z * 3.5) - 0.5) },
    wainscot: { r: [50, 51, 2, 3], mod: (x, y, z) => 0.06 * Math.sin((x + z) * 16) },
    wall: { r: [9, 10, 11, 12], mod: (x, y, z) => 0.05 * (B.n3(x * 1.8, y * 1.8, z * 1.8) - 0.5) },
    cream: { r: [13, 14, 15, 16] },
    chalkboard: { r: [17, 17, 18, 19] },
    amber: { r: [21, 22, 23, 24] },
    amberGlow: { r: [22, 23, 24], em: true, v: 0.94 },
    cyan: { r: [25, 26, 27, 28] },
    cyanGlow: { r: [26, 27, 28], em: true, v: 0.96 },
    red: { r: [29, 30, 31, 32] },
    redGlow: { r: [30, 31, 32], em: true, v: 0.9 },
    violet: { r: [33, 34, 35, 36] },
    violetGlow: { r: [34, 35, 36], em: true, v: 0.96 },
    steel: { r: [37, 38, 39, 14] },
    foliage: { r: [40, 41, 42, 43] }
  };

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

  return { B, S, MAT, torusFrame };
}

// =====================================================================
// 1. ADMIN — 💻 辦公桌電腦 (world center: [-1.9, 0, 1.05], facing +Z)
// =====================================================================
function buildAdmin() {
  const { B, S, MAT } = createWorldStudio();
  // Wide oak executive desk + apron + left legs + right 3-drawer pedestal
  S.box([-1.9, 1.04, 1.05], [1.32, 0.055, 0.72], MAT.lightWood, { res: 0.036, rd: 0.015 });
  S.box([-1.9, 0.98, 1.05], [1.24, 0.02, 0.66], MAT.darkWood, { res: 0.04 });
  for (const lz of [0.48, 1.62]) {
    S.box([-3.08, 0.51, lz], [0.068, 0.45, 0.068], MAT.darkWood, { res: 0.038 });
  }
  S.box([-3.08, 0.51, 1.05], [0.03, 0.05, 0.52], MAT.darkWood, { res: 0.04 });
  S.box([-0.92, 0.51, 1.05], [0.32, 0.45, 0.62], MAT.darkWood, { res: 0.038 });
  for (const dy of [0.24, 0.50, 0.76]) {
    S.box([-0.92, dy, 1.68], [0.27, 0.105, 0.022], MAT.lightWood, { res: 0.03 });
    S.box([-0.92, dy, 1.705], [0.11, 0.02, 0.02], MAT.amberGlow, { res: 0.024 });
  }

  // Leather desk mat
  S.box([-2.04, 1.10, 1.18], [0.60, 0.01, 0.34], MAT.steel, { res: 0.032 });

  // Ultrawide monitor + stand + webcam + multi-window UI
  S.box([-2.0, 1.13, 0.66], [0.21, 0.035, 0.13], MAT.steel, { res: 0.028 });
  S.box([-2.0, 1.38, 0.62], [0.06, 0.24, 0.045], MAT.steel, { res: 0.028 });
  S.box([-2.0, 1.68, 0.64], [0.68, 0.36, 0.035], MAT.steel, { res: 0.028, rd: 0.01 });
  S.box([-2.0, 1.68, 0.678], [0.63, 0.31, 0.012], MAT.cyanGlow, { res: 0.024 });
  S.box([-2.0, 2.05, 0.65], [0.08, 0.025, 0.03], MAT.steel, { res: 0.024 });
  S.box([-2.36, 1.68, 0.69], [0.21, 0.21, 0.008], MAT.wall, { res: 0.024 });
  S.box([-2.0, 1.84, 0.69], [0.35, 0.045, 0.008], MAT.amberGlow, { res: 0.024 });
  for (let b = 0; b < 4; b++) {
    const bh = 0.04 + (b % 3) * 0.035;
    S.box([-1.84 + b * 0.085, 1.58 + bh * 0.5, 0.69], [0.024, bh, 0.008], MAT.amberGlow, { res: 0.022 });
  }

  // Mechanical keyboard with keycap rows + mouse
  S.box([-2.05, 1.122, 1.18], [0.37, 0.018, 0.135], MAT.steel, { res: 0.026 });
  for (let r = 0; r < 4; r++) {
    S.box([-2.05, 1.138, 1.125 + r * 0.032], [0.33, 0.009, 0.012], r === 0 ? MAT.amber : MAT.cream, { res: 0.022 });
  }
  S.box([-1.52, 1.12, 1.18], [0.055, 0.02, 0.086], MAT.cream, { res: 0.024, rd: 0.01 });

  // Ceramic coffee mug with handle + pen cup + stacked binders
  S.lathe([-1.32, 1.10, 0.94], 0.15, [0.065, 0.07], MAT.cream, { res: 0.024 });
  S.box([-1.25, 1.18, 0.94], [0.022, 0.04, 0.015], MAT.cream, { res: 0.022 });
  S.lathe([-1.14, 1.10, 0.74], 0.14, [0.05, 0.055], MAT.steel, { res: 0.024 });
  S.box([-1.15, 1.26, 0.74], [0.012, 0.06, 0.012], MAT.amberGlow, { res: 0.022 });
  S.box([-1.12, 1.27, 0.75], [0.012, 0.07, 0.012], MAT.red, { res: 0.022 });
  S.box([-0.92, 1.15, 0.90], [0.22, 0.05, 0.26], MAT.red, { res: 0.028 });
  S.box([-0.90, 1.24, 0.90], [0.20, 0.04, 0.24], MAT.cream, { res: 0.028 });
  S.box([-0.92, 1.32, 0.90], [0.18, 0.035, 0.22], MAT.cyan, { res: 0.028 });

  // Brass banker's desk lamp
  S.lathe([-2.92, 1.10, 0.72], 0.09, [0.14, 0.1], MAT.amber, { res: 0.026 });
  S.tube([[-2.92, 1.19, 0.72], [-2.88, 1.66, 0.76], [-2.70, 1.76, 0.82]], 0.03, 0.024, MAT.amber, { res: 0.025 });
  S.lathe([-2.68, 1.62, 0.84], 0.18, [0.22, 0.1], MAT.amberGlow, { res: 0.026 });

  // 5-star swivel chair in front
  S.lathe([-2.0, 0.06, 1.92], 0.36, [0.28, 0.055], MAT.steel, { res: 0.034 });
  S.box([-2.0, 0.50, 1.92], [0.30, 0.055, 0.28], MAT.steel, { res: 0.032, rd: 0.025 });
  S.box([-2.0, 0.88, 2.16], [0.28, 0.34, 0.05], MAT.steel, { res: 0.032, rd: 0.025 });
  S.box([-2.32, 0.66, 1.92], [0.04, 0.12, 0.18], MAT.steel, { res: 0.03 });
  S.box([-1.68, 0.66, 1.92], [0.04, 0.12, 0.18], MAT.steel, { res: 0.03 });

  S.bake();
  const world = B.finish({ detail: 22, dither: 0.08, radius: 16 });
  return { id: 'admin', world };
}

// =====================================================================
// 2. GAMES — 🕹️ 遊戲展示櫃／桌遊桌 (world: arcade [5.72, 0, 0.32], table [4.35, 0, 1.48])
// =====================================================================
function buildGames() {
  const { B, S, MAT } = createWorldStudio();

  // Retro arcade cabinet facing +Z
  S.box([5.72, 1.24, 0.32], [0.54, 1.20, 0.46], MAT.darkWood, { res: 0.036 });
  S.box([5.72, 2.44, 0.32], [0.56, 0.05, 0.50], MAT.lightWood, { res: 0.034 });
  S.box([5.72, 1.66, 0.78], [0.45, 0.34, 0.04], MAT.steel, { res: 0.028 });
  S.box([5.72, 1.66, 0.805], [0.40, 0.29, 0.015], MAT.cyanGlow, { res: 0.024 });
  for (let gx = -1; gx <= 1; gx++) {
    S.box([5.72 + gx * 0.12, 1.74, 0.82], [0.035, 0.035, 0.01], MAT.redGlow, { res: 0.022 });
  }
  S.box([5.72, 1.54, 0.82], [0.06, 0.03, 0.01], MAT.amberGlow, { res: 0.022 });
  S.box([5.72, 2.22, 0.79], [0.45, 0.12, 0.05], MAT.amberGlow, { res: 0.026 });
  // Control deck + joystick + 6 colorful buttons
  S.box([5.72, 1.16, 0.87], [0.48, 0.06, 0.15], MAT.red, { res: 0.028 });
  S.box([5.46, 1.26, 0.89], [0.022, 0.065, 0.022], MAT.cream, { res: 0.022 });
  S.ball([5.46, 1.34, 0.89], 0.045, MAT.redGlow, { res: 0.022 });
  const btnColors = [MAT.cyanGlow, MAT.amberGlow, MAT.redGlow, MAT.violetGlow, MAT.cyanGlow, MAT.amberGlow];
  for (let i = 0; i < 6; i++) {
    const bx = 5.66 + (i % 3) * 0.1;
    const bz = i < 3 ? 0.85 : 0.94;
    S.ball([bx, 1.23, bz], 0.028, btnColors[i], { res: 0.022 });
  }
  S.box([5.72, 0.56, 0.79], [0.29, 0.25, 0.03], MAT.steel, { res: 0.028 });
  S.box([5.64, 0.60, 0.815], [0.045, 0.07, 0.015], MAT.redGlow, { res: 0.022 });
  S.box([5.80, 0.60, 0.815], [0.045, 0.07, 0.015], MAT.redGlow, { res: 0.022 });

  // Board game table (x = 4.35, z = 1.48)
  S.lathe([4.35, 0.04, 1.48], 0.80, [0.24, 0.10], MAT.steel, { res: 0.034 });
  S.box([4.35, 0.88, 1.48], [0.72, 0.055, 0.78], MAT.lightWood, { res: 0.034, rd: 0.02 });
  S.box([4.20, 0.945, 1.48], [0.40, 0.02, 0.40], MAT.cream, { res: 0.026 });
  S.box([4.20, 0.965, 1.48], [0.28, 0.012, 0.28], MAT.chalkboard, { res: 0.024 });
  S.ball([4.08, 1.03, 1.36], 0.06, MAT.redGlow, { res: 0.024 });
  S.ball([4.32, 1.03, 1.60], 0.06, MAT.cyanGlow, { res: 0.024 });
  S.ball([4.34, 1.02, 1.36], 0.052, MAT.amberGlow, { res: 0.024 });
  S.box([4.05, 1.01, 1.62], [0.045, 0.045, 0.045], MAT.cream, { res: 0.022 });
  S.box([4.78, 1.00, 1.12], [0.18, 0.075, 0.22], MAT.red, { res: 0.028 });
  S.box([4.78, 1.12, 1.12], [0.16, 0.05, 0.19], MAT.amber, { res: 0.028 });
  S.box([4.78, 1.22, 1.12], [0.14, 0.045, 0.16], MAT.violet, { res: 0.028 });
  for (const sx of [3.86, 4.86]) {
    S.lathe([sx, 0.04, 2.34], 0.50, [0.18, 0.08], MAT.darkWood, { res: 0.032 });
    S.box([sx, 0.56, 2.34], [0.20, 0.042, 0.20], MAT.lightWood, { res: 0.03, rd: 0.018 });
  }

  S.bake();
  const world = B.finish({ detail: 22, dither: 0.08, radius: 16 });
  return { id: 'games', world };
}

// =====================================================================
// 3. MATH — 📐 黑板／幾何模型區 (world: [-1.2, 0, -5.45..-6.36], facing +Z)
// =====================================================================
function buildMath() {
  const { B, S, MAT, torusFrame } = createWorldStudio();

  // Framed chalkboard on back wall
  S.box([-1.2, 2.95, -6.36], [2.15, 0.98, 0.06], MAT.lightWood, { res: 0.04 });
  S.box([-1.2, 2.95, -6.31], [2.00, 0.85, 0.03], MAT.chalkboard, { res: 0.036 });
  S.box([-1.2, 1.97, -6.22], [2.06, 0.045, 0.11], MAT.lightWood, { res: 0.03 });
  S.box([-2.2, 2.03, -6.19], [0.11, 0.025, 0.05], MAT.steel, { res: 0.024 });
  S.box([-1.65, 2.02, -6.19], [0.06, 0.015, 0.016], MAT.cream, { res: 0.022 });
  S.box([-1.45, 2.02, -6.19], [0.06, 0.015, 0.016], MAT.cyanGlow, { res: 0.022 });
  S.box([-1.25, 2.02, -6.19], [0.06, 0.015, 0.016], MAT.amberGlow, { res: 0.022 });
  // Chalk equations, unit circle + axes & matrix box
  S.box([-2.38, 3.25, -6.275], [0.56, 0.026, 0.012], MAT.cream, { res: 0.024 });
  S.box([-2.28, 2.98, -6.275], [0.70, 0.024, 0.012], MAT.cyanGlow, { res: 0.024 });
  S.box([-2.35, 2.70, -6.275], [0.48, 0.024, 0.012], MAT.cream, { res: 0.024 });
  S.torus([-0.95, 3.00, -6.26], 0.35, 0.026, MAT.amberGlow, { res: 0.024, ax: torusFrame(0, 0, 1) });
  S.box([-0.95, 3.00, -6.275], [0.46, 0.016, 0.01], MAT.cream, { res: 0.022 });
  S.box([-0.95, 3.00, -6.275], [0.016, 0.46, 0.01], MAT.cream, { res: 0.022 });
  S.box([0.12, 3.12, -6.275], [0.38, 0.26, 0.015], MAT.cream, { res: 0.026 });
  S.box([0.12, 3.12, -6.265], [0.30, 0.18, 0.012], MAT.chalkboard, { res: 0.026 });

  // Paneled oak credenza below chalkboard
  S.box([-1.2, 0.58, -5.45], [2.10, 0.52, 0.56], MAT.darkWood, { res: 0.04, rd: 0.015 });
  S.box([-1.2, 1.13, -5.45], [2.18, 0.05, 0.60], MAT.lightWood, { res: 0.036 });
  for (const dx of [-2.7, -1.7, -0.7, 0.3]) {
    S.box([dx, 0.58, -4.88], [0.44, 0.40, 0.028], MAT.lightWood, { res: 0.034 });
    S.box([dx + (dx < -1.2 ? 0.14 : -0.14), 0.64, -4.85], [0.024, 0.09, 0.024], MAT.amberGlow, { res: 0.024 });
  }

  // Stepped pedestals + polyhedra models + books
  S.box([-2.45, 1.24, -5.42], [0.25, 0.06, 0.25], MAT.steel, { res: 0.028 });
  S.regular('d8', [-2.45, 1.60, -5.42], 0.30, MAT.cyanGlow, { res: 0.026 });
  S.box([-1.2, 1.24, -5.38], [0.26, 0.06, 0.26], MAT.steel, { res: 0.028 });
  S.torus([-1.2, 1.66, -5.38], 0.26, 0.075, MAT.amberGlow, { res: 0.026, ax: torusFrame(0.22, 0.35, 0.91) });
  S.box([0.05, 1.24, -5.42], [0.25, 0.06, 0.25], MAT.steel, { res: 0.028 });
  S.regular('d20', [0.05, 1.58, -5.42], 0.28, MAT.violetGlow, { res: 0.026 });
  S.box([0.74, 1.22, -5.42], [0.18, 0.05, 0.24], MAT.red, { res: 0.028 });
  S.box([0.72, 1.32, -5.42], [0.16, 0.045, 0.22], MAT.cream, { res: 0.028 });
  S.box([0.74, 1.40, -5.42], [0.15, 0.04, 0.20], MAT.cyan, { res: 0.028 });

  S.bake();
  const world = B.finish({ detail: 22, dither: 0.08, radius: 16 });
  return { id: 'math', world };
}

// =====================================================================
// 4. CLASS — 🏫 班級公佈欄／書櫃 (world: left wall, facing +X)
// =====================================================================
function buildClass() {
  const { B, S, MAT } = createWorldStudio();

  // Tall 4-tier walnut bookcase facing +X (x = -6.50, z[-4.8..-2.3])
  S.box([-6.50, 1.78, -3.55], [0.46, 1.74, 1.18], MAT.darkWood, { res: 0.04 });
  S.box([-6.42, 3.58, -3.55], [0.54, 0.08, 1.24], MAT.lightWood, { res: 0.036 });
  for (const sy of [0.42, 1.18, 1.94, 2.70, 3.44]) {
    S.box([-6.36, sy, -3.55], [0.46, 0.045, 1.10], MAT.lightWood, { res: 0.034 });
  }
  const bookMats = [MAT.red, MAT.cyan, MAT.amber, MAT.cream, MAT.violet, MAT.foliage];
  let bi = 0;
  for (const sy of [0.76, 1.52, 2.28, 3.04]) {
    for (let bz = -4.50; bz <= -2.60; bz += 0.20) {
      const bh = 0.24 + (bi % 4) * 0.038;
      S.box([-6.22, sy + (bh - 0.26) * 0.5, bz], [0.19, bh, 0.085], bookMats[bi % bookMats.length], { res: 0.028 });
      // Spine gold band on +X facing edge
      S.box([-6.02, sy + 0.05, bz], [0.01, 0.02, 0.075], MAT.amberGlow, { res: 0.024 });
      bi++;
    }
  }
  // Golden trophy cup on top of bookcase
  S.lathe([-6.32, 3.66, -3.55], 0.36, [0.12, 0.15], MAT.amberGlow, { res: 0.025 });

  // Framed cork bulletin board facing +X (x = -7.02, z[-1.9..0.3])
  S.box([-7.02, 2.45, -0.8], [0.06, 1.05, 1.05], MAT.lightWood, { res: 0.036 });
  S.box([-6.96, 2.45, -0.8], [0.035, 0.93, 0.93], MAT.amber, { res: 0.034 });
  S.box([-6.91, 2.86, -1.32], [0.022, 0.24, 0.24], MAT.cream, { res: 0.026 });
  S.box([-6.91, 2.78, -0.78], [0.022, 0.28, 0.30], MAT.cyanGlow, { res: 0.026 });
  S.box([-6.91, 2.82, -0.22], [0.022, 0.22, 0.22], MAT.amberGlow, { res: 0.026 });
  S.box([-6.91, 2.08, -1.25], [0.022, 0.22, 0.28], MAT.red, { res: 0.026 });
  S.box([-6.91, 2.04, -0.74], [0.022, 0.18, 0.18], MAT.cream, { res: 0.026 });
  S.box([-6.90, 2.06, -0.22], [0.028, 0.25, 0.30], MAT.amberGlow, { res: 0.025 });
  for (const [py, pz] of [[3.05, -1.32], [3.00, -0.78], [2.98, -0.22], [2.25, -1.25]]) {
    S.ball([-6.88, py, pz], 0.032, MAT.redGlow, { res: 0.022 });
  }

  S.bake();
  const world = B.finish({ detail: 22, dither: 0.08, radius: 16 });
  return { id: 'class', world };
}

// =====================================================================
// 5. AI — 🤖 備課工作站／麥克風 (world: [1.8, 0, 4.2], facing +Z)
// =====================================================================
function buildAi() {
  const { B, S, MAT, torusFrame } = createWorldStudio();

  S.box([1.8, 0.96, 4.2], [1.15, 0.055, 0.72], MAT.lightWood, { res: 0.035, rd: 0.015 });
  for (const lx of [0.80, 2.80]) {
    for (const lz of [3.62, 4.78]) {
      S.box([lx, 0.48, lz], [0.062, 0.44, 0.062], MAT.steel, { res: 0.036 });
    }
  }
  S.box([1.8, 1.09, 3.84], [0.95, 0.045, 0.24], MAT.darkWood, { res: 0.032 });
  S.box([1.8, 1.02, 3.55], [0.92, 0.024, 0.024], MAT.violetGlow, { res: 0.025 });

  // Dual monitor speakers
  for (const sx of [0.96, 2.64]) {
    S.box([sx, 1.32, 3.86], [0.145, 0.21, 0.145], MAT.steel, { res: 0.028 });
    S.torus([sx, 1.27, 4.015], 0.078, 0.02, MAT.cyanGlow, { res: 0.022, ax: torusFrame(0, 0, 1) });
    S.ball([sx, 1.43, 4.015], 0.032, MAT.amberGlow, { res: 0.022 });
  }

  // Wide waveform display + EQ bars
  S.box([1.8, 1.54, 3.82], [0.49, 0.31, 0.035], MAT.steel, { res: 0.028 });
  S.box([1.8, 1.54, 3.858], [0.43, 0.25, 0.014], MAT.violetGlow, { res: 0.024 });
  for (let i = -3; i <= 3; i++) {
    const h = 0.035 + ((Math.abs(i) * 2 + 1) % 4) * 0.025;
    S.box([1.8 + i * 0.055, 1.54, 3.874], [0.018, h, 0.01], MAT.cyanGlow, { res: 0.022 });
  }

  // Angled AI tablet + stylus
  S.box([2.38, 1.16, 4.36], [0.24, 0.16, 0.028], MAT.steel, { res: 0.026 });
  S.box([2.38, 1.17, 4.386], [0.20, 0.125, 0.012], MAT.cyanGlow, { res: 0.022 });
  S.box([2.68, 1.03, 4.40], [0.015, 0.015, 0.12], MAT.cream, { res: 0.022 });

  // Boom arm + condenser mic + shock mount + pop filter
  S.box([1.05, 1.04, 3.74], [0.08, 0.04, 0.08], MAT.steel, { res: 0.028 });
  S.tube([[1.05, 1.07, 3.74], [1.16, 1.72, 3.88], [1.46, 1.66, 4.22]], 0.028, 0.024, MAT.steel, { res: 0.025 });
  S.lathe([1.46, 1.44, 4.24], 0.24, [0.075, 0.09], MAT.violet, { res: 0.024 });
  S.ball([1.46, 1.69, 4.24], 0.082, MAT.violetGlow, { res: 0.022 });
  S.torus([1.46, 1.68, 4.36], 0.085, 0.015, MAT.steel, { res: 0.022, ax: torusFrame(0, 0, 1) });

  // Multi-fader audio mixer
  S.box([1.82, 1.045, 4.44], [0.26, 0.032, 0.19], MAT.steel, { res: 0.026 });
  S.box([1.70, 1.078, 4.44], [0.024, 0.015, 0.11], MAT.cyanGlow, { res: 0.022 });
  S.box([1.78, 1.078, 4.44], [0.024, 0.015, 0.11], MAT.amberGlow, { res: 0.022 });
  S.box([1.86, 1.078, 4.44], [0.024, 0.015, 0.11], MAT.violetGlow, { res: 0.022 });
  S.ball([1.96, 1.08, 4.38], 0.022, MAT.amberGlow, { res: 0.02 });
  S.ball([1.96, 1.08, 4.48], 0.022, MAT.cyanGlow, { res: 0.02 });

  S.bake();
  const world = B.finish({ detail: 22, dither: 0.08, radius: 16 });
  return { id: 'ai', world };
}

// =====================================================================
// 6. AUTOMATION — ⚙️ 工具架／伺服器主機 (world: x[2.78..6.2], z[-6.4..-4.6], facing +Z)
// =====================================================================
function buildAutomation() {
  const { B, S, MAT, torusFrame } = createWorldStudio();

  // 42U Server rack at [3.45, 1.56, -5.35]
  S.box([3.45, 1.58, -5.35], [0.65, 1.54, 0.62], MAT.steel, { res: 0.038, rd: 0.015 });
  S.box([3.45, 3.16, -5.35], [0.58, 0.045, 0.54], MAT.darkWood, { res: 0.032 });
  S.box([2.86, 1.58, -4.72], [0.045, 1.44, 0.028], MAT.cream, { res: 0.028 });
  S.box([4.04, 1.58, -4.72], [0.045, 1.44, 0.028], MAT.cream, { res: 0.028 });
  for (let row = 0; row < 6; row++) {
    const ly = 0.52 + row * 0.44;
    S.box([3.45, ly, -4.71], [0.50, 0.145, 0.025], MAT.wainscot, { res: 0.028 });
    S.box([3.45, ly - 0.045, -4.69], [0.42, 0.032, 0.015], MAT.steel, { res: 0.024 });
    S.box([3.06, ly + 0.05, -4.68], [0.045, 0.024, 0.015], row % 2 === 0 ? MAT.cyanGlow : MAT.amberGlow, { res: 0.022, k: 4, sp: 6 + row });
    S.box([3.20, ly + 0.05, -4.68], [0.045, 0.024, 0.015], MAT.cyanGlow, { res: 0.022, k: 4, sp: 8 + row });
    S.box([3.34, ly + 0.05, -4.68], [0.045, 0.024, 0.015], row % 3 === 0 ? MAT.redGlow : MAT.amberGlow, { res: 0.022, k: 4, sp: 7 });
  }

  // Wall pegboard at [5.35, 2.65, -6.34]
  S.box([5.35, 2.65, -6.34], [0.82, 0.88, 0.048], MAT.steel, { res: 0.036 });
  S.box([4.88, 2.82, -6.27], [0.055, 0.34, 0.032], MAT.cream, { res: 0.025 });
  S.box([4.88, 3.16, -6.27], [0.10, 0.06, 0.036], MAT.cream, { res: 0.025 });
  S.torus([5.42, 2.86, -6.24], 0.20, 0.048, MAT.amberGlow, { res: 0.025, ax: torusFrame(0, 0, 1) });
  S.box([5.86, 2.78, -6.27], [0.04, 0.30, 0.03], MAT.cyan, { res: 0.025 });
  S.box([5.78, 3.00, -6.27], [0.12, 0.04, 0.03], MAT.cyan, { res: 0.025 });

  // 3-drawer red rolling tool chest + top portable toolbox at [5.35, 0.72, -5.25]
  for (const cx of [4.80, 5.90]) {
    for (const cz of [-5.65, -4.85]) {
      S.ball([cx, 0.08, cz], 0.065, MAT.steel, { res: 0.028 });
    }
  }
  S.box([5.35, 0.72, -5.25], [0.68, 0.58, 0.52], MAT.red, { res: 0.036, rd: 0.015 });
  for (const dy of [0.40, 0.72, 1.04]) {
    S.box([5.35, dy, -4.72], [0.58, 0.12, 0.022], MAT.wainscot, { res: 0.028 });
    S.box([5.35, dy + 0.02, -4.69], [0.36, 0.022, 0.02], MAT.cream, { res: 0.024 });
  }
  S.box([5.35, 1.44, -5.25], [0.42, 0.14, 0.26], MAT.red, { res: 0.028, rd: 0.015 });
  S.box([5.35, 1.62, -5.25], [0.18, 0.025, 0.03], MAT.steel, { res: 0.024 });

  S.bake();
  const world = B.finish({ detail: 22, dither: 0.08, radius: 16 });
  return { id: 'automation', world };
}

// =====================================================================
// 7. HARDWARE — 🛠️ 3D 列印機／創客角 (world: [-4.8, 0, 4.4], facing +Z)
// =====================================================================
function buildHardware() {
  const { B, S, MAT, torusFrame } = createWorldStudio();

  // Maker workbench + lower shelf + storage bins
  S.box([-4.8, 0.96, 4.4], [1.08, 0.06, 0.76], MAT.lightWood, { res: 0.035, rd: 0.015 });
  for (const lx of [-5.74, -3.86]) {
    for (const lz of [3.76, 5.04]) {
      S.box([lx, 0.47, lz], [0.072, 0.43, 0.072], MAT.steel, { res: 0.036 });
    }
  }
  S.box([-4.8, 0.26, 4.4], [0.98, 0.038, 0.66], MAT.darkWood, { res: 0.04 });
  S.box([-5.25, 0.44, 4.4], [0.28, 0.14, 0.34], MAT.cyan, { res: 0.032 });
  S.box([-4.35, 0.44, 4.4], [0.28, 0.14, 0.34], MAT.amber, { res: 0.032 });

  // Green cutting mat
  S.box([-4.08, 1.028, 4.46], [0.32, 0.01, 0.28], MAT.chalkboard, { res: 0.026 });

  // Detailed Gantry 3D Printer at [-4.95, 1.07, 4.35]
  S.box([-4.95, 1.07, 4.35], [0.48, 0.055, 0.46], MAT.steel, { res: 0.028 });
  S.box([-4.95, 1.135, 4.35], [0.36, 0.02, 0.36], MAT.cream, { res: 0.024 });
  S.box([-5.38, 1.68, 4.35], [0.055, 0.56, 0.06], MAT.steel, { res: 0.026 });
  S.box([-4.52, 1.68, 4.35], [0.055, 0.56, 0.06], MAT.steel, { res: 0.026 });
  S.box([-5.30, 1.68, 4.35], [0.016, 0.52, 0.016], MAT.cream, { res: 0.022 });
  S.box([-4.60, 1.68, 4.35], [0.016, 0.52, 0.016], MAT.cream, { res: 0.022 });
  S.box([-4.95, 2.24, 4.35], [0.48, 0.055, 0.065], MAT.steel, { res: 0.026 });
  S.box([-4.95, 1.64, 4.35], [0.40, 0.04, 0.04], MAT.steel, { res: 0.024 });
  S.box([-4.95, 1.54, 4.35], [0.095, 0.11, 0.095], MAT.amberGlow, { res: 0.022 });
  S.box([-4.95, 1.44, 4.35], [0.045, 0.04, 0.045], MAT.redGlow, { res: 0.022 });
  S.regular('d8', [-4.95, 1.28, 4.35], 0.16, MAT.amberGlow, { res: 0.022 });
  S.torus([-4.95, 2.52, 4.35], 0.185, 0.06, MAT.red, { res: 0.024, ax: torusFrame(0, 0, 1) });
  S.tube([[-4.95, 2.34, 4.35], [-4.86, 2.00, 4.35], [-4.95, 1.66, 4.35]], 0.022, 0.022, MAT.redGlow, { res: 0.022 });

  // Cyan Voronoi prototype + calipers
  S.box([-4.08, 1.14, 4.46], [0.18, 0.12, 0.18], MAT.cyanGlow, { res: 0.025 });
  S.box([-4.08, 1.045, 4.68], [0.18, 0.015, 0.03], MAT.cream, { res: 0.022 });

  // Articulated warm workbench lamp
  S.lathe([-5.68, 1.02, 3.92], 0.08, [0.11, 0.08], MAT.steel, { res: 0.026 });
  S.tube([[-5.68, 1.10, 3.92], [-5.66, 1.56, 3.98], [-5.48, 1.62, 4.10]], 0.026, 0.024, MAT.steel, { res: 0.024 });
  S.ball([-5.46, 1.56, 4.12], 0.09, MAT.amberGlow, { res: 0.024 });

  S.bake();
  const world = B.finish({ detail: 22, dither: 0.08, radius: 16 });
  return { id: 'hardware', world };
}

const builders = [buildAdmin, buildGames, buildMath, buildClass, buildAi, buildAutomation, buildHardware];

for (const build of builders) {
  const { id, world } = build();
  const binPath = path.join(hdDir, `${id}.splats.bin`);
  const metaPath = path.join(hdDir, `${id}.meta.json`);
  const splatBytes = Buffer.from(world.data.buffer, world.data.byteOffset, world.count * 16 * 4);
  fs.writeFileSync(binPath, splatBytes);

  const meta = {
    id,
    count: world.count,
    pal: PALETTE,
    seed: SEED,
    detail: world.detail,
    dither: world.dither,
    radius: world.radius,
    moving: Array.from(world.moving || [])
  };
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
  console.log(`[HD:${id}] ${world.count} splats (${(splatBytes.length / 1024 / 1024).toFixed(2)} MB) -> ${binPath}`);
}
