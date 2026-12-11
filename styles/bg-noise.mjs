// Rainbow noise BG from the VFX-JS docs (fringes() in vfx-js/packages/docs/src/spheres-bg.ts).
// Renderer only. section-backgrounds.mjs owns the common canvas and animation loop.

export const NOISE_PARAMS = {
  intensity: 0.4,
  darkIntensityScale: 0.5,
  scale: 1,
  // Drift across the screen (x/y).
  speed: 0.02,
  // Change of the pattern itself (z axis of the 3D noise). Docs value = speed * 0.8.
  zSpeed: 0.1,
  chroma: 0.8,
  // Hue rotation in turns per second (0 = off).
  hueSpeed: 0.0,
  resolution: 0.2,
};

const VERT = `#version 300 es
in vec2 pos;
void main() { gl_Position = vec4(pos, 0, 1); }
`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform float time;
uniform float noiseIntensity;
uniform float noiseScale;
uniform float noiseSpeed;
uniform float noiseZSpeed;
uniform float noiseChroma;
uniform float hueSpeed;
uniform float lightTheme;
uniform vec3 lightBackgroundColor;
out vec4 outColor;

// Rotate the color around the gray axis (1, 1, 1). Keeps brightness roughly the same.
vec3 hueRotate(vec3 c, float a) {
    const vec3 k = vec3(.57735);
    float co = cos(a);
    return c * co + cross(k, c) * sin(a) + k * dot(k, c) * (1. - co);
}

// Smooth noise from 4 octaves of turned and warped sine waves.
const mat3 OCTAVE_TURN = mat3(0, .8, .6, -.8, .36, -.48, -.6, -.48, .64);
float cyclicNoise(vec3 p) {
    float n = 0.;
    float amp = 1.;
    for (int i = 0; i < 4; i++) {
        p = OCTAVE_TURN * p;
        p += sin(p.yzx) * .7;
        n += dot(sin(p), cos(p.zxy)) * amp;
        amp = .55;
        p *= 1.7;
    }
    return n / 1.55;
}

// Cheap rainbow: red at 0, blue at 1. Shifted toward blue.
vec3 fakeSpectrum(float x) {
    x = x * .8 + .2;
    return cos((x - vec3(0, .5, 1)) * vec3(.6, 1, .5) * 3.14159265);
}

vec3 fringes(vec2 frag) {
    vec2 q = (frag - resolution * .5) / resolution.y * noiseScale;
    float t = time * noiseSpeed;
    q.y -= t;
    q = vec2(q.x - q.y, q.x + q.y);
    q.x *= 2.;
    q.y -= t * .7;
    float v = cyclicNoise(vec3(q, time * noiseZSpeed));
    float x = clamp(v * .6 + .5 + sin(t) * .2, 0., 1.);
    vec3 color = max(fakeSpectrum(x), 0.) * smoothstep(.7, 0., abs(.5 - x));
    color = mix(vec3(dot(color, vec3(.3, .6, .1))), color, noiseChroma);
    color = max(hueRotate(color, time * hueSpeed * 6.2831853), 0.);
    return color * noiseIntensity;
}

void main() {
    vec3 color = fringes(gl_FragCoord.xy);
    float coverage = clamp(max(color.r, max(color.g, color.b)), 0., 1.);
    color += lightBackgroundColor * (1. - coverage) * lightTheme;
    outColor = vec4(color, 1);
}
`;

/** Shares the persistent background canvas with the section renderer. */
export function createNoiseRenderer(canvas) {
  // The title lens samples this small canvas between background frames.
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) {
    return null;
  }

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
    }
    return s;
  };
  const prog = gl.createProgram();
  for (const shader of [compile(gl.VERTEX_SHADER, VERT), compile(gl.FRAGMENT_SHADER, FRAG)]) {
    gl.attachShader(prog, shader); gl.deleteShader(shader);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  // One triangle that covers the screen.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "pos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = (name) => gl.getUniformLocation(prog, name);
  const uLightBackground = u("lightBackgroundColor");
  const uIntensity = u("noiseIntensity");
  gl.uniform1f(u("noiseScale"), NOISE_PARAMS.scale);
  gl.uniform1f(u("noiseSpeed"), NOISE_PARAMS.speed);
  gl.uniform1f(u("noiseZSpeed"), NOISE_PARAMS.zSpeed);
  gl.uniform1f(u("noiseChroma"), NOISE_PARAMS.chroma);
  gl.uniform1f(u("hueSpeed"), NOISE_PARAMS.hueSpeed);
  const uRes = u("resolution");
  const uTime = u("time");
  const uLight = u("lightTheme");

  return {
    draw(w, h, time, light = false, lightBase = [0, 0, 0], intensityScale = NOISE_PARAMS.darkIntensityScale + (1 - NOISE_PARAMS.darkIntensityScale) * Number(light)) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);
      gl.useProgram(prog);
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, time);
      gl.uniform1f(uIntensity, NOISE_PARAMS.intensity * intensityScale);
      gl.uniform1f(uLight, Number(light));
      gl.uniform3fv(uLightBackground, lightBase);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
    dispose() { gl.deleteBuffer(buffer); gl.deleteVertexArray(vao); gl.deleteProgram(prog); },
  };
}

// Read the CSS color used by both the common background and the title lens.
const colors = new Map();
export function readBackgroundColor(element) {
  const value = getComputedStyle(element).getPropertyValue('--bg').trim() || '#000';
  if (colors.has(value)) return colors.get(value);
  const pixel = document.createElement('canvas'); pixel.width = pixel.height = 1;
  const ctx = pixel.getContext('2d');
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const color = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(x => x / 255);
  colors.set(value, color);
  return color;
}
