const MAX_LIGHTS = 16;

const VERT_SRC = `#version 300 es
precision highp float;

const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);

out vec2 vUv;

void main() {
  vec2 p = POS[gl_VertexID];
  vUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAlbedo;
uniform sampler2D uNormal;
uniform sampler2D uMaterial;

uniform vec2 uResolution;
uniform vec4 uAmbientTint;
uniform float uTime;

uniform int uLightCount;
uniform vec3 uLightPos[${MAX_LIGHTS}];
uniform vec3 uLightColor[${MAX_LIGHTS}];
uniform vec3 uLightParams[${MAX_LIGHTS}]; // x=radius, y=intensity, z=specScale

void main() {
  vec3 albedo = texture(uAlbedo, vUv).rgb;
  vec3 nRaw = texture(uNormal, vUv).rgb;
  vec3 mat = texture(uMaterial, vUv).rgb;

  // Tangent-space normal (+X right, +Y up, +Z out toward viewer)
  vec3 N = normalize(nRaw * 2.0 - 1.0);
  float surfaceMask = mat.r; // 0 = night sky, 1 = solid ruins/trees/ground
  float gloss = mat.g;
  float emissive = mat.b;

  vec2 fragPx = vUv * uResolution;

  // Rich base illumination keeping the hand-painted night palette intact
  vec3 ambientColor = mix(vec3(1.0), uAmbientTint.rgb, clamp(uAmbientTint.a * 1.15, 0.0, 0.45));
  float ambientLevel = mix(0.95, 0.72, surfaceMask);
  vec3 lit = albedo * ambientColor * ambientLevel;

  // Subtle upper-left nocturnal moonlight rim so unlit stonework retains crisp 3D depth
  vec3 moonDir = normalize(vec3(-0.48, 0.62, 0.62));
  float moonNdl = max(dot(N, moonDir), 0.0);
  lit += albedo * vec3(0.46, 0.62, 0.92) * (0.14 + 0.24 * moonNdl) * surfaceMask;

  // Dynamic 3D point lights (hero handheld lantern + flickering fires + station lamps)
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 accumDiff = vec3(0.0);
  vec3 accumSpec = vec3(0.0);

  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec3 lPos = uLightPos[i];
    vec3 lCol = uLightColor[i];
    vec3 lPar = uLightParams[i];
    float radius = max(12.0, lPar.x);
    float intensity = lPar.y;
    float specScale = lPar.z;

    // Delta in virtual pixels; flip Y so +Y is upward in tangent normal space
    vec3 toLight = vec3(lPos.x - fragPx.x, fragPx.y - lPos.y, lPos.z);
    float dist = length(toLight);
    if (dist > radius) continue;

    vec3 L = toLight / max(dist, 0.001);
    float t = dist / radius;
    float att = pow(max(0.0, 1.0 - t), 1.65);

    // Wrapped Lambertian diffuse for smooth painterly pixel-art falloff
    float ndl = max(0.0, (dot(N, L) + 0.22) / 1.22);
    accumDiff += lCol * ndl * att * intensity;

    // Blinn-Phong specular grazing highlights on brass, crystals & damp cobblestone
    if (gloss > 0.14) {
      vec3 H = normalize(L + viewDir);
      float shininess = mix(10.0, 44.0, gloss);
      float spec = pow(max(dot(N, H), 0.0), shininess);
      accumSpec += lCol * spec * gloss * att * intensity * 0.48 * specScale;
    }
  }

  // Mask dynamic surface light strictly away from the deep starry night sky
  lit += albedo * accumDiff * 1.15 * surfaceMask;
  lit += accumSpec * surfaceMask;

  // Keep emissive cores (lantern flames, fire, glowing runes, stars) crisp without washing out
  lit = mix(lit, max(lit, albedo * 1.18), emissive * 0.85);

  // Gentle depth mist right along the far horizon behind the stone arches (y=115..195)
  float horizonBand = exp(-pow((vUv.y - 0.56) / 0.16, 2.0));
  vec3 mistCol = mix(vec3(0.08, 0.12, 0.24), uAmbientTint.rgb * 0.55, 0.35);
  lit = mix(lit, mistCol, horizonBand * (1.0 - surfaceMask) * 0.12);

  // Soft shoulder tone curve to preserve painterly warmth and prevent white clipping
  lit = lit / (vec3(1.0) + max(lit - vec3(0.82), vec3(0.0)) * 0.65);
  fragColor = vec4(clamp(lit, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`HD-2D shader compile error: ${info}`);
  }
  return shader;
}

function createNearestTexture(gl) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export class Hd2dRelighter {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.program = null;
    this.vao = null;
    this.ready = false;
    this._texW = 0;
    this._texH = 0;
    this._lightPosBuf = new Float32Array(MAX_LIGHTS * 3);
    this._lightColBuf = new Float32Array(MAX_LIGHTS * 3);
    this._lightParBuf = new Float32Array(MAX_LIGHTS * 3);
    this._init();
  }

  _init() {
    let gl = null;
    try {
      gl = this.canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      });
    } catch {
      gl = null;
    }
    if (!gl) return;

    try {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      const program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error(`HD-2D program link error: ${info}`);
      }

      this.gl = gl;
      this.program = program;
      this.vao = gl.createVertexArray();

      this.texAlbedo = createNearestTexture(gl);
      this.texNormal = createNearestTexture(gl);
      this.texMaterial = createNearestTexture(gl);

      this.u = {
        albedo: gl.getUniformLocation(program, 'uAlbedo'),
        normal: gl.getUniformLocation(program, 'uNormal'),
        material: gl.getUniformLocation(program, 'uMaterial'),
        resolution: gl.getUniformLocation(program, 'uResolution'),
        ambientTint: gl.getUniformLocation(program, 'uAmbientTint'),
        time: gl.getUniformLocation(program, 'uTime'),
        lightCount: gl.getUniformLocation(program, 'uLightCount'),
        lightPos: gl.getUniformLocation(program, 'uLightPos[0]'),
        lightColor: gl.getUniformLocation(program, 'uLightColor[0]'),
        lightParams: gl.getUniformLocation(program, 'uLightParams[0]')
      };

      gl.useProgram(program);
      gl.uniform1i(this.u.albedo, 0);
      gl.uniform1i(this.u.normal, 1);
      gl.uniform1i(this.u.material, 2);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

      this.ready = true;
    } catch (err) {
      console.warn('[Hd2dRelighter] Falling back to 2D canvas:', err);
      this.gl = null;
      this.ready = false;
    }
  }

  resize(width, height) {
    if (!this.ready) return;
    this.gl.viewport(0, 0, width, height);
  }

  render({ albedoCanvas, normalCanvas, matCanvas, lights, ambientTint, timeSec }) {
    if (!this.ready) return false;
    const gl = this.gl;
    const w = albedoCanvas.width;
    const h = albedoCanvas.height;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    const needsAlloc = (w !== this._texW || h !== this._texH);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texAlbedo);
    if (needsAlloc) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, albedoCanvas);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, albedoCanvas);
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texNormal);
    if (needsAlloc) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, normalCanvas);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, normalCanvas);
    }

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.texMaterial);
    if (needsAlloc) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, matCanvas);
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, matCanvas);
    }

    if (needsAlloc) {
      this._texW = w;
      this._texH = h;
    }

    gl.uniform2f(this.u.resolution, w, h);
    gl.uniform4f(
      this.u.ambientTint,
      (ambientTint[0] ?? 18) / 255,
      (ambientTint[1] ?? 22) / 255,
      (ambientTint[2] ?? 46) / 255,
      ambientTint[3] ?? 0.08
    );
    gl.uniform1f(this.u.time, timeSec);

    const count = Math.min(MAX_LIGHTS, lights.length);
    for (let i = 0; i < count; i++) {
      const l = lights[i];
      const o = i * 3;
      this._lightPosBuf[o] = l.x;
      this._lightPosBuf[o + 1] = l.y;
      this._lightPosBuf[o + 2] = l.z ?? 24;

      this._lightColBuf[o] = l.r;
      this._lightColBuf[o + 1] = l.g;
      this._lightColBuf[o + 2] = l.b;

      this._lightParBuf[o] = l.radius;
      this._lightParBuf[o + 1] = l.intensity;
      this._lightParBuf[o + 2] = l.specScale ?? 1.0;
    }

    gl.uniform1i(this.u.lightCount, count);
    gl.uniform3fv(this.u.lightPos, this._lightPosBuf);
    gl.uniform3fv(this.u.lightColor, this._lightColBuf);
    gl.uniform3fv(this.u.lightParams, this._lightParBuf);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
}
