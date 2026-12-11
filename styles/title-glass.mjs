import { createNoiseRenderer, NOISE_PARAMS, readBackgroundColor } from './bg-noise.mjs';
import { beginPreparation, lowPower, throttle } from './loader.mjs';

/*
 * Adapted from VFX-JS docs/src/spheres-bg.ts: analytic boundary tracing,
 * refraction/TIR, Schlick Fresnel and rotating studio light bands.
 * https://github.com/fand/vfx-js/blob/main/packages/docs/src/spheres-bg.ts
 * MIT License — Copyright (c) 2020-present The VFX-JS developers
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */

const SPECTRAL_LIB = `
float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

// Asymmetric gaussian used by the CIE fit below.
float lobe(float x, float mu, float s1, float s2) {
    float t = (x - mu) / (x < mu ? s1 : s2);
    return exp(-.5 * t * t);
}

// Linear sRGB response for a wavelength in nm (CIE 1931 fit by Wyman et al.).
vec3 spectrum(float nm) {
    vec3 xyz = vec3(
        1.056 * lobe(nm, 599.8, 37.9, 31.) + .362 * lobe(nm, 442., 16., 26.7) - .065 * lobe(nm, 501.1, 20.4, 26.2),
        .821 * lobe(nm, 568.8, 46.9, 40.5) + .286 * lobe(nm, 530.9, 16.3, 31.1),
        1.217 * lobe(nm, 437., 11.8, 36.) + .681 * lobe(nm, 459., 26., 13.8)
    );
    return mat3(
        3.2406, -.9689, .0557,
        -1.5372, 1.8758, -.204,
        -.4986, .0415, 1.057
    ) * xyz;
}
`;

// Shared by the refracted view and the unwarped background.
const BACKGROUND_LIB = `
uniform bool lightTheme;
uniform float darkBackgroundScale;
uniform vec3 lightBackgroundColor;
vec3 backgroundAt(vec2 q) {
    vec3 color = texture(backgroundNoise, backgroundRegion.xy + q * backgroundRegion.zw).rgb;
    if (lightTheme) {
        // Treat the original noise as premultiplied pigment on a light surface:
        // preserve its hue/intensity instead of washing it out with a white veil.
        float coverage = clamp(max(color.r, max(color.g, color.b)), 0., 1.);
        color += lightBackgroundColor * (1. - coverage);
    } else {
        color *= darkBackgroundScale;
    }
    vec4 pattern = texture(backgroundPattern, q);
    return color * (1. - pattern.a) + pattern.rgb;
}
`;

