function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function createSampleCanvas(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return { canvas: c, ctx, data: ctx.getImageData(0, 0, img.width, img.height).data };
}

function hash01(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export class SceneFx {
  constructor() {
    this._mathCache = null;
    this._aiCache = null;
    this._hammerSprite = null;

    // 7 gentle green fireflies around the hero oak tree (dx, dy relative to scene center)
    this.oakFireflies = [
      { bx: 112, by: 116, ax: 12, ay: 8, sp: 0.55, ph: 0.2, blink: 0.42 },
      { bx: 168, by: 102, ax: 14, ay: 10, sp: 0.48, ph: 1.7, blink: 0.36 },
      { bx: 196, by: 136, ax: 10, ay: 9, sp: 0.62, ph: 3.1, blink: 0.51 },
      { bx: 136, by: 158, ax: 13, ay: 7, sp: 0.5, ph: 4.4, blink: 0.39 },
      { bx: 94, by: 144, ax: 9, ay: 8, sp: 0.58, ph: 2.3, blink: 0.46 },
      { bx: 184, by: 174, ax: 11, ay: 6, sp: 0.44, ph: 5.2, blink: 0.33 },
      { bx: 146, by: 84, ax: 14, ay: 7, sp: 0.52, ph: 0.9, blink: 0.44 }
    ];

    // Campfire sparks rising from the upper flame tip (dx: 133..143, y0: 180..186)
    this.heroEmbers = [
      { ox: -4, y0: 184, sp: 0.42, ph: 0.05, drift: 2.8, h: 24 },
      { ox: 0, y0: 180, sp: 0.51, ph: 0.22, drift: 3.4, h: 30 },
      { ox: 4, y0: 183, sp: 0.46, ph: 0.41, drift: 2.5, h: 26 },
      { ox: -2, y0: 181, sp: 0.58, ph: 0.59, drift: 3.6, h: 32 },
      { ox: 2, y0: 185, sp: 0.39, ph: 0.74, drift: 2.2, h: 22 },
      { ox: 5, y0: 182, sp: 0.54, ph: 0.88, drift: 3.1, h: 28 },
      { ox: -5, y0: 185, sp: 0.48, ph: 0.14, drift: 2.9, h: 25 }
    ];

    // Hardware forge embers inside firebox
    this.forgeEmbers = [
      { ox: -6, sp: 14, ph: 0.0 },
      { ox: -1, sp: 18, ph: 0.33 },
      { ox: 4, sp: 15, ph: 0.67 },
      { ox: 8, sp: 12, ph: 0.18 }
    ];
  }

  prewarmStop(stopId, img) {
    if (!img) return;
    if (stopId === 'math') {
      this._ensureMathCache(img);
    } else if (stopId === 'ai') {
      this._ensureAiCache(img);
    }
  }

  _ensureMathCache(img) {
    if (this._mathCache || !img) return this._mathCache;
    const { data } = createSampleCanvas(img);
    const w = img.width;
    const runes = [];
    const brass = [];

    // Left and right monolith cyan runes
    const runeBoxes = [
      { box: [214, 56, 270, 130], side: 0 },
      { box: [398, 40, 424, 112], side: 1 }
    ];
    for (const { box: [x0, y0, x1, y1], side } of runeBoxes) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = (y * w + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (data[i + 3] > 180 && b > 115 && g > 115 && r < 125) {
            runes.push({ dx: x - 240, y, side });
          }
        }
      }
    }

    // Astrolabe brass rings (x=304..372, y=50..129)
    for (let y = 50; y <= 129; y++) {
      for (let x = 304; x <= 372; x++) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (data[i + 3] > 180 && r > 150 && g > 105 && b < 105 && (r - b) > 50) {
          brass.push({
            dx: x - 240,
            y,
            normX: (x - 304) / 68,
            normY: (y - 50) / 79,
            bright: (r + g) / 510
          });
        }
      }
    }

    this._mathCache = { runes, brass };
    return this._mathCache;
  }

  _ensureAiCache(img) {
    if (this._aiCache || !img) return this._aiCache;
    const { data } = createSampleCanvas(img);
    const w = img.width;
    const floorRunes = [];
    const crystals = [];

    // Floor rune inlay under the central crystal core
    for (let y = 185; y <= 212; y++) {
      for (let x = 238; x <= 340; x++) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (data[i + 3] > 180 && b > 135 && b > g + 16) {
          floorRunes.push({ dx: x - 240, y, phase: (x - 288) * 0.09 + (y - 198) * 0.15 });
        }
      }
    }

    // Potion flasks & crystal clusters on left/right benches
    const regions = [
      [145, 145, 214, 198],
      [375, 146, 442, 188],
      [272, 95, 314, 138]
    ];
    for (const [x0, y0, x1, y1] of regions) {
      for (let y = y0; y <= y1; y += 2) {
        for (let x = x0; x <= x1; x += 2) {
          const i = (y * w + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (data[i + 3] > 180 && (b > 170 || (r > 150 && b > 155))) {
            crystals.push({ dx: x - 240, y, isCyan: g > r + 15, phase: x * 0.07 + y * 0.09 });
          }
        }
      }
    }

    this._aiCache = { floorRunes, crystals };
    return this._aiCache;
  }

  _ensureHammerSprite() {
    if (this._hammerSprite) return this._hammerSprite;
    // 25x12 pixel-art blacksmith hammer: handle grip on the right (x=22, y=6), iron head on the left (x=0..7, y=0..11)
    const c = document.createElement('canvas');
    c.width = 25;
    c.height = 12;
    const ctx = c.getContext('2d');

    // Wooden handle (x=6..23, y=5..6)
    ctx.fillStyle = '#3a2212';
    ctx.fillRect(6, 4, 18, 4);
    ctx.fillStyle = '#8b572d';
    ctx.fillRect(6, 5, 17, 2);
    ctx.fillStyle = '#b47743';
    ctx.fillRect(7, 5, 14, 1);
    // Brass pommel cap
    ctx.fillStyle = '#cfa052';
    ctx.fillRect(23, 5, 1, 2);

    // Forged iron hammer head (x=1..7, y=1..10)
    ctx.fillStyle = '#1b1d24';
    ctx.fillRect(1, 0, 7, 12);
    ctx.fillStyle = '#4e5464';
    ctx.fillRect(2, 1, 5, 10);
    ctx.fillStyle = '#7e8699';
    ctx.fillRect(2, 2, 4, 7);
    // Warm furnace highlight on head edge + bright bevel
    ctx.fillStyle = '#c49678';
    ctx.fillRect(5, 2, 2, 4);
    ctx.fillStyle = '#bcc4d4';
    ctx.fillRect(2, 1, 3, 2);
    // Striking face (bottom face hits anvil at angle=0)
    ctx.fillStyle = '#9aa3b8';
    ctx.fillRect(2, 9, 5, 2);

    this._hammerSprite = c;
    return c;
  }

  drawPixelEffects(pCtx, visibleStops, sceneImages, timeSec, extraImages = null) {
    for (const { stop, centerX } of visibleStops) {
      const img = sceneImages.get(stop.id);
      switch (stop.id) {
        case 'hero':
          this._drawHeroEmbersAndFireflies(pCtx, centerX, extraImages, timeSec);
          break;
        case 'games':
          this._drawGamesChessPiece(pCtx, centerX, timeSec);
          break;
        case 'math':
          this._drawMathMonolithGlow(pCtx, centerX, img, timeSec);
          break;
        case 'class':
          this._drawClassBannerSway(pCtx, centerX, extraImages, timeSec);
          break;
        case 'ai':
          this._drawAiPotionsAndRunes(pCtx, centerX, img, timeSec);
          break;
        case 'automation':
          this._drawAutomationCurrent(pCtx, centerX, timeSec);
          break;
        case 'hardware':
          this._drawHardwareFurnaceFire(pCtx, centerX, timeSec);
          this._drawHardwareAnvilHammer(pCtx, centerX, timeSec);
          break;
        default:
          break;
      }
    }
  }

  drawPostEffects(gCtx, visibleStops, scaleX, scaleY, timeSec) {
    for (const { stop, centerX } of visibleStops) {
      if (stop.id === 'hero') {
        // Soft green halos on oak tree fireflies
        gCtx.save();
        gCtx.globalCompositeOperation = 'lighter';
        for (const f of this.oakFireflies) {
          const pulse = Math.max(0, Math.sin(timeSec * f.blink * Math.PI * 2 + f.ph));
          if (pulse < 0.12) continue;
          const x = (centerX + f.bx + Math.sin(timeSec * f.sp + f.ph) * f.ax) * scaleX;
          const y = (f.by + Math.cos(timeSec * f.sp * 0.8 + f.ph) * f.ay) * scaleY;
          const r = (6 + 5 * pulse) * scaleX;
          const grad = gCtx.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, `rgba(176, 255, 108, ${(0.36 * pulse).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(130, 235, 80, 0)');
          gCtx.fillStyle = grad;
          gCtx.beginPath();
          gCtx.arc(x, y, r, 0, Math.PI * 2);
          gCtx.fill();
        }
        gCtx.restore();
      } else if (stop.id === 'math') {
        // Single clean diagonal moonlight beam aligned onto the brass astrolabe rings + monolith breathing halos
        const topX = (centerX + 46) * scaleX;
        const botX = (centerX + 136) * scaleX;
        const botY = 156 * scaleY;
        const topW = 54 * scaleX;
        const botW = 104 * scaleX;
        const moonPulse = 0.88 + 0.12 * Math.sin(timeSec * 0.72);

        gCtx.save();
        gCtx.globalCompositeOperation = 'lighter';

        const grad = gCtx.createLinearGradient(topX, 0, botX, botY);
        grad.addColorStop(0, `rgba(175, 226, 255, ${(0.17 * moonPulse).toFixed(3)})`);
        grad.addColorStop(0.58, `rgba(150, 212, 255, ${(0.13 * moonPulse).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(130, 200, 255, 0)');
        gCtx.fillStyle = grad;
        gCtx.beginPath();
        gCtx.moveTo(topX - topW * 0.5, 0);
        gCtx.lineTo(topX + topW * 0.5, 0);
        gCtx.lineTo(botX + botW * 0.5, botY);
        gCtx.lineTo(botX - botW * 0.5, botY);
        gCtx.closePath();
        gCtx.fill();

        // Brass ring moonlit reflection halo on upper-left rim & core
        const sweep = (timeSec % 4.6) / 4.6;
        const rimBoost = sweep < 0.45 ? Math.sin((sweep / 0.45) * Math.PI) : 0;
        const rimGlows = [
          { dx: 88, dy: 74, r: 34, col: '#e6f6ff', alpha: 0.14 * moonPulse + 0.14 * rimBoost },
          { dx: 98, dy: 88, r: 24, col: '#fff2be', alpha: 0.12 * moonPulse + 0.12 * rimBoost }
        ];
        for (const rg of rimGlows) {
          const rx = (centerX + rg.dx) * scaleX;
          const ry = rg.dy * scaleY;
          const rad = rg.r * scaleX;
          const rGrad = gCtx.createRadialGradient(rx, ry, 0, rx, ry, rad);
          rGrad.addColorStop(0, hexToRgba(rg.col, rg.alpha));
          rGrad.addColorStop(1, hexToRgba(rg.col, 0));
          gCtx.fillStyle = rGrad;
          gCtx.beginPath();
          gCtx.arc(rx, ry, rad, 0, Math.PI * 2);
          gCtx.fill();
        }

        // Monolith rune breathing halos
        const monoliths = [
          { dx: 2, dy: 92, r: 36, side: 0 },
          { dx: 171, dy: 76, r: 34, side: 1 }
        ];
        for (const m of monoliths) {
          const breath = 0.5 - 0.5 * Math.cos(timeSec * 1.35 + m.side * 0.35);
          const mx = (centerX + m.dx) * scaleX;
          const my = m.dy * scaleY;
          const rad = m.r * scaleX;
          const mGrad = gCtx.createRadialGradient(mx, my, 0, mx, my, rad);
          mGrad.addColorStop(0, `rgba(110, 238, 255, ${(0.24 * breath).toFixed(3)})`);
          mGrad.addColorStop(1, 'rgba(90, 220, 255, 0)');
          gCtx.fillStyle = mGrad;
          gCtx.beginPath();
          gCtx.arc(mx, my, rad, 0, Math.PI * 2);
          gCtx.fill();
        }
        gCtx.restore();
      } else if (stop.id === 'ai') {
        // True 3D depth-sorted orbiting light streams around the central magic orb (all behind hero)
        const chroma = 0.5 + 0.5 * Math.sin(timeSec * 0.58 + Math.sin(timeSec * 0.23) * 1.1);
        const rawFlux =
          0.46 +
          0.26 * Math.sin(timeSec * 0.87) +
          0.18 * Math.sin(timeSec * 1.63 + 1.4) +
          0.12 * Math.sin(timeSec * 2.71 + 0.5);
        const aiFlux = Math.max(0, Math.min(1, rawFlux));
        const surge = aiFlux * aiFlux;

        const mixBeam = (c, a) => {
          const r = Math.round(182 + (78 - 182) * c);
          const g = Math.round(104 + (234 - 104) * c);
          const b = 255;
          return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
        };
        const mixCore = (c, a) => {
          const r = Math.round(230 + (184 - 230) * c);
          const g = Math.round(198 + (248 - 198) * c);
          const b = 255;
          return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
        };

        // Exact measured orb geometry (dx=51, dy=106, sphere occlusion r=25.5 virtual px)
        const orbX = (centerX + 51) * scaleX;
        const orbY = 106 * scaleY;
        const orbClipR = 25.5 * scaleX;

        // 4 tilted 3D elliptical orbits (rx strictly > orbClipR so sin(θ)=0 handoff is outside the sphere)
        const orbitSpecs = [
          { rx: 36, ry: 12, tilt: -0.46, speed: 0.72, span: 2.35, ph: 0.3, w: 3.1, colOff: 0.0 },
          { rx: 44, ry: 16, tilt: 0.34, speed: -0.58, span: 2.10, ph: 2.1, w: 2.7, colOff: 0.5 },
          { rx: 54, ry: 19, tilt: -0.22, speed: 0.46, span: 2.55, ph: 4.0, w: 2.4, colOff: 0.25 },
          { rx: 64, ry: 23, tilt: 0.58, speed: -0.66, span: 1.85, ph: 5.2, w: 2.2, colOff: 0.75 }
        ];

        const drawOrbitRibbonPass = (isFront) => {
          const segs = 24;
          const depthAlpha = isFront ? 1.0 : 0.52;
          const depthWidth = isFront ? 1.0 : 0.72;
          for (let oi = 0; oi < orbitSpecs.length; oi++) {
            const os = orbitSpecs[oi];
            const headTheta = os.ph + timeSec * os.speed;
            const dir = os.speed >= 0 ? -1 : 1; // trail behind moving head
            const rx = os.rx * scaleX;
            const ry = os.ry * scaleY;
            const wCol = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (chroma * 0.7 + os.colOff));
            const flux = 0.62 + 0.38 * Math.sin(timeSec * (1.05 + oi * 0.27) + oi * 1.9);
            const tilt = os.tilt + Math.sin(timeSec * 0.24 + oi * 1.4) * 0.05;

            gCtx.save();
            gCtx.translate(orbX, orbY);
            gCtx.rotate(tilt);
            gCtx.lineCap = 'round';
            gCtx.lineJoin = 'round';

            for (let i = 0; i < segs; i++) {
              const u0 = i / segs;
              const u1 = (i + 1) / segs;
              const um = (u0 + u1) * 0.5;
              const t0 = headTheta + dir * u0 * os.span;
              const t1 = headTheta + dir * u1 * os.span;
              const tm = (t0 + t1) * 0.5;

              const z = Math.sin(tm);
              if (isFront ? z < 0 : z >= 0) continue;

              // Smooth tapered envelope with brighter comet-like leading head (u -> 0)
              const taper = Math.sin(um * Math.PI);
              const headBoost = 0.55 + 0.95 * Math.pow(1 - um, 1.8);
              const env = taper * headBoost;
              if (env <= 0.04) continue;

              const x0 = Math.cos(t0) * rx;
              const y0 = Math.sin(t0) * ry;
              const x1 = Math.cos(t1) * rx;
              const y1 = Math.sin(t1) * ry;

              const baseW = os.w * depthWidth * (0.45 + 0.75 * taper) * scaleX;
              const aOuter = Math.min(0.28, (0.09 + 0.09 * surge) * env * flux * depthAlpha);
              const aCore = Math.min(0.42, (0.14 + 0.14 * surge) * env * flux * depthAlpha);

              // Outer soft glow pass
              gCtx.strokeStyle = mixBeam(wCol, aOuter);
              gCtx.lineWidth = baseW * 2.15;
              gCtx.beginPath();
              gCtx.moveTo(x0, y0);
              gCtx.lineTo(x1, y1);
              gCtx.stroke();

              // Crisp luminous inner core pass
              gCtx.strokeStyle = mixCore(wCol, aCore);
              gCtx.lineWidth = Math.max(0.8, baseW * 0.72);
              gCtx.beginPath();
              gCtx.moveTo(x0, y0);
              gCtx.lineTo(x1, y1);
              gCtx.stroke();
            }

            // Bright soft comet head spark when the head is on this depth pass
            if (isFront ? Math.sin(headTheta) >= 0 : Math.sin(headTheta) < 0) {
              const hx = Math.cos(headTheta) * rx;
              const hy = Math.sin(headTheta) * ry;
              const hr = (isFront ? 7.5 : 5.0) * scaleX;
              const hGrad = gCtx.createRadialGradient(hx, hy, 0, hx, hy, hr);
              hGrad.addColorStop(0, mixCore(wCol, (isFront ? 0.44 : 0.22) * flux));
              hGrad.addColorStop(0.5, mixBeam(wCol, (isFront ? 0.20 : 0.10) * flux));
              hGrad.addColorStop(1, mixBeam(wCol, 0));
              gCtx.fillStyle = hGrad;
              gCtx.beginPath();
              gCtx.arc(hx, hy, hr, 0, Math.PI * 2);
              gCtx.fill();
            }
            gCtx.restore();
          }
        };

        // 16 3D-orbiting drifting motes on tilted elliptical tracks (rx=32..68, ry=10..26)
        const drawOrbitMotesPass = (isFront) => {
          for (let m = 0; m < 16; m++) {
            const frac = m / 15;
            const rx = (32 + ((m * 19) % 37)) * scaleX;
            const ry = (10 + ((m * 11) % 17)) * scaleY;
            const tilt = ((m % 5) - 2) * 0.26 + Math.sin(timeSec * 0.18 + m) * 0.04;
            const speed = (0.34 + (m % 4) * 0.13) * (m % 2 === 0 ? 1 : -1);
            const theta = m * 2.39996 + timeSec * speed;
            const z = Math.sin(theta);
            if (isFront ? z < 0 : z >= 0) continue;

            const lx = Math.cos(theta) * rx;
            const ly = Math.sin(theta) * ry;
            const ct = Math.cos(tilt);
            const st = Math.sin(tilt);
            const mx = orbX + lx * ct - ly * st;
            const my = orbY + lx * st + ly * ct;

            const depthScale = isFront ? 1.12 : 0.78;
            const depthAlpha = isFront ? 1.0 : 0.55;
            const twinkle = 0.55 + 0.45 * Math.sin(timeSec * (2.1 + (m % 3) * 0.6) + m * 1.7);
            const mRad = (1.15 + (m % 3) * 0.45) * depthScale * scaleX;
            const mCol = (m % 2 === 0) ? chroma : 1 - chroma;
            const alpha = (0.28 + 0.28 * surge) * twinkle * depthAlpha * (0.8 + 0.2 * (1 - frac));

            if (isFront) {
              const haloR = mRad * 3.4;
              const mg = gCtx.createRadialGradient(mx, my, 0, mx, my, haloR);
              mg.addColorStop(0, mixCore(mCol, alpha));
              mg.addColorStop(0.5, mixBeam(mCol, alpha * 0.45));
              mg.addColorStop(1, mixBeam(mCol, 0));
              gCtx.fillStyle = mg;
              gCtx.beginPath();
              gCtx.arc(mx, my, haloR, 0, Math.PI * 2);
              gCtx.fill();
            } else {
              gCtx.fillStyle = mixCore(mCol, alpha);
              gCtx.beginPath();
              gCtx.arc(mx, my, mRad, 0, Math.PI * 2);
              gCtx.fill();
            }
          }
        };

        gCtx.save();
        gCtx.globalCompositeOperation = 'lighter';

        // === PASS 1: BEHIND THE ORB (inverse-circle clip cleanly hides pixels behind sphere) ===
        gCtx.save();
        gCtx.beginPath();
        gCtx.rect(orbX - 420 * scaleX, orbY - 280 * scaleY, 840 * scaleX, 560 * scaleY);
        gCtx.arc(orbX, orbY, orbClipR, 0, Math.PI * 2, true);
        gCtx.clip('evenodd');

        // 8 organic uneven radiating light rays originating from the orb center
        const raySpecs = [
          { base: 0.15, drift: 0.12, f1: 0.91, f2: 1.73, ph: 0.2, w: 0.24, cOff: 0.0 },
          { base: 0.92, drift: -0.10, f1: 1.13, f2: 2.09, ph: 1.4, w: 0.28, cOff: 0.45 },
          { base: 1.72, drift: 0.14, f1: 0.83, f2: 1.91, ph: 2.6, w: 0.22, cOff: 0.85 },
          { base: 2.55, drift: -0.13, f1: 1.27, f2: 2.31, ph: 3.8, w: 0.25, cOff: 0.25 },
          { base: 3.35, drift: 0.11, f1: 1.07, f2: 2.17, ph: 4.7, w: 0.22, cOff: 0.7 },
          { base: 4.18, drift: -0.15, f1: 0.97, f2: 1.87, ph: 5.5, w: 0.26, cOff: 0.15 },
          { base: 4.96, drift: 0.10, f1: 1.21, f2: 2.41, ph: 0.9, w: 0.24, cOff: 0.6 },
          { base: 5.70, drift: -0.11, f1: 0.89, f2: 1.67, ph: 2.1, w: 0.27, cOff: 0.95 }
        ];
        const innerR = 10 * scaleX;
        for (const rs of raySpecs) {
          const ang = rs.base + timeSec * rs.drift + Math.sin(timeSec * 0.43 + rs.ph) * 0.16;
          const rayFlux = Math.pow(
            Math.max(0, 0.45 + 0.35 * Math.sin(timeSec * rs.f1 + rs.ph) + 0.26 * Math.sin(timeSec * rs.f2 + rs.ph * 1.9)),
            1.8
          );
          if (rayFlux < 0.04) continue;

          // Attenuate rays pointing toward the upper-left UI panel so text cards stay crisp
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const uiAtten = (cosA < -0.35 && sinA < 0.2) ? 0.42 : 1.0;

          const len = (78 + 78 * rayFlux) * (uiAtten < 1 ? 0.78 : 1.0) * scaleX;
          const rayChroma = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (chroma * 0.7 + rs.cOff));
          const peakAlpha = (0.04 + 0.15 * rayFlux) * (0.72 + 0.45 * surge) * uiAtten;

          const passes = [
            { halfSpan: rs.w * 0.82, aMul: 0.38, core: false },
            { halfSpan: rs.w * 0.34, aMul: 0.95, core: true }
          ];
          for (const pass of passes) {
            const grad = gCtx.createRadialGradient(orbX, orbY, innerR * 0.6, orbX, orbY, len);
            const colFn = pass.core ? mixCore : mixBeam;
            const a = peakAlpha * pass.aMul;
            grad.addColorStop(0, colFn(rayChroma, a * 0.92));
            grad.addColorStop(0.32, colFn(rayChroma, a * 0.58));
            grad.addColorStop(0.72, colFn(rayChroma, a * 0.18));
            grad.addColorStop(1, colFn(rayChroma, 0));
            gCtx.fillStyle = grad;
            gCtx.beginPath();
            gCtx.moveTo(orbX + Math.cos(ang - pass.halfSpan) * innerR, orbY + Math.sin(ang - pass.halfSpan) * innerR);
            gCtx.arc(orbX, orbY, len, ang - pass.halfSpan, ang + pass.halfSpan);
            gCtx.closePath();
            gCtx.fill();
          }
        }

        // Two expanding flowing energy ripples radiating outward behind the orb
        for (let k = 0; k < 2; k++) {
          const u = (timeSec * 0.23 + k * 0.5) % 1;
          const fade = Math.sin(u * Math.PI);
          if (fade <= 0.04) continue;
          const rOuter = (20 + u * 135) * scaleX;
          const bandW = (18 + u * 22) * scaleX;
          const rInner = Math.max(2, rOuter - bandW);
          const ripGrad = gCtx.createRadialGradient(orbX, orbY, rInner, orbX, orbY, rOuter);
          const ripAlpha = Math.min(0.14, 0.13 * fade * (0.5 + 0.5 * surge));
          const ripCol = k === 0 ? chroma : 1 - chroma;
          ripGrad.addColorStop(0, mixBeam(ripCol, 0));
          ripGrad.addColorStop(0.55, mixBeam(ripCol, ripAlpha));
          ripGrad.addColorStop(0.8, mixCore(ripCol, ripAlpha * 0.72));
          ripGrad.addColorStop(1, mixBeam(ripCol, 0));
          gCtx.fillStyle = ripGrad;
          gCtx.beginPath();
          gCtx.arc(orbX, orbY, rOuter, 0, Math.PI * 2);
          gCtx.fill();
        }

        // Back halves of 4 orbiting ribbons and 16 orbiting motes
        drawOrbitRibbonPass(false);
        drawOrbitMotesPass(false);
        gCtx.restore();

        // === PASS 2: ORB CORE & CORONA + FLOOR/BENCH GLOWS (unclipped) ===
        const coronaR = (90 + 48 * surge) * scaleX;
        const coronaGrad = gCtx.createRadialGradient(orbX, orbY, 0, orbX, orbY, coronaR);
        coronaGrad.addColorStop(0, mixCore(chroma, 0.11 + 0.13 * surge));
        coronaGrad.addColorStop(0.42, mixBeam(chroma, 0.08 + 0.10 * surge));
        coronaGrad.addColorStop(1, mixBeam(chroma, 0));
        gCtx.fillStyle = coronaGrad;
        gCtx.beginPath();
        gCtx.arc(orbX, orbY, coronaR, 0, Math.PI * 2);
        gCtx.fill();

        const coreR = (36 + 14 * surge) * scaleX;
        const coreGrad = gCtx.createRadialGradient(orbX, orbY, 0, orbX, orbY, coreR);
        coreGrad.addColorStop(0, mixCore(chroma, 0.16 + 0.18 * surge));
        coreGrad.addColorStop(0.5, mixBeam(1 - chroma, 0.10 + 0.10 * surge));
        coreGrad.addColorStop(1, mixBeam(chroma, 0));
        gCtx.fillStyle = coreGrad;
        gCtx.beginPath();
        gCtx.arc(orbX, orbY, coreR, 0, Math.PI * 2);
        gCtx.fill();

        const runeX = (centerX + 48) * scaleX;
        const runeY = 200 * scaleY;
        const runeR = (68 + 26 * surge) * scaleX;
        const runeGrad = gCtx.createRadialGradient(runeX, runeY, 0, runeX, runeY, runeR);
        runeGrad.addColorStop(0, mixCore(chroma, 0.12 + 0.14 * surge));
        runeGrad.addColorStop(0.5, mixBeam(chroma, 0.08 + 0.09 * surge));
        runeGrad.addColorStop(1, mixBeam(chroma, 0));
        gCtx.fillStyle = runeGrad;
        gCtx.beginPath();
        gCtx.arc(runeX, runeY, runeR, 0, Math.PI * 2);
        gCtx.fill();

        const glowBoost = 0.55 + 0.65 * surge;
        const glows = [
          { dx: -66, dy: 174, r: 28, col: '#9e6eff', ph: 0.0 },
          { dx: -28, dy: 162, r: 22, col: '#6ce6ff', ph: 1.4 },
          { dx: 146, dy: 166, r: 26, col: '#b478ff', ph: 2.3 },
          { dx: 176, dy: 172, r: 24, col: '#66e4ff', ph: 0.7 },
          { dx: 48, dy: 198, r: 42, col: '#9e7eff', ph: 1.9 },
          { dx: -20, dy: 131, r: 25, col: '#b982ff', ph: 0.4 },
          { dx: 115, dy: 131, r: 25, col: '#7ee8ff', ph: 2.1 }
        ];
        for (const gl of glows) {
          const p = (0.65 + 0.35 * Math.sin(timeSec * 1.6 + gl.ph)) * glowBoost;
          const x = (centerX + gl.dx) * scaleX;
          const y = gl.dy * scaleY;
          const rad = gl.r * scaleX;
          const grad = gCtx.createRadialGradient(x, y, 0, x, y, rad);
          grad.addColorStop(0, hexToRgba(gl.col, Math.min(0.45, 0.2 * p)));
          grad.addColorStop(1, hexToRgba(gl.col, 0));
          gCtx.fillStyle = grad;
          gCtx.beginPath();
          gCtx.arc(x, y, rad, 0, Math.PI * 2);
          gCtx.fill();
        }

        // === PASS 3: IN FRONT OF THE ORB (unclipped, brighter & thicker for clear 3D depth) ===
        drawOrbitRibbonPass(true);
        drawOrbitMotesPass(true);
        gCtx.restore();
      } else if (stop.id === 'automation') {
        // Synchronized electric discharge glow in the two vertical crystal chambers
        gCtx.save();
        gCtx.globalCompositeOperation = 'lighter';
        const chambers = [
          { dx: 110, dy: 146, r: 26, period: 1.15, ph: 0.1 },
          { dx: 173, dy: 88, r: 30, period: 1.35, ph: 0.65 }
        ];
        for (const ch of chambers) {
          const cyc = ((timeSec / ch.period) + ch.ph) % 1;
          const flash = cyc < 0.22 ? Math.sin((cyc / 0.22) * Math.PI) : 0;
          if (flash <= 0.04) continue;
          const x = (centerX + ch.dx) * scaleX;
          const y = ch.dy * scaleY;
          const rad = ch.r * scaleX;
          const grad = gCtx.createRadialGradient(x, y, 0, x, y, rad);
          grad.addColorStop(0, `rgba(165, 252, 255, ${(0.34 * flash).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(80, 225, 255, 0)');
          gCtx.fillStyle = grad;
          gCtx.beginPath();
          gCtx.arc(x, y, rad, 0, Math.PI * 2);
          gCtx.fill();
        }
        gCtx.restore();
      } else if (stop.id === 'hardware') {
        // Decaying warm impact flash at anvil strike point
        const T = 1.85;
        const u = (timeSec % T) / T;
        if (u >= 0.62 && u < 0.76) {
          const f = 1 - (u - 0.62) / 0.14;
          const x = (centerX + 34) * scaleX;
          const y = 166 * scaleY;
          const rad = (14 + 14 * (1 - f)) * scaleX;
          gCtx.save();
          gCtx.globalCompositeOperation = 'lighter';
          const grad = gCtx.createRadialGradient(x, y, 0, x, y, rad);
          grad.addColorStop(0, `rgba(255, 244, 190, ${(0.52 * f).toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(255, 165, 65, ${(0.26 * f).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 100, 30, 0)');
          gCtx.fillStyle = grad;
          gCtx.beginPath();
          gCtx.arc(x, y, rad, 0, Math.PI * 2);
          gCtx.fill();
          gCtx.restore();
        }
      }
    }
  }

  _drawHeroEmbersAndFireflies(pCtx, centerX, extraImages, timeSec) {
    // 1. Hand-painted 6-frame looping painterly campfire flame on the firewood bed (cx: +138, baseY: 197)
    const cx = centerX + 138;
    const baseY = 197;

    // Warm pulsing coals along the charred log bed
    for (let dx = -7; dx <= 7; dx += 2) {
      const glow = 0.5 + 0.5 * Math.sin(timeSec * 3.1 + dx * 0.85);
      if (glow < 0.32) continue;
      pCtx.fillStyle = glow > 0.72 ? 'rgba(232, 168, 76, 0.88)' : 'rgba(176, 78, 34, 0.78)';
      pCtx.fillRect(cx + dx, baseY - 1 + (dx % 3 === 0 ? 0 : 1), 1, 1);
    }

    const fireSheet = extraImages ? extraImages.get('hero-fire-sheet') : null;
    if (fireSheet) {
      const frameCount = 6;
      const cellW = Math.floor(fireSheet.width / frameCount);
      const cellH = fireSheet.height;
      const frameIdx = Math.floor(timeSec * 6.5) % frameCount;
      // Soft ambient hearth glow blended into log bed right behind the flame
      pCtx.save();
      pCtx.globalAlpha = 0.92;
      pCtx.drawImage(
        fireSheet,
        frameIdx * cellW,
        0,
        cellW,
        cellH,
        Math.round(cx - cellW * 0.5),
        baseY - (cellH - 3),
        cellW,
        cellH
      );
      pCtx.restore();
    }

    // 2. Muted amber sparks rising gently from the upper campfire flame
    for (let i = 0; i < this.heroEmbers.length; i++) {
      const em = this.heroEmbers[i];
      const life = (timeSec * em.sp + em.ph) % 1;
      const ex = Math.round(
        centerX + 138 + em.ox + Math.sin(timeSec * 2.2 + em.ph * 8 + life * 4) * em.drift
      );
      const ey = Math.round(em.y0 - life * em.h);
      const alpha = Math.sin(Math.min(1, life * 3) * Math.PI * 0.5) * (1 - life) * 0.85;
      if (alpha < 0.08) continue;
      if (life < 0.34) {
        pCtx.fillStyle = `rgba(255, 232, 163, ${alpha.toFixed(2)})`;
      } else if (life < 0.68) {
        pCtx.fillStyle = `rgba(232, 155, 60, ${alpha.toFixed(2)})`;
      } else {
        pCtx.fillStyle = `rgba(184, 82, 36, ${alpha.toFixed(2)})`;
      }
      pCtx.fillRect(ex, ey, 1, 1);
    }

    // 3. 7 green fireflies near the ancient oak tree
    for (const f of this.oakFireflies) {
      const pulse = Math.max(0, Math.sin(timeSec * f.blink * Math.PI * 2 + f.ph));
      if (pulse < 0.14) continue;
      const fx = Math.round(centerX + f.bx + Math.sin(timeSec * f.sp + f.ph) * f.ax);
      const fy = Math.round(f.by + Math.cos(timeSec * f.sp * 0.8 + f.ph) * f.ay);
      pCtx.fillStyle = pulse > 0.72
        ? `rgba(218, 255, 145, ${Math.min(1, pulse).toFixed(2)})`
        : `rgba(136, 238, 86, ${(pulse * 0.9).toFixed(2)})`;
      pCtx.fillRect(fx, fy, 1, 1);
    }
  }

  _drawGamesChessPiece(pCtx, centerX, timeSec) {
    // Chessboard surface along dx = +72..+88, baseY = 183
    const cycle = (timeSec % 6.0) / 6.0; // 2 alternating moves every 6s
    const half = cycle < 0.5 ? cycle * 2 : (cycle - 0.5) * 2;
    const forward = cycle < 0.5;
    const xStart = centerX + (forward ? 72 : 87);
    const xEnd = centerX + (forward ? 87 : 72);

    let px = xStart;
    let py = 182;
    let glint = 0;

    if (half > 0.15 && half < 0.75) {
      const u = (half - 0.15) / 0.6;
      const ease = u * u * (3 - 2 * u);
      px = xStart + (xEnd - xStart) * ease;
      py = 182 - Math.sin(u * Math.PI) * 3.5;
      glint = Math.sin(u * Math.PI);
    } else if (half >= 0.75) {
      px = xEnd;
    }

    const rx = Math.round(px);
    const ry = Math.round(py);

    // Subtle board shadow underneath floating piece
    if (glint > 0.1) {
      pCtx.fillStyle = `rgba(10, 8, 16, ${(0.45 * glint).toFixed(2)})`;
      pCtx.fillRect(rx, 182, 2, 1);
    }
    // Crisp 2x4 ivory-gold chess piece
    pCtx.fillStyle = '#332419';
    pCtx.fillRect(rx, ry - 4, 2, 1);
    pCtx.fillStyle = glint > 0.35 ? '#fff3b8' : '#ead49d';
    pCtx.fillRect(rx, ry - 3, 2, 2);
    pCtx.fillStyle = '#b99352';
    pCtx.fillRect(rx, ry - 1, 2, 1);
  }

  _drawMathMonolithGlow(pCtx, centerX, img, timeSec) {
    const cache = this._ensureMathCache(img);
    if (!cache) return;

    // 1. Unified calm breathing luminescence on left & right monolith rune carvings
    for (const pt of cache.runes) {
      const breath = 0.5 - 0.5 * Math.cos(timeSec * 1.35 + pt.side * 0.35);
      const a = 0.08 + 0.62 * breath;
      pCtx.fillStyle = breath > 0.68
        ? `rgba(228, 254, 255, ${a.toFixed(2)})`
        : `rgba(126, 242, 255, ${a.toFixed(2)})`;
      pCtx.fillRect(centerX + pt.dx, pt.y, 1, 1);
    }

    // 2. Moonlight specular reflection sweep across the astrolabe brass rings
    const sweepCycle = (timeSec % 4.6) / 4.6;
    if (sweepCycle < 0.45) {
      const s = sweepCycle / 0.45;
      const diagTarget = -0.15 + s * 1.35;
      const env = Math.sin(s * Math.PI);
      for (const b of cache.brass) {
        const diag = b.normX * 0.7 + b.normY * 0.5;
        const dist = Math.abs(diag - diagTarget);
        if (dist > 0.14) continue;
        const intensity = (1 - dist / 0.14) * env * (0.45 + 0.55 * b.bright);
        if (intensity < 0.12) continue;
        pCtx.fillStyle = intensity > 0.52
          ? `rgba(223, 244, 255, ${Math.min(0.85, intensity).toFixed(2)})`
          : `rgba(255, 246, 209, ${Math.min(0.75, intensity).toFixed(2)})`;
        pCtx.fillRect(centerX + b.dx, b.y, 1, 1);
      }
    }

    // Subtle specular star-glints on the upper-left moonlit brass rim
    const glints = [
      { dx: 77, y: 66, ph: 0.2 },
      { dx: 99, y: 55, ph: 1.8 },
      { dx: 116, y: 76, ph: 3.4 }
    ];
    for (const g of glints) {
      const p = Math.max(0, Math.sin(timeSec * 1.9 + g.ph));
      if (p < 0.65) continue;
      const ga = ((p - 0.65) / 0.35) * 0.85;
      pCtx.fillStyle = `rgba(235, 250, 255, ${ga.toFixed(2)})`;
      pCtx.fillRect(centerX + g.dx, g.y, 1, 1);
    }
  }

  _drawClassBannerSway(pCtx, centerX, extraImages, timeSec) {
    const sheet = extraImages ? extraImages.get('class-banner-sheet') : null;
    if (!sheet) return;
    const frameCount = 6;
    const cellW = Math.floor(sheet.width / frameCount);
    const cellH = sheet.height;
    const baseFrame = Math.floor(timeSec * 5.5) % frameCount;
    const banners = [
      { cx: centerX + 2, y: 106, offset: 0 },
      { cx: centerX + 112, y: 106, offset: 3 }
    ];
    for (const b of banners) {
      const idx = (baseFrame + b.offset) % frameCount;
      pCtx.drawImage(
        sheet,
        idx * cellW,
        0,
        cellW,
        cellH,
        Math.round(b.cx - cellW * 0.5),
        b.y,
        cellW,
        cellH
      );
    }
  }

  _drawAiPotionsAndRunes(pCtx, centerX, img, timeSec) {
    const chroma = 0.5 + 0.5 * Math.sin(timeSec * 0.58 + Math.sin(timeSec * 0.23) * 1.1);
    const rawFlux =
      0.46 +
      0.26 * Math.sin(timeSec * 0.87) +
      0.18 * Math.sin(timeSec * 1.63 + 1.4) +
      0.12 * Math.sin(timeSec * 2.71 + 0.5);
    const aiFlux = Math.max(0, Math.min(1, rawFlux));
    const surge = aiFlux * aiFlux;

    // Living internal swirling nebula currents strictly clipped inside the magic orb (r <= 22)
    const orbCx = centerX + 51;
    const orbCy = 106;
    for (let s = 0; s < 3; s++) {
      const baseRot = timeSec * (0.62 + s * 0.19) * (s % 2 === 0 ? 1 : -1) + s * 2.09;
      for (let i = 0; i < 20; i++) {
        const u = i / 19;
        const r = 3 + u * 18;
        const theta = baseRot + u * 2.35 + Math.sin(timeSec * 1.4 + u * 4.2 + s * 1.8) * 0.42;
        const ox = Math.cos(theta) * r;
        const oy = Math.sin(theta) * r * 0.92;
        if (ox * ox + oy * oy > 22 * 22) continue;
        const px = Math.round(orbCx + ox);
        const py = Math.round(orbCy + oy);
        const beadFade = Math.sin(u * Math.PI);
        const alpha = Math.min(0.88, (0.24 + 0.52 * surge) * beadFade);
        if (alpha < 0.08) continue;
        if (s === 0 || (i % 5 === 0 && surge > 0.4)) {
          pCtx.fillStyle = `rgba(240, 232, 255, ${alpha.toFixed(2)})`;
        } else if (s === 1) {
          pCtx.fillStyle = `rgba(116, 236, 255, ${alpha.toFixed(2)})`;
        } else {
          pCtx.fillStyle = `rgba(188, 128, 255, ${alpha.toFixed(2)})`;
        }
        pCtx.fillRect(px, py, 1, 1);
      }
    }

    const cache = this._ensureAiCache(img);
    if (cache) {
      const runeR = Math.round(166 + (112 - 166) * chroma);
      const runeG = Math.round(126 + (232 - 126) * chroma);
      const runeB = 255;

      // Gentle glowing waves across floor rune inlay synchronized with the magic orb flux
      for (const pt of cache.floorRunes) {
        const wave = 0.5 + 0.5 * Math.sin(timeSec * 1.8 - pt.phase);
        if (wave < 0.36) continue;
        const a = Math.min(0.94, ((wave - 0.36) / 0.64) * 0.64 * (0.52 + 0.68 * surge));
        pCtx.fillStyle = wave > 0.86
          ? `rgba(235, 222, 255, ${a.toFixed(2)})`
          : `rgba(${runeR}, ${runeG}, ${runeB}, ${a.toFixed(2)})`;
        pCtx.fillRect(centerX + pt.dx, pt.y, 1, 1);
      }

      // Subtle potion/crystal glints
      for (const c of cache.crystals) {
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 2.1 + c.phase);
        if (pulse < 0.72) continue;
        const a = ((pulse - 0.72) / 0.28) * 0.48;
        pCtx.fillStyle = c.isCyan
          ? `rgba(165, 248, 255, ${a.toFixed(2)})`
          : `rgba(222, 180, 255, ${a.toFixed(2)})`;
        pCtx.fillRect(centerX + c.dx, c.y, 1, 1);
      }
    }

    // Tiny 1px bubbles rising inside left & right alchemy flasks
    const flasks = [
      { dx: -66, y0: 179, h: 12, ph: 0.1 },
      { dx: 146, y0: 170, h: 11, ph: 0.55 },
      { dx: 176, y0: 177, h: 10, ph: 0.82 }
    ];
    for (const fl of flasks) {
      const u = (timeSec * 0.6 + fl.ph) % 1;
      const bx = Math.round(centerX + fl.dx + Math.sin(u * Math.PI * 2) * 1.2);
      const by = Math.round(fl.y0 - u * fl.h);
      pCtx.fillStyle = `rgba(215, 248, 255, ${(1 - u * 0.7).toFixed(2)})`;
      pCtx.fillRect(bx, by, 1, 1);
    }

    // Dynamic flowing arcane ribbon streams above left & right open spellbooks
    this._drawAiBookMagicStreams(pCtx, centerX, timeSec);
  }

  _drawAiBookMagicStreams(pCtx, centerX, timeSec) {
    const books = [
      { cx: centerX - 20, baseY: 141, ph: 0.0, colA: [196, 138, 255], colB: [122, 240, 255] },
      { cx: centerX + 115, baseY: 141, ph: 1.8, colA: [122, 240, 255], colB: [204, 146, 255] }
    ];

    for (const bk of books) {
      // 2 intertwining rising energy streams (16 beads each)
      for (let strand = 0; strand < 2; strand++) {
        const rgb = strand === 0 ? bk.colA : bk.colB;
        const beadCount = 16;
        for (let i = 0; i < beadCount; i++) {
          const u = ((i / beadCount) + timeSec * 0.36 + bk.ph * 0.13) % 1;
          const x = Math.round(
            bk.cx + Math.sin(u * 4.8 - timeSec * 3.0 + strand * Math.PI + bk.ph) * (2.0 + u * 6.0)
          );
          const y = Math.round(bk.baseY - u * 26);
          const alpha = Math.sin(u * Math.PI) * 0.88;
          if (alpha < 0.08) continue;

          pCtx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(2)})`;
          pCtx.fillRect(x, y, 1, 1);

          // Bright white-tinted bead highlight on leading particles
          if (i % 4 === 0 && alpha > 0.45) {
            pCtx.fillStyle = `rgba(245, 242, 255, ${(alpha * 0.78).toFixed(2)})`;
            pCtx.fillRect(x, y - 1, 1, 1);
          }
        }
      }

      // 8 twinkling 1px arcane motes spiraling up around the streams
      for (let m = 0; m < 8; m++) {
        const u = ((timeSec * 0.42 + m * 0.125 + bk.ph * 0.2) % 1);
        const mx = Math.round(
          bk.cx + Math.sin(timeSec * 2.6 + m * 1.7 + bk.ph) * (4.5 + u * 7.5)
        );
        const my = Math.round(bk.baseY - 2 - u * 27);
        const tw = 0.5 + 0.5 * Math.sin(timeSec * 6.5 + m * 2.1);
        const ma = Math.sin(u * Math.PI) * tw * 0.85;
        if (ma < 0.12) continue;
        const c = m % 2 === 0 ? bk.colA : bk.colB;
        pCtx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${ma.toFixed(2)})`;
        pCtx.fillRect(mx, my, 1, 1);
      }
    }
  }

  _drawAutomationCurrent(pCtx, centerX, timeSec) {
    // 1. Horizontal cyan glass pipe strictly clipped to visible segments (never draws over stone bracket or stone pillar!)
    const horizSegments = [
      [-29, -20],
      [-11, 9],
      [27, 38]
    ];
    const inHorizGlass = dx => horizSegments.some(([a, b]) => dx >= a && dx <= b);

    // Continuous energy pulses passing behind the stone pillar cleanly
    for (let k = 0; k < 3; k++) {
      const u = (timeSec * 0.65 + k * 0.333) % 1;
      const headDx = Math.round(-29 + u * 67);
      const py = 147 + (Math.sin(timeSec * 10 + k * 2.1) > 0 ? 0 : -1);
      for (let len = 0; len < 3; len++) {
        const dx = headDx + len;
        if (!inHorizGlass(dx)) continue;
        pCtx.fillStyle = len === 1 ? '#ffffff' : '#8ef6ff';
        pCtx.fillRect(centerX + dx, py, 1, 1);
      }
    }

    // Jagged electric arcs crackling inside each visible horizontal glass segment
    const hTick = Math.floor(timeSec * 16);
    for (let si = 0; si < horizSegments.length; si++) {
      if (hash01(hTick * 7 + si * 19) < 0.42) continue;
      const [sx0, sx1] = horizSegments[si];
      let ay = 147;
      for (let dx = sx0; dx <= sx1; dx++) {
        const step = Math.round((hash01(hTick * 31 + dx * 13 + si) - 0.5) * 2);
        ay = Math.max(145, Math.min(149, ay + step));
        pCtx.fillStyle = '#5eefff';
        pCtx.fillRect(centerX + dx, ay, 1, 1);
        if (hash01(hTick * 17 + dx) > 0.62) {
          pCtx.fillStyle = '#ffffff';
          pCtx.fillRect(centerX + dx, ay, 1, 1);
        }
      }
    }

    // Helper for vertical jagged electric arcs between crystals
    const drawVerticalArc = (dxMin, dxMax, yStart, yEnd, period, ph, seedBase) => {
      const cyc = ((timeSec / period) + ph) % 1;
      if (cyc > 0.28) return;
      const tick = Math.floor(timeSec * 22);
      let ax = Math.round((dxMin + dxMax) * 0.5);
      for (let y = yStart; y <= yEnd; y++) {
        const jitter = Math.round((hash01(tick * 29 + y * 17 + seedBase) - 0.5) * 3);
        ax = Math.max(dxMin, Math.min(dxMax, ax + jitter));
        pCtx.fillStyle = '#6cf4ff';
        pCtx.fillRect(centerX + ax, y, 1, 1);
        if (hash01(tick * 41 + y + seedBase) > 0.55) {
          pCtx.fillStyle = '#ffffff';
          pCtx.fillRect(centerX + ax, y, 1, 1);
        }
      }
      // 1px spark off the arc
      if (hash01(tick + seedBase) > 0.45) {
        const sx = centerX + dxMin + Math.floor(hash01(tick * 7 + seedBase) * (dxMax - dxMin + 1));
        const sy = yStart + Math.floor(hash01(tick * 11 + seedBase) * (yEnd - yStart + 1));
        pCtx.fillStyle = '#ffffff';
        pCtx.fillRect(sx, sy, 1, 1);
      }
    };

    // 2. Central vertical crystal chamber (dx: +107..+113, y: 132..159)
    const vu1 = (timeSec * 0.9) % 1;
    const vy1 = Math.round(158 - vu1 * 24);
    const vx1 = centerX + 109 + (Math.sin(timeSec * 14) > 0 ? 0 : 1);
    pCtx.fillStyle = '#aefaff';
    pCtx.fillRect(vx1, vy1, 1, 2);
    pCtx.fillStyle = '#ffffff';
    pCtx.fillRect(vx1, vy1, 1, 1);
    drawVerticalArc(107, 113, 132, 159, 1.15, 0.1, 101);

    // 3. Right vertical crystal pipe (dx: +169..+177, y: 63..110)
    for (let k = 0; k < 2; k++) {
      const vu2 = (timeSec * 0.65 + k * 0.5) % 1;
      const vy2 = Math.round(109 - vu2 * 42);
      const vx2 = centerX + 173 + Math.round(Math.sin(timeSec * 10 + k * 2));
      pCtx.fillStyle = '#9ef8ff';
      pCtx.fillRect(vx2, vy2, 1, 3);
      pCtx.fillStyle = '#ffffff';
      pCtx.fillRect(vx2, vy2 + 1, 1, 1);
    }
    drawVerticalArc(169, 177, 63, 110, 1.35, 0.65, 203);
  }

  _drawHardwareFurnaceFire(pCtx, centerX, timeSec) {
    // Organic painterly flame tongues strictly clipped inside the stone furnace arch:
    // center dx=+77, baseY=170, rx=14, ry=19. Uses muted ochre/amber/cream tones matching scene-hardware.png.
    const cx = centerX + 77;
    const baseY = 170;
    const rx = 14;
    const ry = 19;

    // 1. Soft pulsing ember bed along the base of the painted furnace grate
    for (let dx = -11; dx <= 11; dx++) {
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 3.4 + dx * 0.55) * Math.cos(timeSec * 2.1 - dx * 0.3);
      const alpha = 0.28 + 0.42 * wave * (1 - Math.abs(dx) / 13);
      pCtx.fillStyle = wave > 0.66
        ? `rgba(246, 206, 122, ${alpha.toFixed(2)})`
        : `rgba(196, 102, 42, ${alpha.toFixed(2)})`;
      pCtx.fillRect(cx + dx, baseY - 1, 1, 2);
    }

    // 2. Five overlapping organic tapered flame tongues swaying naturally
    const tongues = [
      { ox: -7.5, w: 3.4, h: 7.5, sp: 4.1, ph: 0.4 },
      { ox: -3.2, w: 4.2, h: 10.5, sp: 4.8, ph: 1.7 },
      { ox: 0.4, w: 4.8, h: 12.2, sp: 3.9, ph: 3.1 },
      { ox: 4.2, w: 3.9, h: 9.8, sp: 4.6, ph: 4.5 },
      { ox: 7.8, w: 3.1, h: 6.8, sp: 4.3, ph: 2.2 }
    ];

    pCtx.save();
    pCtx.beginPath();
    pCtx.ellipse(cx, baseY + 1, rx - 1, ry - 1, 0, Math.PI, Math.PI * 2);
    pCtx.closePath();
    pCtx.clip();

    for (const tg of tongues) {
      const swayAmp = 1.4;
      const heightPulse = 0.8 + 0.24 * Math.sin(timeSec * tg.sp + tg.ph) * Math.cos(timeSec * 2.3 + tg.ph * 0.7);
      const maxH = tg.h * heightPulse;

      for (let h = 0; h < maxH; h++) {
        const u = h / Math.max(1, maxH); // 0 = base, 1 = tip
        const sway = Math.sin(timeSec * (tg.sp * 1.15) - u * 3.1 + tg.ph) * swayAmp * u;
        const halfW = tg.w * (1 - u * 0.86) * (0.85 + 0.15 * Math.cos(u * Math.PI * 1.5));
        const y = Math.round(baseY - h);
        const x0 = Math.round(cx + tg.ox + sway - halfW);
        const x1 = Math.round(cx + tg.ox + sway + halfW);

        for (let x = x0; x <= x1; x++) {
          const edge = Math.abs(x - (cx + tg.ox + sway)) / Math.max(0.5, halfW);
          const fade = (1 - u * 0.75) * (1 - edge * 0.45);
          if (fade < 0.16) continue;
          if (u < 0.34 && edge < 0.58) {
            pCtx.fillStyle = `rgba(255, 232, 168, ${(0.55 * fade).toFixed(2)})`;
          } else if (u < 0.68) {
            pCtx.fillStyle = `rgba(226, 146, 56, ${(0.48 * fade).toFixed(2)})`;
          } else {
            pCtx.fillStyle = `rgba(174, 78, 36, ${(0.42 * fade).toFixed(2)})`;
          }
          pCtx.fillRect(x, y, 1, 1);
        }
      }
    }

    // 3. Soft flickering warm embers drifting inside the upper arch
    for (const em of this.forgeEmbers) {
      const life = (timeSec * 0.62 + em.ph) % 1;
      const ex = Math.round(cx + em.ox + Math.sin(timeSec * 3.2 + em.ph * 6) * 1.8);
      const ey = Math.round(baseY - 4 - life * 13);
      const alpha = Math.sin(life * Math.PI) * 0.82;
      if (alpha < 0.1) continue;
      pCtx.fillStyle = life < 0.5
        ? `rgba(252, 214, 126, ${alpha.toFixed(2)})`
        : `rgba(208, 108, 48, ${alpha.toFixed(2)})`;
      pCtx.fillRect(ex, ey, 1, 1);
    }
    pCtx.restore();
  }

  _drawHardwareAnvilHammer(pCtx, centerX, timeSec) {
    const hammer = this._ensureHammerSprite();
    const T = 1.85;
    const cycleIdx = Math.floor(timeSec / T);
    const u = (timeSec % T) / T;

    // Strike kinematics: lift -> pause -> fast strike -> damped bounce -> rest
    let deg = 0;
    if (u < 0.42) {
      const k = u / 0.42;
      const ease = k * k * (3 - 2 * k);
      deg = -58 * ease;
    } else if (u < 0.54) {
      deg = -58;
    } else if (u < 0.62) {
      const k = (u - 0.54) / 0.08;
      deg = -58 * (1 - Math.pow(k, 2.6));
    } else if (u < 0.72) {
      const k = (u - 0.62) / 0.1;
      deg = -12 * Math.sin(k * Math.PI) * (1 - k * 0.4);
    } else {
      deg = 0;
    }

    // Pivot at handle grip (centerX + 51, 160); at angle=0, head bottom hits anvil top at (centerX + 34, 166)
    const pivotX = centerX + 51;
    const pivotY = 160;
    pCtx.save();
    pCtx.imageSmoothingEnabled = false;
    pCtx.translate(pivotX, pivotY);
    pCtx.rotate((-deg * Math.PI) / 180);
    // Sprite is 25x12: grip at (22, 6), iron head bottom-center at (4, 11) -> relative offset (-18, +5) => hits (33, 165..166)
    pCtx.drawImage(hammer, -22, -6);
    pCtx.restore();

    // Ballistic sparks bursting from (centerX + 34, 166) right at impact (u = 0.62)
    const sinceImpactSec = ((u - 0.62 + 1) % 1) * T;
    if (sinceImpactSec < 0.66) {
      const strikeSeed = u >= 0.62 ? cycleIdx : cycleIdx - 1;
      const sparkCount = 15;
      const gravity = 155;
      for (let i = 0; i < sparkCount; i++) {
        const r1 = hash01(strikeSeed * 97 + i * 13);
        const r2 = hash01(strikeSeed * 53 + i * 29);
        const r3 = hash01(strikeSeed * 71 + i * 37);
        const vx = (r1 - 0.48) * 66; // -32..+34 px/s
        const vy = -(16 + r2 * 42); // -16..-58 px/s upward
        const maxLife = 0.32 + r3 * 0.32;
        if (sinceImpactSec > maxLife) continue;

        const life = sinceImpactSec / maxLife;
        let sx = centerX + 34 + vx * sinceImpactSec;
        let sy = 166 + vy * sinceImpactSec + 0.5 * gravity * sinceImpactSec * sinceImpactSec;

        // Bounce lightly off anvil top face (y=167) if near anvil width, else clamp at stone floor (y=198)
        if (sx >= centerX + 18 && sx <= centerX + 46 && sy > 167 && sy < 172) {
          sy = 167 - (sy - 167) * 0.45;
        } else if (sy > 198) {
          sy = 198;
        }

        const alpha = Math.max(0, 1 - life * life);
        if (life < 0.28) {
          pCtx.fillStyle = `rgba(255, 249, 200, ${alpha.toFixed(2)})`;
        } else if (life < 0.65) {
          pCtx.fillStyle = `rgba(255, 176, 56, ${alpha.toFixed(2)})`;
        } else {
          pCtx.fillStyle = `rgba(230, 82, 24, ${alpha.toFixed(2)})`;
        }
        pCtx.fillRect(Math.round(sx), Math.round(sy), 1, 1);
      }
    }
  }
}
