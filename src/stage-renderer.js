import { Hd2dRelighter } from './hd2d-gl.js';
import { SceneFx } from './scene-fx.js';
import { GAP_BRIDGES, GROUND_Y, STOP_SPACING, STOPS, VIRTUAL_H, ringDelta, wrapX } from './world-config.js';

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexToRgb01(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [
    ((n >> 16) & 255) / 255,
    ((n >> 8) & 255) / 255,
    (n & 255) / 255
  ];
}

function createOffscreenBuffer(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

export class StageRenderer {
  constructor(pixelCanvas, postCanvas) {
    this.pixelCanvas = pixelCanvas;
    this.postCanvas = postCanvas;
    this.gCtx = postCanvas.getContext('2d');

    // Attempt WebGL2 HD-2D normal-mapped relighter on #pixel-stage BEFORE touching getContext('2d')
    this.relighter = new Hd2dRelighter(pixelCanvas);
    this.pCtx = this.relighter.ready ? null : pixelCanvas.getContext('2d', { alpha: false });

    this.virtualW = 480;
    this.virtualH = VIRTUAL_H;
    this.viewW = 1280;
    this.viewH = 720;
    this.dpr = 1;

    // Offscreen lockstep G-buffer canvases (albedo + tangent normal + material mask)
    this.albedoBuf = createOffscreenBuffer(this.virtualW, this.virtualH);
    this.normalBuf = createOffscreenBuffer(this.virtualW, this.virtualH);
    this.matBuf = createOffscreenBuffer(this.virtualW, this.virtualH);

    this.sceneImages = new Map();
    this.sceneNormals = new Map();
    this.sceneMats = new Map();
    this.gapImages = new Map();
    this.gapNormals = new Map();
    this.gapMats = new Map();
    this._urlCache = new Map();
    this.extraImages = new Map();

    this.heroIdleSheet = null;
    this.heroWalkSheet = null;
    this.heroSheet = null;

    // World-space trailing particles for the protagonist's handheld lantern
    this.heroLanternMotes = [];
    this._lanternSpawnAcc = 0;

    this._preloadAssets();
    this.sceneFx = new SceneFx();
    this.resize();
  }

  resize() {
    const rect = this.pixelCanvas.parentElement
      ? this.pixelCanvas.parentElement.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };

    this.viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.viewH = Math.max(240, Math.round(rect.height || window.innerHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);

    const aspect = this.viewW / this.viewH;
    this.virtualH = VIRTUAL_H;
    this.virtualW = Math.max(320, Math.min(680, Math.round(this.virtualH * aspect)));

    if (this.albedoBuf.canvas.width !== this.virtualW || this.albedoBuf.canvas.height !== this.virtualH) {
      for (const buf of [this.albedoBuf, this.normalBuf, this.matBuf]) {
        buf.canvas.width = this.virtualW;
        buf.canvas.height = this.virtualH;
        buf.ctx.imageSmoothingEnabled = false;
      }
    }

    if (this.relighter.ready) {
      // Render WebGL2 output at virtual resolution scaled sharply via CSS pixelated rendering
      if (this.pixelCanvas.width !== this.virtualW || this.pixelCanvas.height !== this.virtualH) {
        this.pixelCanvas.width = this.virtualW;
        this.pixelCanvas.height = this.virtualH;
      }
      this.relighter.resize(this.pixelCanvas.width, this.pixelCanvas.height);
    } else if (this.pCtx) {
      if (this.pixelCanvas.width !== this.virtualW || this.pixelCanvas.height !== this.virtualH) {
        this.pixelCanvas.width = this.virtualW;
        this.pixelCanvas.height = this.virtualH;
      }
      this.pCtx.imageSmoothingEnabled = false;
    }

    const pw = Math.round(this.viewW * this.dpr);
    const ph = Math.round(this.viewH * this.dpr);
    if (this.postCanvas.width !== pw || this.postCanvas.height !== ph) {
      this.postCanvas.width = pw;
      this.postCanvas.height = ph;
    }
  }

  _loadImg(src, onLoad) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(() => onLoad(img));
      } else {
        onLoad(img);
      }
    };
    img.src = src;
    return img;
  }

  _loadImgCached(src, onLoad) {
    if (this._urlCache.has(src)) {
      const entry = this._urlCache.get(src);
      if (entry.loaded) {
        onLoad(entry.img);
      } else {
        entry.cbs.push(onLoad);
      }
      return entry.img;
    }
    const entry = { img: new Image(), loaded: false, cbs: [onLoad] };
    entry.img.decoding = 'async';
    entry.img.onload = () => {
      const finish = () => {
        entry.loaded = true;
        for (const cb of entry.cbs) cb(entry.img);
        entry.cbs.length = 0;
      };
      if (typeof entry.img.decode === 'function') {
        entry.img.decode().catch(() => {}).finally(finish);
      } else {
        finish();
      }
    };
    entry.img.src = src;
    this._urlCache.set(src, entry);
    return entry.img;
  }

  _preloadAssets() {
    // Interleaved 8-gap bridges (unique forest bridges alternating with stone colonnade corridors)
    for (const gap of GAP_BRIDGES) {
      this._loadImgCached(gap.src, img => { this.gapImages.set(gap.id, img); });
      this._loadImgCached(gap.normal, img => { this.gapNormals.set(gap.id, img); });
      this._loadImgCached(gap.mat, img => { this.gapMats.set(gap.id, img); });
    }

    // Plan A protagonist sheets (6-frame living idle + 8-frame smooth walk) + 5-frame fallback
    this._loadImg('./assets/ruins/hero-idle-sheet.png', img => { this.heroIdleSheet = img; });
    this._loadImg('./assets/ruins/hero-walk-sheet.png', img => { this.heroWalkSheet = img; });
    this._loadImg('./assets/ruins/hero-sheet.png', img => { this.heroSheet = img; });

    for (const stop of STOPS) {
      this._loadImg(stop.scene, img => {
        this.sceneImages.set(stop.id, img);
        if (stop.id === 'math' || stop.id === 'ai') {
          setTimeout(() => this.sceneFx && this.sceneFx.prewarmStop(stop.id, img), 0);
        }
      });
      const baseName = `scene-${stop.id}`;
      this._loadImg(`./assets/ruins/maps/${baseName}-normal.png`, img => { this.sceneNormals.set(stop.id, img); });
      this._loadImg(`./assets/ruins/maps/${baseName}-mat.png`, img => { this.sceneMats.set(stop.id, img); });
    }

    const extras = [
      ['class-banner-sheet', './assets/ruins/class-banner-sheet.png'],
      ['hero-fire-sheet', './assets/ruins/hero-fire-sheet.png']
    ];
    for (const [key, src] of extras) {
      this._loadImg(src, img => { this.extraImages.set(key, img); });
    }
  }

  _updateAndDrawHeroLanternMotes(ctx, director, lanternWorldX, lanternWorldY, dt, scaleX, scaleY, halfW) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this._lanternSpawnAcc += safeDt;
    const spawnInterval = director.isWalking ? 0.14 : 0.32;
    while (this._lanternSpawnAcc >= spawnInterval) {
      this._lanternSpawnAcc -= spawnInterval;
      if (this.heroLanternMotes.length < 10) {
        this.heroLanternMotes.push({
          worldX: lanternWorldX + (Math.random() - 0.5) * 4,
          worldY: lanternWorldY + (Math.random() - 0.5) * 3,
          vx: (Math.random() - 0.5) * 3.2,
          vy: -(6.5 + Math.random() * 5.0),
          age: 0,
          life: 1.35 + Math.random() * 0.75,
          size: 1.1 + Math.random() * 0.7
        });
      }
    }

    for (let i = this.heroLanternMotes.length - 1; i >= 0; i--) {
      const m = this.heroLanternMotes[i];
      m.age += safeDt;
      if (m.age >= m.life) {
        this.heroLanternMotes.splice(i, 1);
        continue;
      }
      m.worldX += m.vx * safeDt;
      m.worldY += m.vy * safeDt;
      const u = m.age / m.life;
      const alpha = Math.sin(u * Math.PI) * 0.52;
      if (alpha <= 0.04) continue;
      const dx = ringDelta(director.cameraX, m.worldX);
      if (Math.abs(dx) > halfW + 40) continue;
      const sx = (halfW + dx) * scaleX;
      const sy = m.worldY * scaleY;
      ctx.fillStyle = `rgba(255, 224, 152, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _getBlendedTint(cameraX) {
    const w = wrapX(cameraX);
    const idx0 = Math.floor(w / STOP_SPACING) % STOPS.length;
    const idx1 = (idx0 + 1) % STOPS.length;
    const t = (w - idx0 * STOP_SPACING) / STOP_SPACING;
    const a = STOPS[idx0].ambientTint;
    const b = STOPS[idx1].ambientTint;
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
      a[3] + (b[3] - a[3]) * t
    ];
  }

  _drawRadialLight(ctx, sx, sy, radius, colorHex, intensity) {
    const r = Math.max(8, radius);
    const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    grad.addColorStop(0, hexToRgba(colorHex, Math.min(1, 0.42 * intensity)));
    grad.addColorStop(0.42, hexToRgba(colorHex, Math.min(1, 0.14 * intensity)));
    grad.addColorStop(1, hexToRgba(colorHex, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawLightMotes(ctx, sx, sy, radiusPx, colorHex, seed, timeSec, count = 3) {
    for (let i = 0; i < count; i++) {
      const ph = seed * 1.37 + i * 2.13;
      const life = ((timeSec * (0.28 + (i % 3) * 0.06) + ph * 0.19) % 1);
      const ang = ph + life * 1.8 + Math.sin(timeSec * 1.1 + ph) * 0.5;
      const dist = (0.14 + 0.42 * life) * radiusPx;
      const mx = sx + Math.cos(ang) * dist;
      const my = sy + Math.sin(ang) * dist * 0.65 - life * (radiusPx * 0.28);
      const alpha = Math.sin(life * Math.PI) * 0.56;
      if (alpha <= 0.05) continue;

      const size = Math.max(1.1, radiusPx * 0.02);
      ctx.fillStyle = hexToRgba(colorHex, alpha);
      ctx.beginPath();
      ctx.arc(mx, my, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawForegroundParallax(gCtx, director, scaleX, scaleY) {
    // Subtle dark mossy framing silhouettes & low mist placed strictly at corridor midpoints (stop.x + 480)
    // Scrolls at 1.15x so it adds HD-2D depth without ever obscuring stop landmarks or hero rest spots.
    const halfW = this.virtualW * 0.5;
    for (let i = 0; i < STOPS.length; i++) {
      const midWorldX = STOPS[i].x + STOP_SPACING * 0.5;
      const dx = ringDelta(director.cameraX, midWorldX) * 1.15;
      if (Math.abs(dx) > halfW + 90) continue;

      const sx = (halfW + dx) * scaleX;
      const mistW = 110 * scaleX;
      const mistGrad = gCtx.createRadialGradient(sx, this.viewH * 0.9, 0, sx, this.viewH * 0.9, mistW);
      mistGrad.addColorStop(0, 'rgba(26, 40, 62, 0.22)');
      mistGrad.addColorStop(1, 'rgba(18, 28, 48, 0)');
      gCtx.fillStyle = mistGrad;
      gCtx.beginPath();
      gCtx.arc(sx, this.viewH * 0.9, mistW, 0, Math.PI * 2);
      gCtx.fill();

      // Low foreground mossy stone edge right at bottom strip (y=248..270)
      gCtx.fillStyle = 'rgba(7, 11, 20, 0.48)';
      const stoneW = 46 * scaleX;
      const stoneH = 22 * scaleY;
      gCtx.beginPath();
      gCtx.ellipse(sx, this.viewH - 4 * scaleY, stoneW, stoneH, 0, Math.PI, Math.PI * 2);
      gCtx.fill();
    }
  }

  render(director, dt, timeSec) {
    const useGl = this.relighter.ready;
    const aCtx = useGl ? this.albedoBuf.ctx : this.pCtx;
    const nCtx = useGl ? this.normalBuf.ctx : null;
    const mCtx = useGl ? this.matBuf.ctx : null;
    const gCtx = this.gCtx;
    const halfW = this.virtualW * 0.5;
    const camLeft = director.cameraX - halfW;

    // === 1. Clear Lockstep G-Buffers ===
    aCtx.imageSmoothingEnabled = false;
    aCtx.fillStyle = '#080c1c';
    aCtx.fillRect(0, 0, this.virtualW, this.virtualH);

    if (useGl) {
      nCtx.imageSmoothingEnabled = false;
      nCtx.fillStyle = 'rgb(128, 128, 255)';
      nCtx.fillRect(0, 0, this.virtualW, this.virtualH);

      mCtx.imageSmoothingEnabled = false;
      mCtx.fillStyle = 'rgb(0, 26, 0)';
      mCtx.fillRect(0, 0, this.virtualW, this.virtualH);
    }

    // 2. Interleaved per-gap bridges (unique forest bridges + stone colonnade corridors)
    const visibleGaps = [];
    for (const gap of GAP_BRIDGES) {
      const dx = ringDelta(director.cameraX, gap.x);
      if (Math.abs(dx) > halfW + 320) continue;
      const centerX = Math.round(halfW + dx);
      visibleGaps.push({ gap, centerX });

      const gImg = this.gapImages.get(gap.id);
      if (!gImg) continue;
      const gnImg = useGl ? this.gapNormals.get(gap.id) : null;
      const gmImg = useGl ? this.gapMats.get(gap.id) : null;
      const gx = Math.round(centerX - gImg.width * 0.5);

      if (gap.lanterns && gap.lanterns.length > 0 && gImg.width <= 480) {
        // Tile flanking copies for corridor-ruins so 36px scene feathers blend onto authentic stonework
        for (const ox of [-gImg.width, 0, gImg.width]) {
          const tx = gx + ox;
          if (tx > this.virtualW || tx + gImg.width < 0) continue;
          aCtx.drawImage(gImg, tx, 0);
          if (useGl) {
            if (gnImg) nCtx.drawImage(gnImg, tx, 0);
            if (gmImg) mCtx.drawImage(gmImg, tx, 0);
          }
        }
      } else {
        aCtx.drawImage(gImg, gx, 0);
        if (useGl) {
          if (gnImg) nCtx.drawImage(gnImg, gx, 0);
          if (gmImg) mCtx.drawImage(gmImg, gx, 0);
        }
      }
    }

    // 3. Ring-wrapped stop scenes feathered cleanly over the open forest corridor
    const visibleStops = [];
    for (const stop of STOPS) {
      const dx = ringDelta(director.cameraX, stop.x);
      if (Math.abs(dx) > halfW + 260) continue;
      const centerX = Math.round(halfW + dx);
      visibleStops.push({ stop, centerX });

      const img = this.sceneImages.get(stop.id);
      if (img) {
        const sx = Math.round(centerX - img.width * 0.5);
        aCtx.drawImage(img, sx, 0);
        if (useGl) {
          const nImg = this.sceneNormals.get(stop.id);
          const mImg = this.sceneMats.get(stop.id);
          if (nImg) nCtx.drawImage(nImg, sx, 0);
          if (mImg) mCtx.drawImage(mImg, sx, 0);
        }
      }
    }

    // 4. Restrained per-scene pixel micro-effects (no drifting 0.15x procedural stars; sky stars stay locked to art)
    if (this.sceneFx) {
      this.sceneFx.drawPixelEffects(aCtx, visibleStops, this.sceneImages, timeSec, this.extraImages);
    }

    // 6. Protagonist screen coordinates & upgraded Plan A sprite animation selection
    const charDelta = ringDelta(director.cameraX, director.charX);
    const charScreenX = Math.round(halfW + charDelta);
    const charFootY = GROUND_Y;

    let activeSheet = this.heroSheet;
    let activeFrameCount = 5;
    let frameIdx = 0;
    let lanternBobY = 0;
    let lanternBobX = 0;

    if (director.isWalking) {
      if (this.heroWalkSheet) {
        activeSheet = this.heroWalkSheet;
        activeFrameCount = 8;
        frameIdx = Math.floor(director.walkDist / 7.5) % 8;
        lanternBobY = [0, 1, 0, -1, 0, 1, 0, -1][frameIdx];
      } else if (this.heroSheet) {
        frameIdx = 1 + (Math.floor(director.walkDist / 12) % 4);
        lanternBobY = (frameIdx === 1 || frameIdx === 3) ? 1 : -1;
      }
    } else if (this.heroIdleSheet) {
      activeSheet = this.heroIdleSheet;
      activeFrameCount = 6;
      // Calm ~3.8s resting breath cycle; eye blink (frame 3) appears every 2nd breath (~7.6s)
      const cycleDur = 3.8;
      const phase = timeSec % cycleDur;
      const cycleNum = Math.floor(timeSec / cycleDur);
      if (phase < 1.15) {
        frameIdx = 0;
      } else if (phase < 1.80) {
        frameIdx = 1;
      } else if (phase < 2.45) {
        frameIdx = 2;
      } else if (phase < 2.65) {
        frameIdx = (cycleNum % 2 === 1) ? 3 : 4;
      } else if (phase < 3.25) {
        frameIdx = 4;
      } else {
        frameIdx = 5;
      }
      lanternBobY = [0, -1, -1, 0, 0, 0][frameIdx];
      lanternBobX = [0, 0, 1, 0, 0, -1][frameIdx];
    }

    const lanternVx = charScreenX + (director.charFacing >= 0 ? (15 + lanternBobX) : (-15 - lanternBobX));
    const lanternVy = charFootY - 26 + lanternBobY;
    const lanternFlicker = 1 + Math.sin(timeSec * 4.8) * 0.08;

    // 7. WebGL2 HD-2D Real-Time Normal-Mapped Relighting Pass
    const tint = this._getBlendedTint(director.cameraX);
    const aiChroma = 0.5 + 0.5 * Math.sin(timeSec * 0.58 + Math.sin(timeSec * 0.23) * 1.1);
    const rawAiFlux =
      0.46 +
      0.26 * Math.sin(timeSec * 0.87) +
      0.18 * Math.sin(timeSec * 1.63 + 1.4) +
      0.12 * Math.sin(timeSec * 2.71 + 0.5);
    const aiFlux = Math.max(0, Math.min(1, rawAiFlux));
    const aiSurge = aiFlux * aiFlux; // wider dim-to-bright dynamic range
    const aiStop = STOPS[5];
    if (aiStop && aiStop.id === 'ai') {
      const aiDist = Math.abs(ringDelta(director.cameraX, aiStop.x));
      if (aiDist < STOP_SPACING * 0.75) {
        const w = Math.pow(1 - aiDist / (STOP_SPACING * 0.75), 1.4);
        const targetR = 46 + (16 - 46) * aiChroma;
        const targetG = 18 + (56 - 18) * aiChroma;
        const targetB = 96 + (104 - 96) * aiChroma;
        const targetA = 0.08 + 0.16 * aiSurge;
        tint[0] = Math.round(tint[0] + (targetR - tint[0]) * w);
        tint[1] = Math.round(tint[1] + (targetG - tint[1]) * w);
        tint[2] = Math.round(tint[2] + (targetB - tint[2]) * w);
        tint[3] = tint[3] + (targetA - tint[3]) * w;
      }
    }
    if (useGl) {
      const glLights = [];
      // Protagonist handheld brass lantern illuminates nearby stone bricks, pillars & oak roots
      const [lr, lg, lb] = hexToRgb01('#ffd275');
      glLights.push({
        x: lanternVx,
        y: lanternVy,
        z: 28,
        r: lr,
        g: lg,
        b: lb,
        radius: 132,
        intensity: 0.94 * lanternFlicker,
        specScale: 1.25
      });

      // Colonnade corridor hanging lanterns (gaps 2, 4, 6)
      for (const { gap, centerX } of visibleGaps) {
        if (!gap.lanterns || !gap.lanterns.length) continue;
        for (const l of gap.lanterns) {
          const vx = centerX + l.dx;
          if (vx < -90 || vx > this.virtualW + 90) continue;
          const [r, g, b] = hexToRgb01(l.color);
          const fl = 1 + Math.sin(timeSec * 2.2 + l.dx) * 0.09;
          glLights.push({
            x: vx,
            y: l.dy,
            z: 28,
            r,
            g,
            b,
            radius: l.radius * 1.55,
            intensity: 0.60 * fl,
            specScale: 0.9
          });
        }
      }

      // Dynamic flickering lights from visible stops (campfire, furnace, lamps, crystals)
      for (const { stop, centerX } of visibleStops) {
        for (const light of stop.lights) {
          const vx = centerX + light.dx;
          if (vx < -110 || vx > this.virtualW + 110) continue;
          let [r, g, b] = hexToRgb01(light.color);
          const isFire = (stop.id === 'hero' && light.dy > 170) || (stop.id === 'hardware' && light.dx === 77);
          const flicker = isFire
            ? 1 + Math.sin(timeSec * 6.4 + light.dx) * 0.14 + Math.sin(timeSec * 11.2) * 0.06
            : 1 + Math.sin(timeSec * light.flickerSpeed + light.dx) * light.flickerAmp;

          if (stop.id === 'ai' && light.dx === 52) {
            r = 0.76 + (0.24 - 0.76) * aiChroma;
            g = 0.36 + (0.90 - 0.36) * aiChroma;
            b = 1.0;
            glLights.push({
              x: vx,
              y: 110,
              z: 34,
              r,
              g,
              b,
              radius: 175 + 95 * aiSurge,
              intensity: (0.48 + 0.98 * aiSurge) * flicker,
              specScale: 1.55
            });
            continue;
          }

          glLights.push({
            x: vx,
            y: light.dy,
            z: isFire ? 20 : 30,
            r,
            g,
            b,
            radius: light.radius * (isFire ? 1.85 : 1.55),
            intensity: (isFire ? 0.92 : 0.62) * flicker,
            specScale: isFire ? 1.2 : 0.95
          });
        }

        if (stop.id === 'ai') {
          const invChroma = 1 - aiChroma;
          // 1. Flowing orb lobe 1: sweeps columns, right spellbook, alchemy benches & cobblestones
          const ang1 = timeSec * 0.46 + Math.sin(timeSec * 0.31) * 0.6;
          const dist1 = 56 + 68 * (0.5 + 0.5 * Math.sin(timeSec * 0.73 + 0.9));
          const flux1 = Math.pow(
            Math.max(0, 0.5 + 0.34 * Math.sin(timeSec * 1.19 + 0.4) + 0.22 * Math.sin(timeSec * 2.13 + 2.1)),
            1.6
          );
          glLights.push({
            x: centerX + 52 + Math.cos(ang1) * dist1 * 1.15,
            y: 108 + Math.sin(ang1) * dist1 * 0.78,
            z: 30,
            r: 0.76 + (0.24 - 0.76) * invChroma,
            g: 0.36 + (0.90 - 0.36) * invChroma,
            b: 1.0,
            radius: 165 + 55 * flux1,
            intensity: 0.24 + 0.78 * flux1,
            specScale: 1.4
          });

          // 2. Flowing orb lobe 2: counter-orbits across left arch, lower columns & floor runes
          const ang2 = -timeSec * 0.37 + 2.4 + Math.cos(timeSec * 0.27) * 0.5;
          const dist2 = 48 + 64 * (0.5 + 0.5 * Math.sin(timeSec * 0.61 + 3.1));
          const flux2 = Math.pow(
            Math.max(0, 0.5 + 0.32 * Math.sin(timeSec * 1.41 + 2.7) + 0.24 * Math.sin(timeSec * 2.57 + 0.8)),
            1.6
          );
          glLights.push({
            x: centerX + 52 + Math.cos(ang2) * dist2 * 1.15,
            y: 108 + Math.sin(ang2) * dist2 * 0.78,
            z: 28,
            r: 0.76 + (0.24 - 0.76) * aiChroma,
            g: 0.36 + (0.90 - 0.36) * aiChroma,
            b: 1.0,
            radius: 155 + 50 * flux2,
            intensity: 0.22 + 0.74 * flux2,
            specScale: 1.35
          });
        }
      }

      this.relighter.render({
        albedoCanvas: this.albedoBuf.canvas,
        normalCanvas: this.normalBuf.canvas,
        matCanvas: this.matBuf.canvas,
        lights: glLights,
        ambientTint: tint,
        timeSec
      });
    }

    // === TOP LAYER: Restrained Emissive Core Bloom -> Protagonist -> Lantern Core -> Foreground Parallax -> Vignette ===
    const scaleX = this.viewW / this.virtualW;
    const scaleY = this.viewH / this.virtualH;

    gCtx.save();
    gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    gCtx.clearRect(0, 0, this.viewW, this.viewH);

    // Subtle zone tint only when WebGL2 fallback is active (GL shader already blends tint)
    if (!useGl) {
      gCtx.fillStyle = `rgba(${tint[0]}, ${tint[1]}, ${tint[2]}, ${tint[3].toFixed(3)})`;
      gCtx.fillRect(0, 0, this.viewW, this.viewH);
    }

    // Restrained additive bloom & localized motes (dramatically reduced in GL mode so lights don't look like flat stickers)
    const bloomScale = useGl ? 0.34 : 0.85;
    const radScale = useGl ? 0.62 : 1.0;
    gCtx.globalCompositeOperation = 'lighter';

    // Restrained additive bloom & motes for corridor-ruins colonnade lanterns (gaps 2, 4, 6)
    for (const { gap, centerX } of visibleGaps) {
      if (!gap.lanterns || !gap.lanterns.length) continue;
      for (let li = 0; li < gap.lanterns.length; li++) {
        const l = gap.lanterns[li];
        const vx = centerX + l.dx;
        if (vx < -90 || vx > this.virtualW + 90) continue;
        const sx = vx * scaleX;
        const sy = l.dy * scaleY;
        const rad = l.radius * radScale * scaleX;
        const fl = 1 + Math.sin(timeSec * 2.2 + l.dx) * 0.09;
        this._drawRadialLight(gCtx, sx, sy, rad, l.color, bloomScale * fl);
        this._drawLightMotes(gCtx, sx, sy, rad * 1.15, l.color, gap.x + li * 11, timeSec, 2);
      }
    }

    for (const { stop, centerX } of visibleStops) {
      for (let li = 0; li < stop.lights.length; li++) {
        const light = stop.lights[li];
        const vx = centerX + light.dx;
        if (vx < -90 || vx > this.virtualW + 90) continue;
        const sx = vx * scaleX;
        const sy = light.dy * scaleY;
        const rad = light.radius * radScale * scaleX;
        const flicker = 1 + Math.sin(timeSec * light.flickerSpeed + light.dx) * light.flickerAmp;
        let bloomColor = light.color;
        let bloomIntensity = bloomScale * flicker;
        if (stop.id === 'ai' && light.dx === 52) {
          const br = Math.round(192 + (114 - 192) * aiChroma);
          const bg = Math.round(136 + (232 - 136) * aiChroma);
          const bb = 255;
          bloomColor = `#${br.toString(16).padStart(2, '0')}${bg.toString(16).padStart(2, '0')}${bb.toString(16).padStart(2, '0')}`;
          bloomIntensity *= (0.55 + 0.75 * aiSurge);
        }
        this._drawRadialLight(gCtx, sx, sy, rad, bloomColor, bloomIntensity);
        const moteCount = stop.id === 'games' && li === 2 ? 4 : 2;
        this._drawLightMotes(gCtx, sx, sy, rad * 1.15, bloomColor, stop.x + li * 7, timeSec, moteCount);
      }
    }

    gCtx.restore();

    // Per-scene post lighting (firefly halos, moonlight shaft, AI runes, anvil spark flash)
    if (this.sceneFx) {
      gCtx.save();
      gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.sceneFx.drawPostEffects(gCtx, visibleStops, scaleX, scaleY, timeSec);
      gCtx.restore();
    }

    // Protagonist sprite drawn crisp above scenery glows
    gCtx.save();
    gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    gCtx.globalCompositeOperation = 'source-over';
    gCtx.imageSmoothingEnabled = false;

    // Grounded multi-tone contact shadow beneath boot soles
    gCtx.fillStyle = 'rgba(5, 7, 14, 0.30)';
    gCtx.fillRect((charScreenX - 15) * scaleX, (charFootY - 2) * scaleY, 30 * scaleX, 4 * scaleY);
    gCtx.fillStyle = 'rgba(5, 7, 14, 0.60)';
    gCtx.fillRect((charScreenX - 11) * scaleX, (charFootY - 1) * scaleY, 22 * scaleX, 2 * scaleY);

    if (activeSheet) {
      const cellW = Math.floor(activeSheet.width / activeFrameCount);
      const cellH = activeSheet.height;

      gCtx.save();
      gCtx.translate(Math.round(charScreenX * scaleX), Math.round((charFootY - cellH + 2) * scaleY));
      if (director.charFacing < 0) {
        gCtx.scale(-1, 1);
      }
      gCtx.drawImage(
        activeSheet,
        frameIdx * cellW,
        0,
        cellW,
        cellH,
        -Math.round(cellW * 0.5 * scaleX),
        0,
        Math.round(cellW * scaleX),
        Math.round(cellH * scaleY)
      );
      gCtx.restore();
    }

    // Compact warm halo around the protagonist's handheld brass lantern core
    gCtx.globalCompositeOperation = 'lighter';
    const lanternSx = lanternVx * scaleX;
    const lanternSy = lanternVy * scaleY;
    const lanternRad = (useGl ? 36 : 62) * scaleX;
    this._drawRadialLight(gCtx, lanternSx, lanternSy, lanternRad, '#ffd578', (useGl ? 0.48 : 0.96) * lanternFlicker);
    // True world-space trailing lantern motes (drift naturally behind hero instead of sticking to screen)
    const lanternWorldX = director.charX + (director.charFacing >= 0 ? (15 + lanternBobX) : (-15 - lanternBobX));
    this._updateAndDrawHeroLanternMotes(gCtx, director, lanternWorldX, lanternVy, dt, scaleX, scaleY, halfW);

    // Subtle foreground parallax framing at corridor midpoints
    gCtx.globalCompositeOperation = 'source-over';
    this._drawForegroundParallax(gCtx, director, scaleX, scaleY);
    gCtx.restore();

    // Subtle cinematic edge vignette
    gCtx.save();
    gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const vig = gCtx.createRadialGradient(
      this.viewW * 0.5,
      this.viewH * 0.5,
      this.viewW * 0.30,
      this.viewW * 0.5,
      this.viewH * 0.5,
      this.viewW * 0.82
    );
    vig.addColorStop(0, 'rgba(5, 7, 15, 0)');
    vig.addColorStop(1, 'rgba(5, 7, 15, 0.40)');
    gCtx.fillStyle = vig;
    gCtx.fillRect(0, 0, this.viewW, this.viewH);

    // Cinematic twilight veil during distant room warps
    if (director.warpFade > 0.002) {
      gCtx.fillStyle = `rgba(7, 9, 19, ${Math.min(1, director.warpFade).toFixed(3)})`;
      gCtx.fillRect(0, 0, this.viewW, this.viewH);
    }
    gCtx.restore();
  }
}