const spheresShader = `#version 300 es
precision highp float;
in vec2 uv;
uniform vec2 resolution;
uniform vec2 center;
uniform float zoom;
uniform vec3 lensRadii;
uniform vec3 lensCenter;
uniform mat3 lensRotation;
uniform float exposure;
uniform float time;
uniform float dispersion;
uniform float ior;
uniform float blend;
uniform float bandsFront;
uniform float bandWidth;
uniform float bandIntensity;
uniform float spot;
uniform float chroma;
uniform float noise;
uniform float showSpheres;
uniform float noiseIntensity;
uniform float noiseScale;
uniform float noiseSpeed;
uniform float noiseChroma;
uniform sampler2D accum;
uniform sampler2D titleTexture;
uniform sampler2D backgroundNoise;
uniform sampler2D backgroundPattern;
uniform vec4 backgroundRegion;
uniform float titleReady;
out vec4 outColor;

${SPECTRAL_LIB}
${BACKGROUND_LIB}

// Phones take fewer samples; the jitter and accumulation hide the extra noise.
const int DISPERSION_SAMPLES = ${lowPower ? 4 : 8};

// Light bands match the docs.
uniform vec3 bandAxes[4];

// Dark studio lit by 4 rotating light bands and an optional key light.
vec3 env(vec3 d) {
    float c = .02 + .1 * smoothstep(-.2, 1., d.y);
    // The camera sits on +z, so d.z > 0 is the half of each band in front of the scene.
    float front = mix(1., smoothstep(.15, -.15, d.z), bandsFront);
    for (int i = 0; i < 4; i++) {
        c += smoothstep(bandWidth, .0, abs(dot(d, bandAxes[i]))) * bandIntensity * front;
    }
    c += smoothstep(.9, .97, dot(d, normalize(vec3(-.5, .7, .4)))) * 4. * spot;
    return vec3(c);
}

// Smooth noise from 4 octaves of turned and warped sine waves. No hash, so no grain.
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

// Soft rainbow glow along the noise, like light split by glass.
vec3 fringes(vec2 frag) {
    vec2 q = (frag - resolution * .5) / resolution.y * noiseScale;
    float t = time * noiseSpeed;

    // Drift, turn 45 degrees and stretch, so the bands run diagonally.
    q.y -= t;
    q = vec2(q.x - q.y, q.x + q.y);
    q.x *= 2.;
    q.y -= t * .7;

    float v = cyclicNoise(vec3(q, t * .8));
    float x = clamp(v * .6 + .5 + sin(t) * .2, 0., 1.);

    // Fade out toward both ends of the spectrum.
    vec3 color = max(fakeSpectrum(x), 0.) * smoothstep(.7, 0., abs(.5 - x));
    color = mix(vec3(dot(color, vec3(.3, .6, .1))), color, noiseChroma);
    return color * noiseIntensity;
}

// Analytic ellipsoid: |p / radii|² = 1.
const float HIT_EPS = 1e-4;
bool inside(vec3 p) {
    vec3 q = (transpose(lensRotation) * (p - lensCenter)) / lensRadii;
    return dot(q, q) < 1.;
}

// Inverse-scale the ray without normalizing it, preserving world-space t.
// Solve a*t² + 2*b*t + c = 0; the two roots are entry and exit.
float nextSurface(vec3 o, vec3 d, out vec3 n) {
    mat3 inverseRotation = transpose(lensRotation);
    vec3 q = (inverseRotation * (o - lensCenter)) / lensRadii;
    vec3 v = (inverseRotation * d) / lensRadii;
    float a = dot(v, v);
    float b = dot(q, v);
    float c = dot(q, q) - 1.;
    float h = b * b - a * c;
    if (h < 0.) return -1.;
    // Stable quadratic roots avoid subtracting nearly equal numbers.
    float root = -b - (b >= 0. ? sqrt(h) : -sqrt(h));
    float t0 = abs(root) > 1e-8 ? root / a : -b / a;
    float t1 = abs(root) > 1e-8 ? c / root : t0;
    float nearT = min(t0, t1), farT = max(t0, t1);
    float t = nearT > HIT_EPS ? nearT : farT;
    if (t <= HIT_EPS) return -1.;
    // Gradient / inverse-transpose normal; refraction stays in world space.
    n = normalize(lensRotation * ((q + v * t) / lensRadii));
    return t;
}

// Project the outgoing ray onto a title plane behind every orientation of the lens.
vec3 behindLens(vec3 o, vec3 d) {
    vec3 light = env(d);
    const float titleZ = -1.6;
    if (titleReady < .5 || d.z >= -1e-5) return light;
    float t = (titleZ - o.z) / d.z;
    if (t < 0.) return light;
    vec2 p = (o + d * t).xy * 1.6 / (4.2 - titleZ);
    vec2 texUV = center + p * resolution.y * zoom / resolution;
    if (any(lessThan(texUV, vec2(0))) || any(greaterThan(texUV, vec2(1)))) return light;
    vec4 title = texture(titleTexture, texUV);
    vec3 background = backgroundAt(texUV);
    return background * (1. - title.a) + title.rgb;
}

// Follow one wavelength through the lens, including total internal reflection.
vec3 trace(vec3 o, vec3 d, float ior) {
    for (int e = 0; e < 3; e++) {
        bool inGlass = inside(o + d * HIT_EPS);
        vec3 n;
        float t = nextSurface(o, d, n);
        if (t < 0.) return behindLens(o, d);
        o += d * t;
        vec3 facing = inGlass ? -n : n;
        vec3 r = refract(d, facing, inGlass ? ior : 1. / ior);
        d = dot(r, r) > 0. ? r : reflect(d, facing);
    }
    return env(d);
}

vec4 sampleLens(vec2 frag, float jitter) {
    // zoom comes from lensZoom() in JS.
    vec2 p = (frag - resolution * center) / (resolution.y * zoom);
    vec3 ro = vec3(0, 0, 4.2);
    vec3 rd = normalize(vec3(p, -1.6));
    vec3 n;
    float t = showSpheres > .5 ? nextSurface(ro, rd, n) : -1.;

    vec4 current = vec4(0);
    if (t >= 0.) {
        vec3 pos = ro + rd * t;
        float fresnel = .04 + .96 * pow(1. - max(dot(n, -rd), 0.), 5.);
        vec3 reflected = env(reflect(rd, n));
        vec3 c = vec3(0);
        vec3 total = vec3(0);
        for (int i = 0; i < DISPERSION_SAMPLES; i++) {
            float nm = mix(400., 700., (float(i) + jitter) / float(DISPERSION_SAMPLES));
            float um = nm / 1000.;
            float wavelengthIor = ior + dispersion * ior * ((.55 * .55) / (um * um) - 1.);
            // chroma 0 keeps the bend but drops the color, so strong dispersion stays soft.
            vec3 weight = mix(vec3(1), spectrum(nm), chroma);
            vec3 refracted = trace(pos, refract(rd, n, 1. / wavelengthIor), wavelengthIor);
            c += mix(refracted, reflected, fresnel) * weight;
            total += weight;
        }
        current = vec4(max(c / total, 0.) * exposure, 1);
    } else if (noise > .5) {
        // Premultiplied alpha, so the page pattern still shows through the dark parts.
        vec3 c = fringes(frag);
        current = vec4(c, max(c.r, max(c.g, c.b)));
    }

    return current;
}

void main() {
    vec2 frag = uv * resolution;
    // One fixed pixel-center ray; keep wavelength jitter for dispersion.
    vec2 seedPos = gl_FragCoord.xy + fract(time * vec2(61.7, 13.3)) * 100.;
    float jitter = hash(seedPos);
    vec4 current = sampleLens(frag, jitter);
    vec4 previous = texture(accum, uv);
    outColor = mix(previous, current, blend);
}
`;

const outputShader = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D accum;
uniform sampler2D titleTexture;
uniform bool showTitleFront;
uniform bool fullScene;
uniform float exitWarp;
uniform sampler2D backgroundNoise;
uniform sampler2D backgroundPattern;
uniform vec4 backgroundRegion;
uniform sampler2D overlayTexture;
out vec4 outColor;

${BACKGROUND_LIB}

// Adapted from VFX-JS packages/effects/src/_scene3d.ts FRAG_FXAA (MIT),
// based on Timothy Lottes' public-domain compact FXAA. Filter premultiplied
// lens RGBA before compositing the sharp, unrefracted title and background.
float luma(vec4 c) {
    return dot(c.rgb, vec3(0.299, 0.587, 0.114));
}

vec4 antialiasLens(vec2 uv) {
    vec2 texel = 1.0 / vec2(textureSize(accum, 0));
    vec4 m = texture(accum, uv);
    float lNW = luma(texture(accum, uv + texel * vec2(-1.0, -1.0)));
    float lNE = luma(texture(accum, uv + texel * vec2(1.0, -1.0)));
    float lSW = luma(texture(accum, uv + texel * vec2(-1.0, 1.0)));
    float lSE = luma(texture(accum, uv + texel * vec2(1.0, 1.0)));
    float lM = luma(m);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    if (lMax - lMin < max(0.03, lMax * 0.1)) return m;
    vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
    float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
    float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
    dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * texel;
    vec4 a = 0.5 * (texture(accum, uv + dir * (1.0 / 3.0 - 0.5))
        + texture(accum, uv + dir * (2.0 / 3.0 - 0.5)));
    vec4 b = a * 0.5 + 0.25 * (texture(accum, uv - dir * 0.5)
        + texture(accum, uv + dir * 0.5));
    float lB = luma(b);
    return (lB < lMin || lB > lMax) ? a : b;
}

