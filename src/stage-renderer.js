import { SceneFx } from './scene-fx.js';
import { GROUND_Y, STOP_SPACING, STOPS, VIRTUAL_H, ringDelta, wrapX } from './world-config.js';

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export class StageRenderer {
  constructor(pixelCanvas, postCanvas) {
    this.pixelCanvas = pixelCanvas;
    this.postCanvas = postCanvas;
    this.pCtx = pixelCanvas.getContext('2d', { alpha: false });
    this.gCtx = postCanvas.getContext('2d');

    this.virtualW = 480;
    this.virtualH = VIRTUAL_H;
    this.viewW = 1280;
    this.viewH = 720;
    this.dpr = 1;

    this.sceneImages = new Map();
    this.extraImages = new Map();
    this.corridorImg = null;
    this.heroBridgeImg = null;
    this.heroSheet = null;

    this._initStars();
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

    if (this.pixelCanvas.width !== this.virtualW || this.pixelCanvas.height !== this.virtualH) {
      this.pixelCanvas.width = this.virtualW;
      this.pixelCanvas.height = this.virtualH;
    }
    this.pCtx.imageSmoothingEnabled = false;

    const pw = Math.round(this.viewW * this.dpr);
    const ph = Math.round(this.viewH * this.dpr);
    if (this.postCanvas.width !== pw || this.postCanvas.height !== ph) {
      this.postCanvas.width = pw;
      this.postCanvas.height = ph;
    }
  }

  _preloadAssets() {
    const corr = new Image();
    corr.decoding = 'async';
    corr.src = './assets/ruins/corridor-ruins.png';
    corr.onload = () => {
      this.corridorImg = corr;
    };

    const bridge = new Image();
    bridge.decoding = 'async';
    bridge.src = './assets/ruins/bridge-hero-right.png';
    bridge.onload = () => {
      this.heroBridgeImg = bridge;
    };

    const hero = new Image();
    hero.decoding = 'async';
    hero.src = './assets/ruins/hero-sheet.png';
    hero.onload = () => {
      this.heroSheet = hero;
    };

    for (const stop of STOPS) {
      const img = new Image();
      img.decoding = 'async';
      img.src = stop.scene;
      img.onload = () => {
        this.sceneImages.set(stop.id, img);
      };
    }

    const extras = [
      ['class-banner-sheet', './assets/ruins/class-banner-sheet.png'],
      ['hero-fire-sheet', './assets/ruins/hero-fire-sheet.png']
    ];
    for (const [key, src] of extras) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      img.onload = () => {
        this.extraImages.set(key, img);
      };
    }
  }

  _initStars() {
    this.stars = [];
    for (let i = 0; i < 42; i++) {
      this.stars.push({
        x: Math.random() * 680,
        y: 6 + Math.random() * 72,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 2.5
      });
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
    grad.addColorStop(0, hexToRgba(colorHex, Math.min(1, 0.5 * intensity)));
    grad.addColorStop(0.38, hexToRgba(colorHex, Math.min(1, 0.2 * intensity)));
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
      const alpha = Math.sin(life * Math.PI) * 0.62;
      if (alpha <= 0.05) continue;

      const size = Math.max(1.2, radiusPx * 0.018);
      ctx.fillStyle = hexToRgba(colorHex, alpha);
      ctx.beginPath();
      ctx.arc(mx, my, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  render(director, dt, timeSec) {
    const pCtx = this.pCtx;
    const gCtx = this.gCtx;
    const halfW = this.virtualW * 0.5;
    const camLeft = director.cameraX - halfW;

    // === BOTTOM LAYER: Low-Res Crisp Integrated Pixel Scenes ===
    pCtx.imageSmoothingEnabled = false;
    pCtx.fillStyle = '#080c1c';
    pCtx.fillRect(0, 0, this.virtualW, this.virtualH);

    // 1. Phase-locked seamless corridor backdrop
    if (this.corridorImg) {
      const cw = this.corridorImg.width;
      const shifted = camLeft + cw * 0.5;
      const offset = -(((shifted % cw) + cw) % cw);
      for (let x = Math.floor(offset); x < this.virtualW; x += cw) {
        pCtx.drawImage(this.corridorImg, x, 0);
      }
    }

    // 1.5 Seamless outpainted oak tree right continuation (overlaps 18px under scene-hero)
    if (this.heroBridgeImg) {
      const bridgeDx = ringDelta(director.cameraX, STOP_SPACING * 0.5);
      if (Math.abs(bridgeDx) <= halfW + 260) {
        pCtx.drawImage(this.heroBridgeImg, Math.round(halfW + bridgeDx - 240 - 18), 0);
      }
    }

    // 2. Ring-wrapped stop scenes feathered cleanly over the connecting corridor
    const visibleStops = [];
    for (const stop of STOPS) {
      const dx = ringDelta(director.cameraX, stop.x);
      if (Math.abs(dx) > halfW + 260) continue;
      const centerX = Math.round(halfW + dx);
      visibleStops.push({ stop, centerX });

      const img = this.sceneImages.get(stop.id);
      if (img) {
        pCtx.drawImage(img, Math.round(centerX - img.width * 0.5), 0);
      }
    }

    // 3. Subtle twinkling pixel stars along the upper sky (0.15x)
    for (const s of this.stars) {
      const tw = 0.4 + 0.6 * Math.sin(timeSec * s.speed + s.phase);
      if (tw < 0.25) continue;
      const sx = Math.round((((s.x - director.cameraX * 0.15) % this.virtualW) + this.virtualW) % this.virtualW);
      pCtx.fillStyle = `rgba(232, 236, 255, ${(tw * 0.65).toFixed(2)})`;
      pCtx.fillRect(sx, Math.round(s.y), 1, 1);
    }

    // 3.5 Restrained per-scene pixel micro-effects (embers, fireflies, chess, monolith runes, banners, potions, conduits, forge)
    if (this.sceneFx) {
      this.sceneFx.drawPixelEffects(pCtx, visibleStops, this.sceneImages, timeSec, this.extraImages);
    }

    // 4. Compute protagonist screen position & walk frame (drawn on top layer above scenery glows)
    const charDelta = ringDelta(director.cameraX, director.charX);
    const charScreenX = Math.round(halfW + charDelta);
    const charFootY = GROUND_Y;
    const frameIdx = (this.heroSheet && director.isWalking)
      ? 1 + (Math.floor(director.walkDist / 12) % 4)
      : 0;

    // === TOP LAYER: Scenery Lighting -> Protagonist -> Handheld Lantern -> Vignette ===
    const scaleX = this.viewW / this.virtualW;
    const scaleY = this.viewH / this.virtualH;

    gCtx.save();
    gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    gCtx.clearRect(0, 0, this.viewW, this.viewH);

    // Subtle per-zone atmospheric tint
    const tint = this._getBlendedTint(director.cameraX);
    gCtx.fillStyle = `rgba(${tint[0]}, ${tint[1]}, ${tint[2]}, ${tint[3].toFixed(3)})`;
    gCtx.fillRect(0, 0, this.viewW, this.viewH);

    // Additive Bloom & Localized Light-Source Motes for Scenery (behind protagonist)
    gCtx.globalCompositeOperation = 'lighter';

    // Phase-locked corridor lanterns + motes
    const cw = this.corridorImg ? this.corridorImg.width : 480;
    const startK = Math.floor((camLeft + cw * 0.5) / cw) - 1;
    const endK = Math.ceil((camLeft + this.virtualW + cw * 0.5) / cw) + 1;
    for (let k = startK; k <= endK; k++) {
      const tileLeftWorld = k * cw - cw * 0.5;
      const isHeroBridgeTile = Math.round(wrapX(tileLeftWorld)) === 240;
      for (const lx of [117, 360]) {
        if (isHeroBridgeTile && lx === 117) continue;
        const vx = tileLeftWorld + lx - camLeft;
        if (vx < -40 || vx > this.virtualW + 40) continue;
        let nearStop = false;
        for (const { centerX } of visibleStops) {
          if (Math.abs(vx - centerX) < 200) {
            nearStop = true;
            break;
          }
        }
        if (nearStop) continue;
        const sx = vx * scaleX;
        const sy = 148 * scaleY;
        const rad = 44 * scaleX;
        const pulse = 0.9 + Math.sin(timeSec * 2.2 + lx) * 0.1;
        this._drawRadialLight(gCtx, sx, sy, rad, '#ffbe63', 0.72 * pulse);
        this._drawLightMotes(gCtx, sx, sy, rad, '#ffd98e', k * 13 + lx, timeSec, 3);
      }
    }

    // Landmark dynamic lights + localized motes around each light source
    for (const { stop, centerX } of visibleStops) {
      for (let li = 0; li < stop.lights.length; li++) {
        const light = stop.lights[li];
        const vx = centerX + light.dx;
        if (vx < -90 || vx > this.virtualW + 90) continue;
        const sx = vx * scaleX;
        const sy = light.dy * scaleY;
        const rad = light.radius * scaleX;
        const flicker = 1 + Math.sin(timeSec * light.flickerSpeed + light.dx) * light.flickerAmp;
        this._drawRadialLight(gCtx, sx, sy, rad, light.color, 0.9 * flicker);
        const moteCount = stop.id === 'games' && li === 2 ? 5 : 3;
        this._drawLightMotes(gCtx, sx, sy, rad, light.color, stop.x + li * 7, timeSec, moteCount);
      }
    }

    gCtx.restore();

    // Per-scene post lighting (oak firefly halos, observatory moonlight beam, AI flask/rune glows) — behind protagonist
    if (this.sceneFx) {
      gCtx.save();
      gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.sceneFx.drawPostEffects(gCtx, visibleStops, scaleX, scaleY, timeSec);
      gCtx.restore();
    }

    // Large Detailed Ruins Explorer Protagonist (rendered IN FRONT of all scenery lights & post-glows)
    gCtx.save();
    gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    gCtx.globalCompositeOperation = 'source-over';
    gCtx.imageSmoothingEnabled = false;

    // Grounded multi-tone contact shadow directly beneath boot soles
    gCtx.fillStyle = 'rgba(5, 7, 14, 0.28)';
    gCtx.fillRect((charScreenX - 15) * scaleX, (charFootY - 2) * scaleY, 30 * scaleX, 4 * scaleY);
    gCtx.fillStyle = 'rgba(5, 7, 14, 0.58)';
    gCtx.fillRect((charScreenX - 11) * scaleX, (charFootY - 1) * scaleY, 22 * scaleX, 2 * scaleY);

    if (this.heroSheet) {
      const frameCount = 5;
      const cellW = Math.floor(this.heroSheet.width / frameCount);
      const cellH = this.heroSheet.height;

      gCtx.save();
      gCtx.translate(Math.round(charScreenX * scaleX), Math.round((charFootY - cellH + 2) * scaleY));
      if (director.charFacing < 0) {
        gCtx.scale(-1, 1);
      }
      gCtx.drawImage(
        this.heroSheet,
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

    // Protagonist handheld brass lantern bloom + motes (synced with walk bob, in foreground)
    gCtx.globalCompositeOperation = 'lighter';
    const lanternBobY = (frameIdx === 1 || frameIdx === 3) ? 1 : ((frameIdx === 2 || frameIdx === 4) ? -1 : 0);
    const lanternVx = charScreenX + (director.charFacing >= 0 ? 15 : -15);
    const lanternVy = charFootY - 26 + lanternBobY;
    const lanternSx = lanternVx * scaleX;
    const lanternSy = lanternVy * scaleY;
    const lanternRad = 66 * scaleX;
    const lanternFlicker = 1 + Math.sin(timeSec * 4.8) * 0.08;
    this._drawRadialLight(gCtx, lanternSx, lanternSy, lanternRad, '#ffd578', 1.12 * lanternFlicker);
    this._drawLightMotes(gCtx, lanternSx, lanternSy, lanternRad * 0.75, '#ffe29c', 99, timeSec, 3);
    gCtx.restore();

    // Subtle cinematic edge vignette
    gCtx.save();
    gCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const vig = gCtx.createRadialGradient(
      this.viewW * 0.5,
      this.viewH * 0.5,
      this.viewW * 0.28,
      this.viewW * 0.5,
      this.viewH * 0.5,
      this.viewW * 0.8
    );
    vig.addColorStop(0, 'rgba(5, 7, 15, 0)');
    vig.addColorStop(1, 'rgba(5, 7, 15, 0.44)');
    gCtx.fillStyle = vig;
    gCtx.fillRect(0, 0, this.viewW, this.viewH);
    gCtx.restore();
  }
}
