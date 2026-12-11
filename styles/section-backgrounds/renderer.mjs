import * as shaders from './shaders.mjs';
import { WaveTrain } from './waves.mjs';
import { settingsFor } from './presets.mjs';
import { createStreamRenderer } from './stream.mjs';
import { lowPower } from '../loader.mjs';

// Particle cross: 0 = center point, 1 = horizontal arm, 2 = vertical arm.
// Each arm reruns the vertex shader per corner, so phones drop the short vertical one.
export const SPRITE_PARTS = lowPower ? [0, 1] : [0, 1, 2];

// Shared renderer. Scene clocks stay live across chapter transitions.
export function createBackgroundRenderer(canvas, options = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL 2 unavailable');
  const state = { ...settingsFor(options.scene ?? 'graphics'), ...options, time: 0, rotationPhase: 0, verticalPhase: 0 };
  const PARTICLE_COUNT = 168000, PARTICLE_CAPACITY = PARTICLE_COUNT * 3;
  const waveTrain = new WaveTrain(state.wavePeriod);
  const waveData = new Float32Array(32 * 4);
  const cameraAt = time => ({ x: Math.sin(time * .07) * 2, z: time * 2.6 + state.cameraTravel });
  let fluid, stream, programs, particleVAO, accumulation, transitionSource, historyValid = false, disposed = false;
  const owned = { textures: new Set(), framebuffers: new Set(), buffers: new Set(), programs: new Set(), vaos: new Set() };
  function createParticles() {
    // Static randomness is generated once, rather than repeated for every sprite vertex.
    const data = new Float32Array(PARTICLE_CAPACITY * 7);
    const hash = x => { const n = Math.sin(x * 127.1) * 43758.5453; return n - Math.floor(n); };
    for (let i = 0; i < PARTICLE_CAPACITY; i++) {
      const dust = hash(i + 32) >= .94, mix = hash(i + 23) ** 7;
      const tint = [.22 + .68 * mix, .62, .75 - .45 * mix];
      if (dust) for (let c = 0; c < 3; c++) tint[c] += ([.55, .67, .82][c] - tint[c]) * .65;
      data.set([(hash(i + 1) - .5) * 95, hash(i + 9) * 100, dust ? 1 + hash(i + 71) * 6 : 0, 100 + hash(i + 47) * 165, ...tint], i * 7);
    }
    const vao = gl.createVertexArray(); owned.vaos.add(vao); gl.bindVertexArray(vao);
    const vertices = gl.createBuffer(); owned.buffers.add(vertices); gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(1, 1);
    const indices = gl.createBuffer(); owned.buffers.add(indices); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 2, 1, 3]), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return vao;
  }

  function program(vertex, fragment) {
    const p = gl.createProgram(); owned.programs.add(p);
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const uniforms = new Map();
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const info = gl.getActiveUniform(p, i);
      uniforms.set(info.name, { type: info.type, location: gl.getUniformLocation(p, info.name) });
    }
    return {
      use(values = {}) {
        gl.useProgram(p);
        for (const [name, value] of Object.entries(values)) {
          const u = uniforms.get(name);
          if (!u) continue;
          if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.location, value);
          else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.location, value);
          else if (u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.location, value);
          else if ([gl.INT, gl.BOOL, gl.SAMPLER_2D].includes(u.type)) gl.uniform1i(u.location, Number(value));
          else gl.uniform1f(u.location, value);
        }
      },
    };
  }

  function target(width, height, linear = false, floating = true) {
    const texture = gl.createTexture(); owned.textures.add(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, floating ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA, floating ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer(); owned.framebuffers.add(framebuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Float framebuffer unavailable');
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, framebuffer, width, height, dispose() { owned.textures.delete(texture); owned.framebuffers.delete(framebuffer); gl.deleteTexture(texture); gl.deleteFramebuffer(framebuffer); } };
  }

  function pair(w, h, linear, floating = true) {
    let front = target(w, h, linear, floating), back = target(w, h, linear, floating);
    return { get front() { return front; }, get back() { return back; }, swap() { [front, back] = [back, front]; }, dispose() { front.dispose(); back.dispose(); } };
  }

  // Phones run a coarser fluid: fewer solver passes, smaller dye, one step a frame.
  const PRESSURE_ITERATIONS = lowPower ? 12 : 22, DYE_SCALE = lowPower ? 2 : 3;

  class Fluid {
    constructor(aspect) {
      this.aspect = aspect;
      this.time = 0;
      this.width = Math.round(128 * Math.min(2.5, Math.max(1, aspect)));
      this.height = Math.round(128 * Math.min(2.5, Math.max(1, 1 / aspect)));
      this.texel = [1 / this.width, 1 / this.height];
      this.velocity = pair(this.width, this.height, true);
      this.dye = pair(this.width * DYE_SCALE, this.height * DYE_SCALE, true);
      this.pressure = pair(this.width, this.height, false);
      this.divergence = target(this.width, this.height);
      this.curl = target(this.width, this.height);
      this.pass(this.dye.front, 6);
      // Warm up a deterministic initial flow without waiting on user input.
      for (let i = 0; i < 90; i++) this.step(1 / 30);
    }

    pass(output, operation, textures = {}, dt = 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, output.framebuffer);
      gl.viewport(0, 0, output.width, output.height);
      const values = { operation, dt, time: this.time, texel: this.texel, fluidDetail: state.fluidDetail ?? 1 };
      // Bind every sampler, including unused ones, to avoid feedback with a previous pass.
      const inputs = { source: this.divergence.texture, velocity: this.divergence.texture, pressure: this.divergence.texture, divergence: this.divergence.texture, curl: this.divergence.texture, ...textures };
      let unit = 0;
      for (const [name, texture] of Object.entries(inputs)) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        values[name] = unit++;
      }
      programs.fluidStep.use(values);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    step(dt) {
      this.time += dt;
      const v = this.velocity, p = this.pressure, d = this.dye;
      this.pass(v.back, 0, { source: v.front.texture, velocity: v.front.texture }, dt); v.swap();
      this.pass(v.back, 1, { source: v.front.texture }, dt); v.swap();
      this.pass(this.curl, 7, { velocity: v.front.texture }, dt);
      this.pass(v.back, 8, { velocity: v.front.texture, curl: this.curl.texture }, dt); v.swap();
      this.pass(this.divergence, 2, { velocity: v.front.texture, source: v.front.texture, pressure: v.front.texture, divergence: v.front.texture, curl: v.front.texture }, dt);
      gl.bindFramebuffer(gl.FRAMEBUFFER, p.front.framebuffer);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      for (let i = 0; i < PRESSURE_ITERATIONS; i++) {
        this.pass(p.back, 3, { pressure: p.front.texture, divergence: this.divergence.texture }, dt); p.swap();
      }
      this.pass(v.back, 4, { velocity: v.front.texture, pressure: p.front.texture }, dt); v.swap();
      this.pass(d.back, 0, { source: d.front.texture, velocity: v.front.texture }, dt); d.swap();
      this.pass(d.back, 5, { source: d.front.texture }, dt); d.swap();
    }

    dispose() { for (const t of [this.velocity, this.dye, this.pressure, this.divergence, this.curl]) t.dispose(); }
  }

  function draw(dt) {
    // The deck shares this canvas with its noise renderer. Restore our VAO.
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    if (state.scene === 'color') {
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Color requires EXT_color_buffer_float');
      fluid ??= new Fluid(canvas.width / canvas.height);
      if (dt > 0) {
        const steps = lowPower ? 1 : Math.ceil(dt / (1 / 60));
        for (let i = 0; i < steps; i++) fluid.step(dt / steps);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const params = { ...state, resolution: [canvas.width, canvas.height], lightTheme: state.light,
      waveCount: waveTrain.writeUniforms(waveData), 'waves[0]': waveData };
    if (state.scene === 'section3') {
      programs.particleSky.use(params); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      particleVAO ??= createParticles(); gl.bindVertexArray(particleVAO);
      const count = Math.round(PARTICLE_COUNT * state.particleDensity);
      for (const spritePart of SPRITE_PARTS) {
        programs.particles.use({ ...params, spritePart });
        if (spritePart === 0) gl.drawArraysInstanced(gl.POINTS, 0, 1, count);
        else gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, count);
      }
      gl.bindVertexArray(null); gl.disable(gl.BLEND);
    } else if (state.scene === 'video') {
      stream ??= createStreamRenderer(gl);
      stream.render(canvas.width, canvas.height, state);
    } else if (['graphics', 'text'].includes(state.scene)) {
      // The noise renderer and a retiring renderer share this canvas and can
      // resize it first, so resize() may skip. Match the history to the canvas.
      if (accumulation && (accumulation.front.width !== canvas.width || accumulation.front.height !== canvas.height)) {
        accumulation.dispose(); accumulation = null; historyValid = false;
      }
      accumulation ??=pair(canvas.width, canvas.height, true, !!gl.getExtension('EXT_color_buffer_float'));
      gl.bindFramebuffer(gl.FRAMEBUFFER, accumulation.back.framebuffer);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, accumulation.front.texture);
      const historyWeight = historyValid ? Math.pow(state.backbufferBlend, dt / state.speed * 60) : 0;
      programs[state.scene].use({ ...params, backbuffer: 0, historyWeight }); gl.drawArrays(gl.TRIANGLES, 0, 3);
      accumulation.swap(); historyValid = true;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, accumulation.front.texture);
      programs.present.use({ source: 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fluid.dye.front.texture);
      programs.color.use({ ...params, dye: 0 }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  function endTransition() {
    if (!transitionSource) return;
    for (const texture of [transitionSource.previous, transitionSource.next]) {
      gl.deleteTexture(texture); owned.textures.delete(texture);
    }
    transitionSource = null;
  }
  function transitionTexture() {
    const texture = gl.createTexture(); owned.textures.add(texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }
  function beginTransition(brightness = 1) {
    endTransition();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);
    const previous = transitionTexture();
    const next = transitionTexture();
    transitionSource = { previous, next, brightness, width: 0, height: 0, previousWidth: 0, previousHeight: 0 };
    updateTransitionSource();
  }
  function updateTransitionSource() {
    if (!transitionSource) return;
    const t = transitionSource;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.previous);
    if (t.previousWidth !== canvas.width || t.previousHeight !== canvas.height) {
      t.previousWidth = canvas.width; t.previousHeight = canvas.height;
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, canvas.width, canvas.height, 0);
    } else {
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, canvas.width, canvas.height);
    }
  }
  function compositeTransition(transition, brightness = 1) {
    if (transition.mix === undefined || transition.mix >= 1) { endTransition(); return; }
    if (!transitionSource) return;
    const t = transitionSource;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.next);
    if (t.width !== canvas.width || t.height !== canvas.height) {
      t.width = canvas.width; t.height = canvas.height;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, t.width, t.height, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
    }
    // GPU-only copy of the live incoming background; no PNG/video/CPU readback.
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, t.width, t.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.previous);
    gl.viewport(0, 0, t.width, t.height);
    // Backgrounds keep the same noise motion/crossfade, without spectral sampling.
    // Draw directly at full canvas resolution; foreground dispersion is independent.
    programs.transition.use({ previous: 0, next: 1, resolution: [t.width, t.height],
      outgoingOnly: transition.outgoingOnly ?? false,
      customTiming: transition.blendAmount !== undefined,
      warpProgress: transition.warpProgress ?? transition.mix, blendAmount: transition.blendAmount ?? 0,
      progress: transition.mix, reverse: transition.reverse, strength: transition.strength, dispersion: 0, previousBrightness: t.brightness, nextBrightness: brightness, clampEdges: true });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  programs = {
    graphics: program(shaders.vertex, shaders.graphics),
    text: program(shaders.vertex, shaders.text),
    color: program(shaders.vertex, shaders.fluidDisplay),
    fluidStep: program(shaders.vertex, shaders.fluidStep),
    particleSky: program(shaders.vertex, shaders.particleSky),
    particles: program(shaders.particleVertex, shaders.particleFragment),
    present: program(shaders.vertex, shaders.present),
    transition: program(shaders.vertex, shaders.fluidCrossfade),
    vignette: program(shaders.vertex, shaders.vignette),
  };

  return {
    canvas,
    applyVignette(amount) {
      if (amount <= 0) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      programs.vignette.use({ amount });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
    },
    startBurst({ emit = true } = {}) {
      waveTrain.reset();
      waveTrain.next = Infinity;
      const origin = cameraAt(state.time);
      if (emit) waveTrain.pulses.push({ ...origin, born: 0, age: 0, radius: 0 });
    },
    finishBurst() {
      // Resume periodic waves after the single entry wave, including interruptions.
      waveTrain.next = waveTrain.elapsed + state.wavePeriod;
    },
    renderEmpty(transition, light = state.light) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const base = light ? state.lightBase : [.006, .013, .025];
      gl.clearColor(...base, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      compositeTransition(transition);
    },
    beginTransition,
    updateTransitionSource,
    endTransition,
    compositeTransition,
    get settings() { return { ...state }; },
    get endingState() {
      return { ...state, waves: waveTrain.pulses.map(p => ({ ...p })) };
    },
    configure(options, { preserveHistory = false } = {}) {
      const sceneChanged = options.scene && options.scene !== state.scene;
      if (sceneChanged) { state.time = 0; state.rotationPhase = 0; state.verticalPhase = 0; waveTrain.reset(); }
      if (options.wavePeriod !== undefined && options.wavePeriod !== state.wavePeriod) waveTrain.setPeriod(options.wavePeriod);
      Object.assign(state, options);
      if (sceneChanged || !preserveHistory) historyValid = false;
    },
    resize(width, height, pixelRatio = 1) {
      const w = Math.max(1, Math.round(width * pixelRatio)), h = Math.max(1, Math.round(height * pixelRatio));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w; canvas.height = h;
      accumulation?.dispose(); accumulation = null; historyValid = false;
      if (fluid && Math.abs(fluid.aspect - w / h) > .05) { fluid.dispose(); fluid = null; }
    },
    render(seconds = 0, transition = {}) {
      if (disposed) return;
      const dt = Math.min(Math.max(seconds, 0), 1 / 15) * state.speed;
      const from = cameraAt(state.time);
      state.time += dt;
      if (state.scene === 'graphics') {
        // Accumulate independently so changing either speed never jumps position.
        state.rotationPhase += dt * .055 * state.rotationSpeed;
        state.verticalPhase += dt * .65 * state.verticalSpeed;
      }
      if (state.scene === 'section3' && seconds > 0) waveTrain.advance(seconds, state.waveSpeed, from, cameraAt(state.time), state.waveWidth);
      draw(dt);
      if (transition.mix !== undefined) compositeTransition(transition);
    },
    dispose({ loseContext = true } = {}) {
      if (disposed) return;
      disposed = true;
      stream?.dispose();
      for (const x of owned.textures) gl.deleteTexture(x);
      for (const x of owned.framebuffers) gl.deleteFramebuffer(x);
      for (const x of owned.buffers) gl.deleteBuffer(x);
      for (const x of owned.programs) gl.deleteProgram(x);
      for (const x of owned.vaos) gl.deleteVertexArray(x);
      // A retiring live source can share its context with the incoming renderer.
      if (loseContext) gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