void main() {
    vec4 glass = antialiasLens(uv);
    vec4 title = texture(titleTexture, uv);
    vec4 behind = glass + title * (1. - glass.a);
    vec4 front = title + glass * (1. - title.a);
    outColor = mix(behind, front, showTitleFront ? 1. - exitWarp : 0.);
    if (fullScene) {
        vec3 background = backgroundAt(uv);
        outColor += vec4(background, 1.) * (1. - outColor.a);
    }
    // Subtitle and credit stay flat on top; the exit lens carries them instead.
    vec4 overlay = texture(overlayTexture, uv) * (1. - exitWarp);
    outColor = overlay + outColor * (1. - overlay.a);
}
`;

function normalize([x, y, z]) {
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
}

/** Turn v around axis by angle a (right hand). */
function rotate(axis, a, v) {
    const [x, y, z] = normalize(axis);
    const s = Math.sin(a);
    const c = Math.cos(a);
    const along = (x * v[0] + y * v[1] + z * v[2]) * (1 - c);
    return [
        v[0] * c + (y * v[2] - z * v[1]) * s + x * along,
        v[1] * c + (z * v[0] - x * v[2]) * s + y * along,
        v[2] * c + (x * v[1] - y * v[0]) * s + z * along,
    ];
}

function random(n, seed) {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
}

/** Light band axes. Each band is a great circle; its axis turns around a random axis. */
function bandMotions(seed) {
    return [0, 1, 2, 3].map((i) => {
        const n = i + 30;
        const r = (k) => random(n + k, seed) - 0.5;
        return {
            start: normalize([r(0), r(0.1), r(0.2)]),
            spin: normalize([r(0.3), r(0.4), r(0.5)]),
            speed:
                (0.05 + 0.1 * random(n + 0.6, seed)) *
                (random(n + 0.7, seed) < 0.5 ? -1 : 1),
        };
    });
}


const VERT = `#version 300 es
in vec2 position;
out vec2 uv;
void main() {
  uv = position * .5 + .5;
  gl_Position = vec4(position, 0., 1.);
}
`;

// Material and lighting match docs background.ts / SpheresEffect.
// One thin ellipsoid, with transparent surroundings for the deck background.
const LENS_RADII = [1.1, 1.1, .1]; // Half-width, half-height, half-depth.
// Widest face-on lens on narrow screens, as a fraction of the screen width.
const MAX_LENS_WIDTH = 1.2;
const ROTATION_SPEED = { x: .23, y: .17 }; // Oscillation phase radians per second.
const ROTATION_LIMIT = { x: Math.PI / 2 * 0.6, y: Math.PI / 2 * 0.6 }; // ±20°, ±30°.
const PARAMS = {
  showTitleFront: false,
  ior: 1.033,
  zoom: 1.2, exposure: 1, dispersion: .2, chroma: .7, blend: .15,
  bandsFront: 1, spot: 1, bandWidth: 0.5, bandIntensity: .9,
  showSpheres: 1, noise: 0, noiseIntensity: .2,
  noiseScale: 1, noiseSpeed: .1, noiseChroma: .4,
};
const bands = bandMotions(Math.random() * 100);
const EXIT = { align: 1, turns: 1, expand: 1.5, fade: .7, ior: 3.0, dispersion: 3.0, distance: 1.2, blur: 20 };
// Fade overlaps the final part of expansion; both finish together.
const EXIT_DURATION = EXIT.align + EXIT.expand;
const smooth = value => { const t = Math.max(0, Math.min(1, value)); return t*t*(3-2*t); };
const EXIT_COMPOSITE = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D lens;
uniform sampler2D destination;
uniform float fade;
uniform float scale; // Destination size on screen; 1 = full frame.
uniform float blur; // Blur radius in pixels at a 1280px slide width.
uniform vec2 resolution;
out vec4 outColor;
vec4 sampleDestination(vec2 p) {
  // Mirror at the edges while the destination is slightly smaller than the frame.
  return texture(destination, 1. - abs(mod(p, 2.) - 1.));
}
void main() {
  vec2 p = (uv - .5) / scale + .5;
  vec4 incoming = sampleDestination(p);
  if (blur > .01) {
    vec2 stepUV = blur * (resolution.x / 1280.) / resolution / scale;
    vec4 sum = vec4(0.);
    float total = 0.;
    for (int y = -2; y <= 2; y++) {
      for (int x = -2; x <= 2; x++) {
        vec2 offset = vec2(float(x), float(y));
        float weight = exp(-dot(offset, offset) * .5);
        sum += sampleDestination(p + offset * stepUV * .5) * weight;
        total += weight;
      }
    }
    incoming = sum / total;
  }
  outColor = mix(texture(lens, uv), incoming, fade);
}
`;

