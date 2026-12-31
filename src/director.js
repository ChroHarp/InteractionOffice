import {
  RING_LEN,
  STOP_SPACING,
  STOPS,
  getStopById,
  ringDelta,
  ringDist
} from './world-config.js';

export const LAP_SCROLL_PX = 12000;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class Director {
  constructor({ scrollTrack, dialogEl, onStopChange }) {
    this.scrollTrack = scrollTrack;
    this.dialogEl = dialogEl;
    this.onStopChange = onStopChange;

    this.enabled = true;
    this.virtualW = 480;

    const first = STOPS[0];
    this.cameraX = first.x;
    this.targetScrollCamX = first.x;
    this.charX = first.x + first.standOffsetX;
    this.charFacing = 1;
    this.isWalking = false;
    this.walkDist = 0;

    this.mode = 'NORMAL'; // 'NORMAL' | 'CAMERA_WARP' | 'FADE_WARP' | 'CHARACTER_ENTER'
    this.warpStartX = first.x;
    this.warpTargetX = first.x;
    this.warpElapsed = 0;
    this.warpDuration = 0.62;
    this.warpFade = 0;
    this._fadePhase = 'OUT'; // 'OUT' | 'IN'
    this._fadeOutDur = 0.16;
    this._fadeInDur = 0.22;
    this.warpEntryFromLeft = true;
    this.charEnterTargetX = this.charX;
    this.warpStop = first;

    this.shade = 1;
    this.activeStopId = first.id;
    this.nearestStop = first;

    this.keysDown = new Set();
    this.suppressScrollUntil = 0;
    this.lastScrollY = LAP_SCROLL_PX;

    this.syncScrollTrack();
    this.resetScrollBuffer();

    this._onScroll = this._handleScroll.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = () => this.keysDown.clear();

    window.addEventListener('scroll', this._onScroll, { passive: true });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
  }

  destroy() {
    window.removeEventListener('scroll', this._onScroll);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
  }

  syncScrollTrack() {
    if (!this.scrollTrack) return;
    this.scrollTrack.style.height = `${3 * LAP_SCROLL_PX + window.innerHeight}px`;
  }

  resetScrollBuffer() {
    this.suppressScrollUntil = performance.now() + 120;
    window.scrollTo({ top: LAP_SCROLL_PX, behavior: 'instant' });
    this.lastScrollY = window.scrollY;
  }

  setVirtualWidth(w) {
    this.virtualW = Math.max(320, w);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) {
      this.keysDown.clear();
    }
  }

  _isInputBlocked() {
    if (!this.enabled) return true;
    if (this.dialogEl && this.dialogEl.open) return true;
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
      return true;
    }
    return false;
  }

  _recenterScrollY(y) {
    let ny = y;
    if (ny < LAP_SCROLL_PX * 0.4) {
      ny += LAP_SCROLL_PX;
    } else if (ny > LAP_SCROLL_PX * 1.6) {
      ny -= LAP_SCROLL_PX;
    }
    if (Math.abs(ny - window.scrollY) > 0.5) {
      this.suppressScrollUntil = performance.now() + 90;
      window.scrollTo({ top: ny, behavior: 'instant' });
    }
    this.lastScrollY = window.scrollY;
  }

  _handleScroll() {
    if (!this.enabled) return;
    if (performance.now() < this.suppressScrollUntil) {
      this.lastScrollY = window.scrollY;
      return;
    }
    if (this.mode !== 'NORMAL') {
      this.mode = 'NORMAL';
    }
    const curY = window.scrollY;
    const dy = curY - this.lastScrollY;
    this.targetScrollCamX += dy * (RING_LEN / LAP_SCROLL_PX);
    this._recenterScrollY(curY);
  }

  _handleKeyDown(e) {
    if (this._isInputBlocked()) return;

    if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keysDown.add(e.code);
      if (this.mode !== 'NORMAL') {
        this.mode = 'NORMAL';
        this.targetScrollCamX = this.cameraX;
      }
      return;
    }

    if (e.code === 'Home' || e.code === 'Digit0') {
      e.preventDefault();
      this.warpToStop('hero');
      return;
    }

    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 7 && STOPS[n]) {
        e.preventDefault();
        this.warpToStop(STOPS[n].id);
      }
    }
  }

  _handleKeyUp(e) {
    this.keysDown.delete(e.code);
  }

  warpToStop(stopId) {
    const stop = getStopById(stopId);
    if (!stop) return;

    this.keysDown.clear();
    const delta = ringDelta(this.cameraX, stop.x);
    const targetX = this.cameraX + delta;

    this.warpStop = stop;
    this.warpStartX = this.cameraX;
    this.warpTargetX = targetX;
    this.targetScrollCamX = targetX;
    this.warpElapsed = 0;

    this.warpEntryFromLeft = delta >= 0;
    const halfW = this.virtualW * 0.5;
    this.resetScrollBuffer();

    if (Math.abs(delta) < 18) {
      this.cameraX = targetX;
      this.warpFade = 0;
      this.mode = 'CHARACTER_ENTER';
      this.charX = targetX + (this.warpEntryFromLeft ? -halfW - 36 : halfW + 36);
      this.charEnterTargetX = targetX + stop.standOffsetX;
      this.charFacing = this.charEnterTargetX >= this.charX ? 1 : -1;
      return;
    }

    if (Math.abs(delta) <= STOP_SPACING * 1.15) {
      // Adjacent room: smooth ease-in-out glide across the single connecting bridge
      this.mode = 'CAMERA_WARP';
      this.warpDuration = 0.62;
      this.warpFade = 0;
      this.charX = targetX + (this.warpEntryFromLeft ? -halfW - 38 : halfW + 38);
      this.charEnterTargetX = targetX + stop.standOffsetX;
      this.charFacing = this.charEnterTargetX >= this.charX ? 1 : -1;
      this.isWalking = false;
      return;
    }

    // Distant room (>=2 stops away): cinematic twilight veil transition without strobing intermediate rooms
    this.mode = 'FADE_WARP';
    this._fadePhase = 'OUT';
    this.warpElapsed = 0;
    this.charEnterTargetX = targetX + stop.standOffsetX;
    this.isWalking = false;
  }

  _findNearestStop(camX) {
    let best = STOPS[0];
    let bestDist = Infinity;
    for (const stop of STOPS) {
      const d = ringDist(camX, stop.x);
      if (d < bestDist) {
        bestDist = d;
        best = stop;
      }
    }
    return best;
  }

  _getDesiredCharX(camX) {
    const nearest = this._findNearestStop(camX);
    const offset = nearest ? nearest.standOffsetX : -108;
    return camX + offset;
  }

  update(dt) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    // Endless keyboard walk along the circular ring
    if (this.mode === 'NORMAL' && !this._isInputBlocked()) {
      let dir = 0;
      if (this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD')) dir += 1;
      if (this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA')) dir -= 1;

      if (dir !== 0) {
        const speedVirtualPx = 208;
        const stepX = dir * speedVirtualPx * safeDt;
        this.targetScrollCamX += stepX;
        const nextY = this.lastScrollY + stepX * (LAP_SCROLL_PX / RING_LEN);
        this._recenterScrollY(nextY);
      }
    }

    if (this.mode === 'FADE_WARP') {
      if (this._fadePhase === 'OUT') {
        this.warpElapsed += safeDt;
        const t = Math.min(1, this.warpElapsed / this._fadeOutDur);
        this.warpFade = t * t * (3 - 2 * t);
        this.isWalking = false;

        if (t >= 1) {
          this.cameraX = this.warpTargetX;
          this.targetScrollCamX = this.warpTargetX;
          this.charX = this.warpTargetX + (this.warpEntryFromLeft ? -this.virtualW * 0.5 - 32 : this.virtualW * 0.5 + 32);
          this.charEnterTargetX = this.warpTargetX + this.warpStop.standOffsetX;
          this.charFacing = this.charEnterTargetX >= this.charX ? 1 : -1;
          this._fadePhase = 'IN';
          this.warpElapsed = 0;
        }
      } else {
        this.warpElapsed += safeDt;
        const t = Math.min(1, this.warpElapsed / this._fadeInDur);
        this.warpFade = 1 - (t * t * (3 - 2 * t));

        const diff = this.charEnterTargetX - this.charX;
        const enterSpeed = 196;
        if (Math.abs(diff) <= enterSpeed * safeDt + 1.5) {
          this.charX = this.charEnterTargetX;
          this.charFacing = 1;
          this.isWalking = false;
        } else {
          const step = Math.sign(diff) * enterSpeed * safeDt;
          this.charX += step;
          this.charFacing = Math.sign(diff);
          this.isWalking = true;
          this.walkDist += Math.abs(step);
        }

        if (t >= 1) {
          this.warpFade = 0;
          this.mode = 'CHARACTER_ENTER';
        }
      }
    } else if (this.mode === 'CAMERA_WARP') {
      this.warpFade = Math.max(0, this.warpFade - safeDt * 6);
      this.warpElapsed += safeDt;
      const t = Math.min(1, this.warpElapsed / this.warpDuration);
      const eased = easeInOutCubic(t);
      this.cameraX = this.warpStartX + (this.warpTargetX - this.warpStartX) * eased;
      this.isWalking = false;

      if (t >= 0.88) {
        this.mode = 'CHARACTER_ENTER';
      }
    } else if (this.mode === 'CHARACTER_ENTER') {
      this.warpFade = Math.max(0, this.warpFade - safeDt * 6);
      this.cameraX += (this.warpTargetX - this.cameraX) * Math.min(1, safeDt * 14);

      const diff = this.charEnterTargetX - this.charX;
      const enterSpeed = 196;
      if (Math.abs(diff) <= enterSpeed * safeDt + 1.5) {
        this.charX = this.charEnterTargetX;
        this.charFacing = 1;
        this.isWalking = false;
        this.cameraX = this.warpTargetX;
        this.mode = 'NORMAL';
      } else {
        const step = Math.sign(diff) * enterSpeed * safeDt;
        this.charX += step;
        this.charFacing = Math.sign(diff);
        this.isWalking = true;
        this.walkDist += Math.abs(step);
      }
    } else {
      this.warpFade = Math.max(0, this.warpFade - safeDt * 6);
      const prevCam = this.cameraX;
      this.cameraX += (this.targetScrollCamX - this.cameraX) * Math.min(1, safeDt * 9);
      const camDelta = this.cameraX - prevCam;

      const desiredCharX = this._getDesiredCharX(this.cameraX);
      const prevChar = this.charX;
      this.charX += (desiredCharX - this.charX) * Math.min(1, safeDt * 10.5);
      const charDelta = this.charX - prevChar;

      const motion = Math.abs(camDelta) > Math.abs(charDelta) ? camDelta : charDelta;
      if (Math.abs(motion) > 0.18 || Math.abs(this.targetScrollCamX - this.cameraX) > 1.2) {
        this.isWalking = true;
        if (Math.abs(motion) > 0.05) {
          this.charFacing = motion >= 0 ? 1 : -1;
        }
        this.walkDist += Math.abs(charDelta);
      } else {
        this.isWalking = false;
        if (ringDist(this.cameraX, this._findNearestStop(this.cameraX).x) < 110) {
          this.charFacing = 1;
        }
      }
    }

    // Active stop & shade calculation across circular ring
    const nearest = this._findNearestStop(this.cameraX);
    this.nearestStop = nearest;
    const distToStop = ringDist(this.cameraX, nearest.x);

    let targetShade = 0;
    let nextStopId = null;
    if (this.mode === 'FADE_WARP' && this._fadePhase === 'IN') {
      targetShade = 1;
      nextStopId = nearest.id;
    } else if (this.mode !== 'CAMERA_WARP' && this.mode !== 'FADE_WARP') {
      if (distToStop <= 145) {
        targetShade = 1;
      } else if (distToStop >= 245) {
        targetShade = 0;
      } else {
        targetShade = 1 - (distToStop - 145) / 100;
      }
      if (distToStop < 185) {
        nextStopId = nearest.id;
      }
    }

    this.shade += (targetShade - this.shade) * Math.min(1, safeDt * 9);

    if (nextStopId !== this.activeStopId) {
      this.activeStopId = nextStopId;
      if (this.onStopChange) {
        this.onStopChange(nextStopId ? nearest : null);
      }
    }
  }
}
