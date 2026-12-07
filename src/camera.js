/**
 * Camera projection, Ray-AABB hit-testing, and smooth Lerp camera controller
 * matching @shapeshift-labs/ink-studio CameraLens math.
 */

export const DEFAULT_FOV = (38 * Math.PI) / 180;

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function computeCameraState(cam, width, height) {
  const fov = cam.fov ?? DEFAULT_FOV;
  const aspect = width / height;
  const tanHalf = Math.tan(fov * 0.5);
  const sy = Math.sin(cam.yaw);
  const cy = Math.cos(cam.yaw);
  const sp = Math.sin(cam.pitch);
  const cp = Math.cos(cam.pitch);
  const sign = cp < 0 ? -1 : 1;

  // Match CameraLens.target composition shift
  let framedTarget = cam.target;
  if (cam.composition) {
    const [u, v] = cam.composition;
    const h = cam.dist * tanHalf;
    const compRight = [cy, 0, -sy];
    const compUp = [-sp * sy, cp, -sp * cy];
    const dx = (0.5 - u) * 2 * h * aspect;
    const dy = (v - 0.5) * 2 * h;
    framedTarget = [
      cam.target[0] + compRight[0] * dx + compUp[0] * dy,
      cam.target[1] + compRight[1] * dx + compUp[1] * dy,
      cam.target[2] + compRight[2] * dx + compUp[2] * dy
    ];
  }

  // Match CameraLens.orbitPose
  const back = [cp * sy, sp, cp * cy];
  const right = [sign * cy, 0, -sign * sy];
  const up = cross(back, right);
  const eye = [
    framedTarget[0] + cam.dist * back[0],
    framedTarget[1] + cam.dist * back[1],
    framedTarget[2] + cam.dist * back[2]
  ];

  // Match CameraLens.matrix
  const view = [
    right[0], up[0], back[0], 0,
    right[1], up[1], back[1], 0,
    right[2], up[2], back[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(back, eye), 1
  ];

  const focal = height / (2 * tanHalf);
  return { eye, view, focal, width, height };
}

export function project3DTo2D(point, state) {
  const { view, focal, width, height } = state;
  const [x, y, z] = point;
  const vx = view[0] * x + view[4] * y + view[8] * z + view[12];
  const vy = view[1] * x + view[5] * y + view[9] * z + view[13];
  const depth = -(view[2] * x + view[6] * y + view[10] * z + view[14]);
  if (depth <= 0.1) return { x: -999, y: -999, depth, visible: false };
  const scale = focal / depth;
  return {
    x: width * 0.5 + vx * scale,
    y: height * 0.5 - vy * scale,
    depth,
    visible: true
  };
}

export function screenToRay(canvasX, canvasY, state) {
  const { view, eye, focal, width, height } = state;
  const u = (canvasX - width * 0.5) / focal;
  const v = (height * 0.5 - canvasY) / focal;
  const axial = 1 / Math.hypot(u, v, 1);
  const direction = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const j = i * 4;
    const offset = u * view[j] + v * view[j + 1];
    direction[i] = (offset - view[j + 2]) * axial;
  }
  return { origin: eye, direction };
}

export function intersectRayAABB(origin, dir, aabb) {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (let i = 0; i < 3; i++) {
    const o = origin[i];
    const d = dir[i];
    const minB = aabb.min[i];
    const maxB = aabb.max[i];
    if (Math.abs(d) < 1e-8) {
      if (o < minB || o > maxB) return null;
    } else {
      let t1 = (minB - o) / d;
      let t2 = (maxB - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : tmax;
}

export class CameraController {
  constructor(initialCam) {
    this.base = cloneCam(initialCam);
    this.current = cloneCam(initialCam);
    this.goal = cloneCam(initialCam);
    this.parallax = { yaw: 0, pitch: 0 };
    this.parallaxTarget = { yaw: 0, pitch: 0 };
  }

  setGoal(cam) {
    this.goal = cloneCam({
      fov: this.base.fov ?? DEFAULT_FOV,
      composition: this.base.composition ?? [0.5, 0.5],
      ...cam
    });
  }

  resetToOverview() {
    this.setGoal(this.base);
  }

  setParallax(normX, normY, enabled) {
    if (!enabled) {
      this.parallaxTarget.yaw = 0;
      this.parallaxTarget.pitch = 0;
      return;
    }
    this.parallaxTarget.yaw = normX * 0.045;
    this.parallaxTarget.pitch = normY * 0.025;
  }

  step(dt) {
    const alpha = 1 - Math.exp(-6.5 * Math.min(dt, 0.05));
    const pAlpha = 1 - Math.exp(-6 * Math.min(dt, 0.05));

    let delta = 0;
    for (let i = 0; i < 3; i++) {
      const d = this.goal.target[i] - this.current.target[i];
      delta = Math.max(delta, Math.abs(d));
      this.current.target[i] += d * alpha;
    }
    for (const k of ['dist', 'yaw', 'pitch', 'fov']) {
      const d =
        k === 'yaw'
          ? Math.atan2(Math.sin(this.goal.yaw - this.current.yaw), Math.cos(this.goal.yaw - this.current.yaw))
          : this.goal[k] - this.current[k];
      delta = Math.max(delta, Math.abs(d));
      this.current[k] += d * alpha;
    }
    for (let i = 0; i < 2; i++) {
      const d = this.goal.composition[i] - this.current.composition[i];
      delta = Math.max(delta, Math.abs(d));
      this.current.composition[i] += d * alpha;
    }

    const pyD = this.parallaxTarget.yaw - this.parallax.yaw;
    const ppD = this.parallaxTarget.pitch - this.parallax.pitch;
    this.parallax.yaw += pyD * pAlpha;
    this.parallax.pitch += ppD * pAlpha;
    delta = Math.max(delta, Math.abs(pyD), Math.abs(ppD));

    return delta > 0.0008;
  }

  getRenderCam() {
    return {
      target: this.current.target,
      dist: this.current.dist,
      yaw: this.current.yaw + this.parallax.yaw,
      pitch: this.current.pitch + this.parallax.pitch,
      fov: this.current.fov,
      composition: this.current.composition
    };
  }
}

function cloneCam(cam) {
  return {
    target: [...cam.target],
    dist: cam.dist,
    yaw: cam.yaw,
    pitch: cam.pitch,
    fov: cam.fov ?? DEFAULT_FOV,
    composition: cam.composition ? [...cam.composition] : [0.5, 0.5]
  };
}