function renderer(canvas) {
  const lightTheme = !!canvas.closest(".slide.theme-light");
  const gl = canvas.getContext("webgl2", {
    alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true,
  });
  if (!gl) return null;
  const shaders = [], programs = [], targets = [];
  let buffer, titleTexture, overlayTexture, noiseTexture, patternTexture, fallbackNoise, fallbackCanvas;
  const dispose = () => {
    fallbackNoise?.dispose();
    fallbackCanvas?.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    gl.deleteBuffer(buffer);
    gl.deleteTexture(titleTexture);
    gl.deleteTexture(noiseTexture);
    gl.deleteTexture(patternTexture);
    gl.deleteTexture(overlayTexture);
    for (const { texture, framebuffer } of targets) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(framebuffer);
    }
    programs.forEach(program => gl.deleteProgram(program));
    shaders.forEach(shader => gl.deleteShader(shader));
  };
  function program(fragment) {
    const p = gl.createProgram();
    programs.push(p);
    for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      shaders.push(s);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "position");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  try {
    if (!gl.getExtension("EXT_color_buffer_float")) throw Error("Float render targets unavailable");
    const sphereProgram = program(spheresShader);
    const outputProgram = program(outputShader);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = name => gl.getUniformLocation(sphereProgram, name);
    gl.useProgram(sphereProgram);
    gl.uniform1i(u("lightTheme"), Number(lightTheme));
    const darkBackgroundScale = Number(document.getElementById("bg-noise")?.dataset.darkIntensityScale ?? NOISE_PARAMS.darkIntensityScale);
    let lightBackgroundColor = readBackgroundColor(canvas.closest(".slide"));
    const uLightBackground = u("lightBackgroundColor");
    gl.uniform1f(u("darkBackgroundScale"), darkBackgroundScale);
    for (const [name, value] of Object.entries(PARAMS)) gl.uniform1f(u(name), Number(value));
    gl.uniform2f(u("center"), .5, .5);
    gl.uniform3fv(u("lensRadii"), new Float32Array(LENS_RADII));
    gl.uniform1i(u("accum"), 0);
    gl.uniform1i(u("titleTexture"), 1);
    const titleReady = u("titleReady");
    titleTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, titleTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    function backgroundTexture(unit, name) {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.uniform1i(u(name), unit);
      return texture;
    }
    noiseTexture = backgroundTexture(2, "backgroundNoise");
    patternTexture = backgroundTexture(3, "backgroundPattern");
    overlayTexture = backgroundTexture(4, "overlayTexture"); // Not a sphere uniform; set below.
    const backgroundRegion = u("backgroundRegion");
    gl.uniform4f(backgroundRegion, 0, 0, 1, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(outputProgram);
    gl.uniform1i(gl.getUniformLocation(outputProgram, "lightTheme"), Number(lightTheme));
    gl.uniform1f(gl.getUniformLocation(outputProgram, "darkBackgroundScale"), darkBackgroundScale);
    const outputLightBackground = gl.getUniformLocation(outputProgram, "lightBackgroundColor");
    gl.uniform1i(gl.getUniformLocation(outputProgram, "accum"), 0);
    gl.uniform1i(gl.getUniformLocation(outputProgram, "titleTexture"), 1);
    gl.uniform1i(gl.getUniformLocation(outputProgram, "showTitleFront"), Number(PARAMS.showTitleFront));
    gl.uniform1i(gl.getUniformLocation(outputProgram, "backgroundNoise"), 2);
    gl.uniform1i(gl.getUniformLocation(outputProgram, "backgroundPattern"), 3);
    gl.uniform1i(gl.getUniformLocation(outputProgram, "overlayTexture"), 4);
    const fullScene = gl.getUniformLocation(outputProgram, "fullScene");
    const exitWarp = gl.getUniformLocation(outputProgram, "exitWarp");
    const outputBackgroundRegion = gl.getUniformLocation(outputProgram, "backgroundRegion");
    const backgroundMapping = new Float32Array([0, 0, 1, 1]);
    const lensCenter = u("lensCenter"), indexOfRefraction = u("ior"), blend = u("blend");
    const dispersion = u("dispersion");
    const resolution = u("resolution"), time = u("time"), axes = u("bandAxes[0]");
    const rotation = u("lensRotation"), zoomUniform = u("zoom");
    const rotationMatrix = new Float32Array(9);
    const bandAxes = new Float32Array(12);
    for (let i = 0; i < 2; i++) {
      targets.push({ texture: gl.createTexture(), framebuffer: gl.createFramebuffer() });
    }
    let read = 0, initialized = false, freshTitle = false;
    let bufferWidth = 0, bufferHeight = 0;
    return {
      setPattern(source) {
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, patternTexture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.activeTexture(gl.TEXTURE0);
      },
      setOverlay(source) {
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_2D, overlayTexture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.activeTexture(gl.TEXTURE0);
      },
      setTitle(source) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, titleTexture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.activeTexture(gl.TEXTURE0);
        gl.useProgram(sphereProgram);
        gl.uniform1f(titleReady, 1);
        initialized = false;
        freshTitle = true;
      },
      draw(seconds, still = false, exit = null) {
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h || gl.isContextLost()) return;
        // Trace at the docs' pixelRatio: 1, composite the title at display density.
        const width = Math.max(1, Math.round(w)), height = Math.max(1, Math.round(h));
        const pixelRatio = Math.min(devicePixelRatio, 2);
        const outputWidth = Math.max(1, Math.round(w * pixelRatio));
        const outputHeight = Math.max(1, Math.round(h * pixelRatio));
        if (!initialized || bufferWidth !== width || bufferHeight !== height ||
            canvas.width !== outputWidth || canvas.height !== outputHeight) {
          canvas.width = outputWidth; canvas.height = outputHeight;
          bufferWidth = width; bufferHeight = height;
          gl.viewport(0, 0, width, height);
          for (const target of targets) {
            gl.bindTexture(gl.TEXTURE_2D, target.texture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
            gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
            if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
              throw Error("Incomplete glass accumulation buffer");
            }
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
          }
          initialized = true;
        }
        for (const [i, band] of bands.entries()) {
          bandAxes.set(rotate(band.spin, seconds * band.speed, band.start), i * 3);
        }
        gl.useProgram(sphereProgram);
        gl.viewport(0, 0, width, height);
        let background = document.getElementById("bg-noise");
        // The exit lens moves to <body>, so keep the last slide color there.
        const slide = canvas.closest(".slide");
        if (slide) lightBackgroundColor = readBackgroundColor(slide);
        // Print titles and a retained exit lens cannot sample another section's scene.
        if (!background || background.dataset.rawNoise !== "true" || canvas.closest(PRINT_STAGE)) {
          if (!fallbackNoise) {
            fallbackCanvas = document.createElement("canvas");
            fallbackNoise = createNoiseRenderer(fallbackCanvas);
          }
          fallbackNoise?.draw(480, 270, seconds, false, lightBackgroundColor, 1);
          background = fallbackCanvas;
        }
        gl.uniform3fv(uLightBackground, lightBackgroundColor);
        if (background?.width && background?.height) {
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, noiseTexture);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, background);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.activeTexture(gl.TEXTURE0);
          const scene = canvas.getBoundingClientRect(), bg = background.getBoundingClientRect();
          if (bg.width && bg.height) backgroundMapping.set([
            (scene.left - bg.left) / bg.width, (bg.bottom - scene.bottom) / bg.height,
            scene.width / bg.width, scene.height / bg.height]);
        }
        gl.uniform4fv(backgroundRegion, backgroundMapping);
        // Bounded tilts keep the front normal toward the camera: cos(x)*cos(y) > 0.
        const angleX = exit ? exit.angleX : Math.sin(seconds * ROTATION_SPEED.x) * ROTATION_LIMIT.x;
        const angleY = exit ? exit.angleY : Math.sin(seconds * ROTATION_SPEED.y) * ROTATION_LIMIT.y;
        const sx = Math.sin(angleX), cx = Math.cos(angleX);
        const sy = Math.sin(angleY), cy = Math.cos(angleY);
        // Column-major Ry * Rx: local lens coordinates -> world coordinates.
        rotationMatrix.set([cy, 0, -sy, sy*sx, cx, cy*sx, sy*cx, -sx, cy*cx]);
        gl.uniformMatrix3fv(rotation, false, rotationMatrix);
        gl.uniform2f(resolution, width, height);
        gl.uniform3fv(axes, bandAxes);
        // Move toward the camera, preserving curvature as the lens fills the frame.
        const aspectZoom = lensZoom(width, height);
        gl.uniform1f(zoomUniform, aspectZoom);
        const cornerX = width / height / (2 * aspectZoom * 1.6 * LENS_RADII[0]);
        const cornerY = 1 / (2 * aspectZoom * 1.6 * LENS_RADII[1]);
        const distance = Math.max(LENS_RADII[2] + .15, .8 / Math.hypot(cornerX, cornerY));
        gl.uniform3f(lensCenter, 0, 0, (exit?.grow ?? 0) * Math.max(0, 4.2 - distance));
        gl.uniform1f(indexOfRefraction, PARAMS.ior + (Math.max(PARAMS.ior, EXIT.ior) - PARAMS.ior) * (exit?.grow ?? 0));
        gl.uniform1f(dispersion, PARAMS.dispersion + (EXIT.dispersion - PARAMS.dispersion) * (exit?.grow ?? 0));
        gl.uniform1f(blend, exit ? 1 : PARAMS.blend);
        // Settle the same accumulation shader for print / reduced motion.
        for (let i = 0; i < (!exit && (still || freshTitle) ? 48 : 1); i++) {
          gl.uniform1f(time, seconds + (still || freshTitle ? i / 60 : 0));
          const write = 1 - read;
          gl.bindFramebuffer(gl.FRAMEBUFFER, targets[write].framebuffer);
          gl.bindTexture(gl.TEXTURE_2D, targets[read].texture);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          read = write;
        }
        gl.useProgram(outputProgram);
        gl.uniform3fv(outputLightBackground, lightBackgroundColor);
        gl.uniform1i(fullScene, Number(!!exit || lightTheme));
        gl.uniform1f(exitWarp, exit?.grow ?? 0);
        gl.uniform4fv(outputBackgroundRegion, backgroundMapping);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, outputWidth, outputHeight);
        gl.bindTexture(gl.TEXTURE_2D, targets[read].texture);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        freshTitle = false;
      },
      dispose,
    };
  } catch (error) {
    dispose();
    console.error("Title glass shader:", error);
    return null;
  }
}

