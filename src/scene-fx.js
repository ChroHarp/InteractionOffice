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

export class SceneFx {
  constructor() {
    this._mathCache = null;
    this._aiCache = null;
    this._classCache = null;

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

    // Hardware forge embers inside firebox
    this.forgeEmbers = [
      { ox: -6, sp: 14, ph: 0.0 },
      { ox: -1, sp: 18, ph: 0.33 },
      { ox: 4, sp: 15, ph: 0.67 },
      { ox: 8, sp: 12, ph: 0.18 }
    ];
  }

  _ensureMathCache(img) {
    if (this._mathCache || !img) return this._mathCache;
    const { data } = createSampleCanvas(img);
    const w = img.width;
    const pts = [];
    const boxes = [
      [224, 56, 268, 120],
      [400, 42, 424, 102]
    ];
    for (const [x0, y0, x1, y1] of boxes) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = (y * w + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (data[i + 3] > 180 && b > 140 && g > 120 && r < 140) {
            pts.push({ dx: x - 240, y, phase: (x * 0.08 + y * 0.05) });
          }
        }
      }
    }
    this._mathCache = pts;
    return pts;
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

  _ensureClassCache(img) {
    if (this._classCache || !img) return this._classCache;
    const { canvas } = createSampleCanvas(img);
    // Capture clean lower banner strips (only green/gold banner rows y=156..183)
    const banners = [
      { x: 223, y: 156, w: 30, h: 27, phase: 0.0 },
      { x: 344, y: 156, w: 30, h: 27, phase: 1.9 }
    ];
    const strips = banners.map(b => {
      const strip = document.createElement('canvas');
      strip.width = b.w;
      strip.height = b.h;
      const sctx = strip.getContext('2d');
      sctx.drawImage(canvas, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);

      const bg = document.createElement('canvas');
      bg.width = b.w + 4;
      bg.height = b.h;
      const bctx = bg.getContext('2d');
      // Sample stone wall background just above/beside the banner tip to mask sway edge cleanly
      bctx.fillStyle = '#1b2030';
      bctx.fillRect(0, 0, bg.width, bg.height);
      return { dx: b.x - 240, y: b.y, w: b.w, h: b.h, phase: b.phase, strip };
    });
    this._classCache = strips;
    return strips;
  }

  drawPixelEffects(pCtx, visibleStops, sceneImages, timeSec) {
    for (const { stop, centerX } of visibleStops) {
      const img = sceneImages.get(stop.id);
      switch (stop.id) {
        case 'hero':
          this._drawHeroEmbersAndFireflies(pCtx, centerX, timeSec);
          break;
        case 'games':
          this._drawGamesChessPiece(pCtx, centerX, timeSec);
          break;
        case 'math':
          this._drawMathMonolithGlow(pCtx, centerX, img, timeSec);
          break;
        case 'class':
          this._drawClassBannerSway(pCtx, centerX, img, timeSec);
          break;
        case 'ai':
          this._drawAiPotionsAndRunes(pCtx, centerX, img, timeSec);
          break;
        case 'automation':
          this._drawAutomationCurrent(pCtx, centerX, timeSec);
          break;
        case 'hardware':
          this._drawHardwareFurnaceFire(pCtx, centerX, timeSec);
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
        // Serene diagonal moonlight beam illuminating the observatory astrolabe
        const topX = (centerX - 18) * scaleX;
        const botX = (centerX + 108) * scaleX;
        const botY = 205 * scaleY;
        const beamW = 88 * scaleX;
        const breath = 0.86 + 0.14 * Math.sin(timeSec * 0.65);

        gCtx.save();
        gCtx.globalCompositeOperation = 'lighter';
        const grad = gCtx.createLinearGradient(topX, 0, botX, botY);
        grad.addColorStop(0, `rgba(150, 212, 255, ${(0.14 * breath).toFixed(3)})`);
        grad.addColorStop(0.65, `rgba(130, 200, 255, ${(0.09 * breath).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(130, 200, 255, 0)');
        gCtx.fillStyle = grad;
        gCtx.beginPath();
        gCtx.moveTo(topX - beamW * 0.45, 0);
        gCtx.lineTo(topX + beamW * 0.45, 0);
        gCtx.lineTo(botX + beamW * 0.85, botY);
        gCtx.lineTo(botX - beamW * 0.65, botY);
        gCtx.closePath();
        gCtx.fill();
        gCtx.restore();
      } else if (stop.id === 'ai') {
        // Gentle breathing luminescence over alchemy flasks & floor runes
        gCtx.save();
        gCtx.globalCompositeOperation = 'lighter';
        const glows = [
          { dx: -66, dy: 174, r: 28, col: '#9e6eff', ph: 0.0 },
          { dx: -28, dy: 162, r: 22, col: '#6ce6ff', ph: 1.4 },
          { dx: 146, dy: 166, r: 26, col: '#b478ff', ph: 2.3 },
          { dx: 176, dy: 172, r: 24, col: '#66e4ff', ph: 0.7 },
          { dx: 48, dy: 198, r: 42, col: '#9e7eff', ph: 1.9 }
        ];
        for (const gl of glows) {
          const p = 0.65 + 0.35 * Math.sin(timeSec * 1.6 + gl.ph);
          const x = (centerX + gl.dx) * scaleX;
          const y = gl.dy * scaleY;
          const rad = gl.r * scaleX;
          const grad = gCtx.createRadialGradient(x, y, 0, x, y, rad);
          grad.addColorStop(0, hexToRgba(gl.col, 0.2 * p));
          grad.addColorStop(1, hexToRgba(gl.col, 0));
          gCtx.fillStyle = grad;
          gCtx.beginPath();
          gCtx.arc(x, y, rad, 0, Math.PI * 2);
          gCtx.fill();
        }
        gCtx.restore();
      }
    }
  }

  _drawHeroEmbersAndFireflies(pCtx, centerX, timeSec) {
    // Low breathing hearth embers (餘火) at (dx: 138, dy: 205)
    const cx = centerX + 138;
    const cy = 205;
    const coals = [
      [-4, 1], [-1, 0], [2, 1], [5, 0], [-2, -1], [3, -1]
    ];
    for (let i = 0; i < coals.length; i++) {
      const [ox, oy] = coals[i];
      const glow = 0.5 + 0.5 * Math.sin(timeSec * 3.1 + i * 1.4);
      if (glow > 0.35) {
        pCtx.fillStyle = glow > 0.75 ? '#ffbe55' : '#ff6b26';
        pCtx.fillRect(cx + ox, cy + oy, 1, 1);
      }
    }
    // 3 tiny slow-rising ember sparks fading quickly
    for (let i = 0; i < 3; i++) {
      const life = ((timeSec * 0.45 + i * 0.33) % 1);
      const ex = Math.round(cx - 3 + i * 3 + Math.sin(timeSec * 2 + i * 2) * 1.5);
      const ey = Math.round(cy - 2 - life * 11);
      const alpha = (1 - life) * 0.85;
      pCtx.fillStyle = life < 0.4
        ? `rgba(255, 206, 102, ${alpha.toFixed(2)})`
        : `rgba(255, 118, 46, ${alpha.toFixed(2)})`;
      pCtx.fillRect(ex, ey, 1, 1);
    }

    // 7 green fireflies near the ancient oak tree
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
    const pts = this._ensureMathCache(img);
    if (!pts) return;
    for (const pt of pts) {
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 1.6 - pt.phase);
      if (wave < 0.42) continue;
      const a = ((wave - 0.42) / 0.58) * 0.58;
      pCtx.fillStyle = wave > 0.85
        ? `rgba(218, 252, 255, ${a.toFixed(2)})`
        : `rgba(128, 238, 255, ${a.toFixed(2)})`;
      pCtx.fillRect(centerX + pt.dx, pt.y, 1, 1);
    }
  }

  _drawClassBannerSway(pCtx, centerX, img, timeSec) {
    const strips = this._ensureClassCache(img);
    if (!strips) return;
    pCtx.save();
    for (const b of strips) {
      const bx = centerX + b.dx;
      for (let row = 0; row < b.h; row++) {
        const amp = (row / b.h) * 1.15;
        const shift = Math.round(Math.sin(timeSec * 1.7 + row * 0.22 + b.phase) * amp);
        if (shift !== 0) {
          pCtx.drawImage(b.strip, 0, row, b.w, 1, bx + shift, b.y + row, b.w, 1);
        }
      }
    }
    pCtx.restore();
  }

  _drawAiPotionsAndRunes(pCtx, centerX, img, timeSec) {
    const cache = this._ensureAiCache(img);
    if (!cache) return;

    // Gentle glowing waves across floor rune inlay
    for (const pt of cache.floorRunes) {
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 1.8 - pt.phase);
      if (wave < 0.38) continue;
      const a = ((wave - 0.38) / 0.62) * 0.62;
      pCtx.fillStyle = wave > 0.86
        ? `rgba(235, 222, 255, ${a.toFixed(2)})`
        : `rgba(166, 126, 255, ${a.toFixed(2)})`;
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
  }

  _drawAutomationCurrent(pCtx, centerX, timeSec) {
    // 1. Horizontal cyan conduit pipe (dx: -18..+35, y: 147..149)
    const hx0 = centerX - 18;
    const hLen = 53;
    for (let k = 0; k < 2; k++) {
      const u = (timeSec * 0.75 + k * 0.5) % 1;
      const px = Math.round(hx0 + u * (hLen - 3));
      const py = 148 + (Math.sin(timeSec * 12 + k) > 0 ? 0 : -1);
      pCtx.fillStyle = '#9cf8ff';
      pCtx.fillRect(px, py, 3, 1);
      pCtx.fillStyle = '#ffffff';
      pCtx.fillRect(px + 1, py, 1, 1);
    }

    // 2. Central vertical crystal chamber (dx: +108..+111, y: 135..160)
    const vu1 = (timeSec * 0.9) % 1;
    const vy1 = Math.round(159 - vu1 * 22);
    const vx1 = centerX + 109 + (Math.sin(timeSec * 14) > 0 ? 0 : 1);
    pCtx.fillStyle = '#aefaff';
    pCtx.fillRect(vx1, vy1, 1, 2);
    pCtx.fillStyle = '#ffffff';
    pCtx.fillRect(vx1, vy1, 1, 1);

    // 3. Right vertical crystal pipe (dx: +171..+178, y: 74..112)
    for (let k = 0; k < 2; k++) {
      const vu2 = (timeSec * 0.65 + k * 0.5) % 1;
      const vy2 = Math.round(110 - vu2 * 34);
      const vx2 = centerX + 174 + Math.round(Math.sin(timeSec * 10 + k * 2));
      pCtx.fillStyle = '#9ef8ff';
      pCtx.fillRect(vx2, vy2, 1, 3);
      pCtx.fillStyle = '#ffffff';
      pCtx.fillRect(vx2, vy2 + 1, 1, 1);
    }
  }

  _drawHardwareFurnaceFire(pCtx, centerX, timeSec) {
    // Strictly clipped inside stone furnace arch opening: center dx=+77, baseY=170, rx=14, ry=19
    const cx = centerX + 77;
    const baseY = 170;
    const rx = 14;
    const ry = 19;

    // Low flickering fire columns shaped to fit inside the semicircular arch
    for (let dx = -12; dx <= 12; dx++) {
      const archMaxH = Math.floor(ry * Math.sqrt(Math.max(0, 1 - (dx / rx) * (dx / rx))));
      if (archMaxH < 3) continue;
      const colWave = 0.5 + 0.5 * Math.sin(timeSec * 7.5 + dx * 0.65) * Math.cos(timeSec * 4.2 - dx * 0.4);
      const maxFlame = Math.min(archMaxH - 2, Math.round(4 + colWave * (archMaxH * 0.58)));

      for (let h = 0; h < maxFlame; h++) {
        const y = baseY - h;
        const u = h / Math.max(1, maxFlame);
        if (u > 0.75 && Math.sin(timeSec * 14 + dx + h) < 0) continue;
        if (u < 0.32 && Math.abs(dx) < 8) {
          pCtx.fillStyle = '#fff0a6';
        } else if (u < 0.65) {
          pCtx.fillStyle = '#ff9a2e';
        } else {
          pCtx.fillStyle = '#e04819';
        }
        pCtx.fillRect(cx + dx, y, 1, 1);
      }
    }

    // 4 tiny warm embers rising strictly within the upper arch interior
    for (const em of this.forgeEmbers) {
      const life = (timeSec * 0.72 + em.ph) % 1;
      const ex = Math.round(cx + em.ox + Math.sin(timeSec * 4 + em.ph * 6) * 1.5);
      const ey = Math.round(baseY - 5 - life * 12);
      const maxHHere = ry * Math.sqrt(Math.max(0, 1 - ((ex - cx) / rx) ** 2));
      if (baseY - ey < maxHHere - 1) {
        pCtx.fillStyle = life < 0.5 ? '#ffd468' : '#ff7b29';
        pCtx.fillRect(ex, ey, 1, 1);
      }
    }
  }
}