// Zoom in more on wide screens so the lens keeps filling them.
// On narrow screens, cap it so the face-on lens is at most MAX_LENS_WIDTH of the width.
function lensZoom(width, height) {
  const zoom = Math.max(PARAMS.zoom, PARAMS.zoom * width / height / 1.6);
  // Lens diameter on screen at zoom 1, in units of the height: camera at z = 4.2, focal 1.6.
  const span = 2 * 1.6 * Math.tan(Math.asin(LENS_RADII[0] / 4.2));
  return Math.min(zoom, MAX_LENS_WIDTH * width / (height * span));
}

// Capture only the CSS background, with resolved colors and tile size; no lens feedback.
async function capturePattern(canvas, signal) {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  const pattern = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
  pattern.style.width = `${width}px`;
  pattern.style.height = `${height}px`;
  pattern.style.background = getComputedStyle(canvas.closest(".slide")).background;
  // The light base and live noise are composed in the shader; capture stripes only.
  if (canvas.closest(".slide.theme-light")) pattern.style.backgroundColor = "transparent";
  const markup = new XMLSerializer().serializeToString(pattern);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  signal.throwIfAborted();
  const ratio = Math.min(devicePixelRatio, 2);
  const result = new OffscreenCanvas(Math.ceil(width * ratio), Math.ceil(height * ratio));
  result.getContext("2d").drawImage(image, 0, 0, result.width, result.height);
  return result;
}

// Capture the actual heading DOM with the same HTML-in-Canvas API as VFX-JS.
// Clone only the heading, so neither the lens nor the English subtitle feeds back.
// mode: "heading" (heading only), "overlay" (subtitle and credit), "all" (exit lens).
async function captureTitle(canvas, heading, signal, mode = "heading") {
  await document.fonts.ready;
  signal.throwIfAborted();
  const scene = canvas.getBoundingClientRect(), box = heading.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, 2);
  const result = new OffscreenCanvas(Math.ceil(canvas.clientWidth * ratio), Math.ceil(canvas.clientHeight * ratio));
  const ctx = result.getContext("2d");
  const scaleX = result.width / scene.width, scaleY = result.height / scene.height;
  const snapshot = document.createElement("canvas");
  const snapshotCtx = snapshot.getContext("2d");
  if (typeof snapshotCtx.drawElementImage === "function" && typeof snapshot.requestPaint === "function") {
    const clone = heading.cloneNode(true);
    const originals = [heading, ...heading.querySelectorAll("*")];
    const copies = [clone, ...clone.querySelectorAll("*")];
    originals.forEach((el, i) => {
      const style = getComputedStyle(el);
      for (const key of style) {
        if (/(-inline-|-block-|^inline-|^block-|^-webkit-)/.test(key)) continue;
        copies[i].style.setProperty(key, style.getPropertyValue(key));
      }
      copies[i].removeAttribute("id");
    });
    if (mode !== "heading") {
      clone.querySelectorAll("canvas").forEach(el => el.remove());
      clone.querySelector(".title-heading").style.opacity = mode === "all" ? "1" : "0";
      clone.querySelectorAll(".title-english, .title-credit").forEach(el => { el.style.opacity = "1"; });
    }
    const style = getComputedStyle(heading);
    Object.assign(clone.style, {
      position: "absolute", left: "0px", top: "0px", margin: "0px", transform: "none",
      width: style.width, height: style.height, opacity: "1", visibility: "visible",
    });
    snapshot.width = Math.ceil(box.width * scaleX);
    snapshot.height = Math.ceil(box.height * scaleY);
    snapshot.style.cssText = `position:fixed;left:0;top:0;opacity:0;pointer-events:none;width:${style.width};height:${style.height}`;
    snapshot.inert = true;
    snapshot.setAttribute("aria-hidden", "true");
    snapshot.setAttribute("data-title-capture-source", "");
    snapshot.setAttribute("layoutsubtree", "");
    snapshot.setAttribute("content", "drawable");
    clone.setAttribute("drawable", "");
    snapshot.append(clone);
    document.body.append(snapshot);
    let timer, abort;
    try {
      await new Promise((resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        timer = setTimeout(() => reject(Error("Title capture timed out")), 1500);
        snapshot.onpaint = () => {
          try {
            snapshotCtx.clearRect(0, 0, snapshot.width, snapshot.height);
            snapshotCtx.drawElementImage(clone, 0, 0, snapshot.width, snapshot.height);
            resolve();
          } catch (error) { reject(error); }
        };
        snapshot.requestPaint();
      });
      signal.throwIfAborted();
      ctx.drawImage(snapshot, (box.left - scene.left) * scaleX, (box.top - scene.top) * scaleY,
        box.width * scaleX, box.height * scaleY);
      return result;
    } catch (error) {
      if (signal.aborted) throw error;
      // Text-only fallback below for browsers without a working native capture.
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      snapshot.onpaint = null;
      snapshot.remove();
    }
  }
  // This heading contains plain text spans. Use their DOM bounds and loaded fonts.
  ctx.scale(result.width / canvas.clientWidth, result.height / canvas.clientHeight);
  const textElements = mode === "all"
    ? heading.querySelectorAll(".title-lead, .title-main, .title-english, .title-credit")
    : mode === "overlay" ? heading.querySelectorAll(".title-english, .title-credit")
    : heading.children;
  for (const span of textElements) {
    const range = document.createRange();
    range.selectNodeContents(span);
    const rect = range.getBoundingClientRect(), style = getComputedStyle(span);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.letterSpacing = style.letterSpacing;
    ctx.fillStyle = style.color;
    ctx.textBaseline = "alphabetic";
    // Vertical title on mobile: canvas text is horizontal, so draw each glyph at its own box.
    if (style.writingMode.startsWith("vertical")) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (span.lang === "en") {
        // Latin runs sideways: draw the whole line turned 90° clockwise.
        ctx.save();
        ctx.translate((rect.left + rect.width / 2 - scene.left) * canvas.clientWidth / scene.width,
          (rect.top + rect.height / 2 - scene.top) * canvas.clientHeight / scene.height);
        ctx.rotate(Math.PI / 2);
        ctx.fillText(span.textContent, 0, 0);
        ctx.restore();
        ctx.textAlign = "start";
        continue;
      }
      ctx.letterSpacing = "0px";
      const text = span.firstChild;
      for (let i = 0; i < text.length; i++) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        // In vertical-rl the box also holds the letter spacing after the glyph.
        const size = parseFloat(style.fontSize);
        ctx.fillText(text.data[i],
          (r.left + r.width / 2 - scene.left) * canvas.clientWidth / scene.width,
          (r.top + size / 2 - scene.top) * canvas.clientHeight / scene.height);
      }
      ctx.textAlign = "start";
      continue;
    }
    const metrics = ctx.measureText(span.textContent);
    const x = (rect.left - scene.left) * canvas.clientWidth / scene.width;
    const y = (rect.top - scene.top) * canvas.clientHeight / scene.height;
    const height = rect.height * canvas.clientHeight / scene.height;
    const ascent = metrics.fontBoundingBoxAscent, descent = metrics.fontBoundingBoxDescent;
    ctx.fillText(span.textContent, x, y + (height - ascent - descent) / 2 + ascent);
  }
  return result;
}

// Hidden print-size copy of the title. Cmd+P snapshots the page right after
// beforeprint, before the async title capture can finish, so we keep a still ready.
const PRINT_STAGE = "[data-title-print-stage]";
const STILL = `#glide-print, ${PRINT_STAGE}`;

function copyCanvas(source) {
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  copy.getContext("2d").drawImage(source, 0, 0);
  return copy;
}

// Glide calls this once per deck and invokes its cleanup on reload/destruction.
export default function titleGlass(deck) {
  const active = new Map();
  let stage = null, still = null, stageTimer = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const start = performance.now();
  const now = () => (performance.now() - start) / 1000;
  function mount(canvas) {
    if (active.has(canvas)) return;
    // Size the canvas from layout only. Before the deck CSS applies, its size
    // would follow canvas.width, which draw() sets from its size: a resize loop.
    canvas.style.contain = "size";
    let render = renderer(canvas);
    if (!render) {
      // No WebGL: the DOM title stays visible, so print need not wait for it.
      canvas.closest(".title-cover").dataset.titleReady = "fallback";
      return;
    }
    let raf = 0, lastSeconds = 0;
    let retained = false;
    const lifetime = new AbortController();
    let disposed = false, captureFrame = 0, captureController, finishPreparation;
    const cover = canvas.closest(".title-cover");
    const heading = cover.querySelector(".title-heading");
    const section = canvas.closest(".slide");
    const isPrint = !!canvas.closest(STILL);
    const staged = !!canvas.closest(PRINT_STAGE);
    const skip = throttle();
    function frame(time) {
      raf = 0;
      if (!canvas.isConnected) { cleanup(); return; }
      if (document.hidden) return;
      // resume() calls frame() without a time: always draw then.
      if (time !== undefined && !reduced.matches && !isPrint && skip(time)) { raf = requestAnimationFrame(frame); return; }
      lastSeconds = reduced.matches || isPrint ? 0 : now();
      render?.draw(lastSeconds, reduced.matches || isPrint);
      if (!reduced.matches && !isPrint) raf = requestAnimationFrame(frame);
    }
    function resume() {
      cancelAnimationFrame(raf);
      frame();
    }
    function requestTitle() {
      cover.dataset.titleReady = 'pending';
      captureController?.abort();
      cancelAnimationFrame(captureFrame);
      finishPreparation?.();
      // The stage is never on screen, so the loader must not wait for it.
      const prepared = staged ? () => {} : beginPreparation(deck);
      finishPreparation = prepared;
      captureFrame = requestAnimationFrame(async () => {
        // Not laid out yet: the ResizeObserver asks again once it has a size.
        if (!canvas.clientWidth || !canvas.clientHeight) { prepared(); return; }
        const controller = new AbortController();
        captureController = controller;
        try {
          // Glide's HTML-in-Canvas stage draws this canvas over the DOM text,
          // so the canvas draws the subtitle and credit itself.
          const [source, overlay, pattern] = await Promise.all([
            captureTitle(canvas, heading, controller.signal),
            captureTitle(canvas, cover, controller.signal, "overlay"),
            capturePattern(canvas, controller.signal),
          ]);
          if (disposed || controller.signal.aborted) return;
          render?.setPattern(pattern);
          render?.setOverlay(overlay);
          render?.setTitle(source);
          resume();
          // Copy in the same task: the WebGL drawing buffer is cleared after it.
          if (staged) still = copyCanvas(canvas);
          cover.setAttribute("data-title-captured", "");
          cover.dataset.titleReady = 'ready';
        } catch (error) {
          if (!controller.signal.aborted) {
            cover.dataset.titleReady = 'fallback';
            console.warn("Title capture:", error);
          }
        } finally {
          prepared();
        }
      });
    }
    const resize = new ResizeObserver(() => { resume(); requestTitle(); });
    resize.observe(canvas);
    resize.observe(heading);
    const mutations = new MutationObserver(requestTitle);
    mutations.observe(heading, { subtree: true, childList: true, characterData: true, attributes: true });
    document.fonts.addEventListener("loadingdone", requestTitle);
    function lost(event) { event.preventDefault(); cancelAnimationFrame(raf); }
    function restored() {
      render?.dispose(); render = renderer(canvas);
      cover.removeAttribute("data-title-captured");
      if (render) { resume(); requestTitle(); }
    }
    async function prepareExit() {
      let source;
      try {
        source = await captureTitle(canvas, cover, lifetime.signal, "all");
      } catch (error) {
        if (!lifetime.signal.aborted) console.warn("Title transition capture:", error);
        return null;
      }
      if (disposed) return null;
      let startSeconds, startX, startY, finished = false;
      return {
        canvas,
        start() {
          if (disposed || retained) return false;
          retained = true;
          cancelAnimationFrame(raf);
          cancelAnimationFrame(captureFrame);
          captureController?.abort();
          resize.disconnect();
          mutations.disconnect();
          startSeconds = lastSeconds;
          startX = Math.sin(startSeconds * ROTATION_SPEED.x) * ROTATION_LIMIT.x;
          startY = Math.sin(startSeconds * ROTATION_SPEED.y) * ROTATION_LIMIT.y;
          // Glide has already snapshotted the old slide. Keep this renderer alive
          // off-screen while Glide mounts the next slide and owns the transition.
          const rect = canvas.getBoundingClientRect();
          canvas.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;opacity:0;pointer-events:none`;
          canvas.dataset.titleExit = "";
          document.body.append(canvas);
          render.setTitle(source);
          return true;
        },
        draw(elapsed) {
          if (finished) return;
          const t = Math.max(0, Math.min(1, elapsed / EXIT.align));
          const align = 1 - (1 - t) ** 3; // Cubic ease-out; finish facing the camera.
          const grow = smooth((elapsed - EXIT.align) / EXIT.expand);
          render.draw(startSeconds + elapsed, false, {
            angleX: startX * (1 - align),
            angleY: startY * (1 - align) + EXIT.turns * Math.PI * 2 * align,
            grow,
          });
        },
        finish() {
          if (finished || !retained) return;
          finished = true;
          retained = false;
          render.dispose();
          canvas.remove();
        },
      };
    }
    function cleanup() {
      disposed = true;
      lifetime.abort();
      captureController?.abort();
      cancelAnimationFrame(captureFrame);
      finishPreparation?.();
      mutations.disconnect();
      document.fonts.removeEventListener("loadingdone", requestTitle);
      cover.removeAttribute("data-title-captured");
      cancelAnimationFrame(raf);
      resize.disconnect();
      document.removeEventListener("visibilitychange", resume);
      reduced.removeEventListener("change", resume);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      section?.removeEventListener("glide:unmount", cleanup);
      if (!retained) render?.dispose();
      active.delete(canvas);
    }
    active.set(canvas, { cleanup, prepareExit });
    section?.addEventListener("glide:unmount", cleanup, { once: true });
    document.addEventListener("visibilitychange", resume);
    reduced.addEventListener("change", resume);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    resume();
    requestTitle();
  }
  function mountAll() {
    document.querySelectorAll(".title-cover canvas.title-backdrop").forEach(canvas => {
      if (canvas.closest("[data-glide-clone]")) return;
      // In the browser, print clones get the prepared still on beforeprint.
      if (!deck.print && canvas.closest("#glide-print")) return;
      mount(canvas);
    });
  }
  // Build the title section from the deck source, so the still exists even
  // when the deck opens on another slide and the title never mounts.
  function buildTitleSlide() {
    const s = deck.slides.find(s => s.html.includes("title-cover"));
    if (!s) return null;
    const theme = s.theme ?? deck.meta?.theme ?? window.Glide?.DEFAULT_THEME;
    const section = document.createElement("section");
    section.className = `slide layout-${s.layout} theme-${theme}`;
    section.dataset.index = String(s.index);
    section.innerHTML = s.html;
    return section.querySelector(".title-cover canvas.title-backdrop") ? section : null;
  }
  // Build the stage once, after the visible title has had its turn on the GPU.
  function scheduleStage() {
    if (deck.print || stage || stageTimer) return;
    stageTimer = requestIdleCallback(() => {
      stageTimer = 0;
      if (stage) return;
      const copy = buildTitleSlide();
      if (!copy) return;
      const { width, height } = deck.meta?.printSize ?? { width: 1280, height: 720 };
      stage = document.createElement("div");
      stage.setAttribute("data-title-print-stage", "");
      stage.setAttribute("aria-hidden", "true");
      stage.inert = true;
      stage.style.cssText = `position:fixed;left:0;top:0;width:${width}px;height:${height}px;opacity:0;pointer-events:none;z-index:-1;overflow:hidden;contain:strict`;
      copy.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
      // Same root font size as Glide's print page, for the rem-based credit.
      const rem = Math.min(width * 0.022, height * 0.039);
      copy.style.cssText = `position:absolute;inset:0;width:100%;height:100%;transform:none;opacity:1;visibility:visible;--foot-size:${0.45 * rem}px`;
      stage.append(copy);
      document.body.append(stage);
      mount(copy.querySelector("canvas.title-backdrop"));
    }, { timeout: 3000 });
  }
  // Tell the print shell (loader-bootstrap.html) that `glide pdf` may print:
  // every print title has finished its async capture.
  function signalPrintReady() {
    const root = document.documentElement;
    const sync = () => {
      const done = [...document.querySelectorAll("#glide-print .title-cover")].every(cover =>
        cover.dataset.titleReady === "ready" || cover.dataset.titleReady === "fallback");
      if (done && root.dataset.titlePrintReady !== "1") root.dataset.titlePrintReady = "1";
      else if (!done && root.dataset.titlePrintReady !== undefined) delete root.dataset.titlePrintReady;
    };
    const observer = new MutationObserver(sync);
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ["data-title-ready"] });
    sync();
    return observer;
  }
  function printTitles() {
    if (deck.print) return;
    document.querySelectorAll("#glide-print .title-cover canvas.title-backdrop").forEach(canvas => {
      if (!still) { mount(canvas); return; } // Not ready yet: best effort.
      canvas.width = still.width;
      canvas.height = still.height;
      canvas.getContext("2d")?.drawImage(still, 0, 0);
      canvas.closest(".title-cover").setAttribute("data-title-captured", "");
    });
  }
  function clearPrint() {
    for (const [canvas, entry] of active) if (!canvas.isConnected || canvas.closest("#glide-print")) entry.cleanup();
  }
  // Use Glide's transition registry so its navigation, cancellation and other
  // slide transitions keep their normal behavior. Only slide 2 opts into this.
  window.Glide?.registerTransition({
    name: "title_lens",
    async load() {
      const entry = [...active.entries()].find(([canvas]) => canvas.isConnected && !canvas.closest(STILL));
      const handoff = !reduced.matches && entry ? await entry[1].prepareExit() : null;
      return class TitleLensTransition {
        name = "title_lens";
        ease = "linear";
        init(ctx) {
          this.texture = handoff ? ctx.wrapTexture(handoff.canvas, { autoUpdate: false }) : null;
        }
        start(run) { this.active = !run.reverse && !!handoff?.start(); }
        render(ctx) {
          if (ctx.holding) { ctx.blit(ctx.from); return; }
          let fade = ctx.progress.t;
          let zoom = ctx.progress.t;
          let source = ctx.from;
          if (this.active && this.texture) {
            const elapsed = ctx.progress.x * EXIT_DURATION;
            handoff.draw(elapsed);
            this.texture.update();
            source = this.texture;
            fade = smooth((elapsed - (EXIT_DURATION - EXIT.fade)) / EXIT.fade);
            zoom = smooth((elapsed - EXIT.align) / EXIT.expand);
          }
          // A gentle push-in, sharpening as the destination fades into view.
          const scale = this.active ? 1 / (EXIT.distance + (1 - EXIT.distance) * zoom) : 1;
          const blur = this.active ? EXIT.blur * (1 - fade) : 0;
          ctx.draw({ frag: EXIT_COMPOSITE, uniforms: {
            lens: source, destination: ctx.src, fade, scale, blur,
            resolution: [ctx.src.width, ctx.src.height],
          } });
        }
        end() { handoff?.finish(); this.active = false; }
        dispose() { this.end(); this.texture?.dispose(); }
      };
    },
  });
  deck.el.addEventListener("glide:mount", mountAll);
  window.addEventListener("beforeprint", printTitles);
  window.addEventListener("afterprint", clearPrint);
  mountAll();
  scheduleStage();
  const printReady = deck.print ? signalPrintReady() : null;
  return () => {
    printReady?.disconnect();
    deck.el.removeEventListener("glide:mount", mountAll);
    window.removeEventListener("beforeprint", printTitles);
    window.removeEventListener("afterprint", clearPrint);
    cancelIdleCallback(stageTimer);
    for (const entry of active.values()) entry.cleanup();
    stage?.remove();
    stage = still = null;
  };
}
