import { createNoiseRenderer, NOISE_PARAMS, readBackgroundColor } from './bg-noise.mjs';
import { throttle } from './loader.mjs';
import { createBackgroundRenderer } from './section-backgrounds/renderer.mjs';
import { SCENE_PRESETS, settingsFor, vignetteFor } from './section-backgrounds/presets.mjs';
import { registerSectionTransitions, connectBackgroundTransition, sectionFadeFrame, chapterMotionFor, chapterMotionFrame, applyChapterDurations } from './section-transitions.mjs';

const liveBackgrounds = new WeakMap();
export function endingStateFor(deck) { return liveBackgrounds.get(deck)?.(); }

// Background selection is inherited until the next directive (or `none`).
export function resolveBackgrounds(slides) {
  let selected = null;
  return slides.map(slide => {
    const value = slide.data.background;
    if (value !== undefined) {
      if (value === 'none') selected = null;
      else if (SCENE_PRESETS[value]) selected = value;
      else throw new Error(`Unknown slide background: ${value}`);
    }
    return selected;
  });
}

// Match Glide: forward uses the destination, backward uses the departing slide.
export function resolveTransitionDuration(slides, from, to) {
  const leaving = slides[from], entering = slides[to];
  if (!leaving || !entering) return 0;
  const back = to < from;
  const transition = back ? (leaving.transitionBack ?? leaving.transition) : entering.transition;
  return transition?.name === 'none' ? 0 : (back ? leaving.durationBack : entering.duration);
}

const backgroundScale = () => Math.min(1, 1600 / innerWidth, 1000 / innerHeight);

export default function sectionBackgrounds(deck) {
  registerSectionTransitions();
  applyChapterDurations(deck.slides);
  const backgrounds = resolveBackgrounds(deck.slides);
  const abort = new AbortController(), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stills = new Map();
  let canvas, noise, renderer, current, target, fade, applied, theme, displayedTheme, previousLive;
  let raf = 0, last = performance.now(), noiseTime = 0, disposed = false;
  liveBackgrounds.set(deck, () => current?.scene === 'section3' ? renderer?.endingState : null);

  function releasePrevious() {
    if (previousLive) renderer?.endTransition();
    previousLive?.renderer?.dispose({ loseContext: false });
    previousLive = null;
  }
  function fullSize() {
    const scale = backgroundScale();
    return [Math.max(1, Math.round(innerWidth * scale)), Math.max(1, Math.round(innerHeight * scale))];
  }
  function configOf(slide) {
    const scene = backgrounds[Number(slide.dataset.index)] ?? 'noise';
    const light = slide.classList.contains('theme-light');
    const lightBase = readBackgroundColor(slide);
    return { scene, light, lightBase, title: !!slide.querySelector('.title-cover') };
  }
  const keyOf = c => `${c.scene}:${c.light}:${c.lightBase}:${c.title}`;
  const themeOf = c => ({ light: Number(c.light && !(c.scene === 'noise' && c.title)), lightBase: c.lightBase });
  const themeKey = c => { const t = themeOf(c); return `${t.light}:${t.lightBase}`; };
  function blendTheme(from, to, t) {
    const light = from.light + (to.light - from.light) * t;
    // Interpolate the actual base contribution, so dark's unused CSS color has no effect.
    const lightBase = to.lightBase.map((v, i) => light > 0
      ? (from.lightBase[i] * from.light * (1 - t) + v * to.light * t) / light : v);
    return { light, lightBase };
  }

  function snapshot(config) {
    const key = keyOf(config);
    if (!stills.has(key)) {
      const source = document.createElement('canvas'); source.width = 960; source.height = 540;
      let draw;
      try {
        if (config.scene === 'noise') {
          draw = createNoiseRenderer(source);
          draw.draw(480, 270, noiseTime, config.light, config.lightBase);
        } else {
          draw = createBackgroundRenderer(source, { ...settingsFor(config.scene), ...config });
          draw.render(0);
          draw.applyVignette(vignetteFor(config.scene, config.light));
        }
        stills.set(key, source.toDataURL());
      } finally {
        draw?.dispose();
        source.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      }
    }
    return stills.get(key);
  }
  function mountPrint(slide) {
    if (slide.querySelector('.ending-cover')) return;
    const config = configOf(slide);
    slide.dataset.backgroundScene = config.scene;
    slide.style.setProperty('--section-background-print', `url("${snapshot(config)}")`);
  }
  function ensureCanvas() {
    if (canvas || deck.print) return;
    canvas = document.createElement('canvas'); canvas.id = 'bg-noise';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.darkIntensityScale = String(NOISE_PARAMS.darkIntensityScale);
    deck.el.prepend(canvas);
    // This canvas is outside the captured stage. It survives every slide mount.
    noise = createNoiseRenderer(canvas);
    deck.el.dataset.backgroundLayer = 'shared';
  }
  function select(config, immediate = false) {
    ensureCanvas();
    if (!canvas) return;
    const fromIndex = Number(canvas.dataset.slideIndex);
    const duration = resolveTransitionDuration(deck.slides, fromIndex, deck.current);
    const hadCurrent = !!current;
    if (!current || immediate || reduced.matches) {
      if (fade?.motion) finishMotion();
      releasePrevious();
      current = target = config; fade = theme = null;
    } else if (target?.scene === config.scene) {
      // A new slide/theme in this section never resets simulation time or fluid state.
      if (!fade && themeKey(target) !== themeKey(config)) {
        theme = { from: displayedTheme ?? themeOf(current), to: themeOf(config), started: performance.now(), duration };
      }
      target = config;
      if (fade) fade.to = config;
      else current = config;
    } else {
      // Interrupted chapter motion must not leak camera/reveal/wave settings.
      if (fade?.motion) finishMotion();
      releasePrevious();
      theme = null;
      target = config;
      fade = { from: current, to: config, toIndex: deck.current, started: performance.now(), progress: 0,
        duration, controlled: false,
        motion: duration > 0 && !current.title ? chapterMotionFor(current.scene, config.scene,
          deck.slides[deck.current].transition?.name, deck.current > fromIndex) : null,
        fromTheme: displayedTheme ?? themeOf(current), entered: false };
      if (fade.motion === 'text_entry') fade.streamEnd = 37 + renderer.settings.time * 7 + 100;
    }
    canvas.dataset.slideIndex = String(deck.current);
    // Keep the live frame and clocks when Next mounts the destination.
    if (!hadCurrent || immediate || reduced.matches) paint(0);
    start();
  }
  function mountAll() {
    if (disposed) return;
    document.querySelectorAll('#glide-print .slide').forEach(mountPrint);
    if (deck.print) return;
    const slide = [...deck.el.querySelectorAll('.slide')].find(s => !s.closest('[data-glide-clone]') && Number(s.dataset.index) === deck.current);
    if (!slide) return;
    const config = configOf(slide);
    slide.dataset.backgroundScene = config.scene;
    select(config);
  }
  function finishMotion() {
    releasePrevious();
    renderer?.endTransition();
    if (current.scene === 'section3') renderer?.finishBurst();
    if (renderer && current.scene !== 'noise') renderer.configure({
      graphicsExit: 0, graphicsReveal: 1, textReveal: 1, textAgitation: 0, cameraTravel: 0,
      textOpacity: settingsFor(current.scene).textOpacity ?? 1,
      streamStart: -Infinity, streamEnd: Infinity, backgroundMix: current.scene === 'video' ? 1 : 0,
      backbufferBlend: settingsFor(current.scene).backbufferBlend,
      waveStrength: settingsFor(current.scene).waveStrength, waveSpeed: settingsFor(current.scene).waveSpeed,
      intensity: settingsFor(current.scene).intensity,
      lightIntensity: settingsFor(current.scene).lightIntensity ?? settingsFor(current.scene).intensity,
    }, { preserveHistory: true });
    applied = null;
  }
  // A CSS filter costs a compositing pass every frame, so drop it at 1.
  function setBrightness(value) {
    canvas.style.filter = value === 1 ? '' : `brightness(${value})`;
  }
  function paintChapter(seconds) {
    const a = fade, f = chapterMotionFrame(a.motion, a.progress);
    if (a.motion === 'graphics_entry' && !f.entered) {
      current = a.from;
      displayedTheme = a.fromTheme;
      noiseTime += seconds;
      noise.draw(...fullSize(), noiseTime, a.fromTheme.light, a.fromTheme.lightBase, 1);
      canvas.dataset.scene = 'noise';
      canvas.dataset.rawNoise = String(a.fromTheme.light === 0);
      const intensity = NOISE_PARAMS.darkIntensityScale + (1 - NOISE_PARAMS.darkIntensityScale) * a.fromTheme.light;
      setBrightness(f.outgoing * intensity);
      applied = null;
      return;
    }
    renderer ??= createBackgroundRenderer(canvas, { ...settingsFor(a.to.scene), ...a.to });
    renderer.resize(...fullSize());
    if (f.entered && !a.entered) {
      renderer.endTransition();
      if (a.motion === 'section3_entry') {
        previousLive = { renderer, theme: a.fromTheme };
        renderer = createBackgroundRenderer(canvas, { ...settingsFor(a.to.scene), ...a.to });
        renderer.beginTransition();
      } else renderer.configure({ ...settingsFor(a.to.scene), ...a.to });
      a.entered = true;
      if (a.to.scene === 'section3') renderer.startBurst({ emit: false });
    }
    current = f.entered ? a.to : a.from;
    const configure = values => renderer.configure(values, { preserveHistory: true });
    if (f.entered) configure({ light: a.to.light, lightBase: a.to.lightBase });
    if (a.motion === 'graphics_entry') {
      configure(f.values); renderer.render(seconds);
    } else if (a.motion === 'video_entry') {
      if (f.entered) configure({ intensity: SCENE_PRESETS.video.intensity * f.brightness,
        lightIntensity: SCENE_PRESETS.video.lightIntensity * f.brightness });
      configure({ ...f.values, light: f.entered ? a.to.light : a.fromTheme.light,
        backgroundFromLight: a.fromTheme.light, backgroundToLight: Number(a.to.light),
        streamStart: f.entered ? 37 : -Infinity,
        backbufferBlend: f.entered ? 0 : (.9 - .6 * Math.min(1, f.t / .2)) * (1 - Math.max(0, (f.exitProgress - .7) / .3)) });
      renderer.render(seconds);
    } else if (a.motion === 'text_entry') {
      configure(f.entered ? { ...f.values, cameraTravel: 0 } : {
        cameraTravel: f.values.cameraTravel, streamEnd: a.streamEnd, light: a.fromTheme.light,
      });
      renderer.render(seconds);
    } else if (!f.entered) {
      if (!a.captured) { renderer.beginTransition(); a.captured = true; }
      renderer.render(seconds); renderer.updateTransitionSource();
      renderer.renderEmpty({ mix: f.exitProgress, warpProgress: f.exitProgress,
        blendAmount: f.exitBlend, reverse: false, strength: 1, outgoingOnly: true }, a.to.light);
    } else {
      if (previousLive) {
        previousLive.renderer.resize(...fullSize());
        previousLive.renderer.render(seconds);
        renderer.updateTransitionSource();
      }
      configure(f.values);
      if (f.waveReady && !a.burstStarted) {
        renderer.startBurst();
        a.burstStarted = true;
      }
      renderer.render(seconds, { mix: f.exitProgress, warpProgress: f.exitProgress,
        blendAmount: f.exitBlend, reverse: false, strength: 1, outgoingOnly: true });
      if (f.exitBlend >= 1) releasePrevious();
    }
    displayedTheme = themeOf(current);
    canvas.dataset.scene = current.scene;
    canvas.dataset.rawNoise = 'false';
    canvas.dataset.lightBackgroundColor = JSON.stringify(current.lightBase);
    // Fade the new backdrop in while the rectangles grow from the bottom.
    setBrightness(a.motion === 'graphics_entry' ? f.backdrop : 1);
    const fromVignette = a.from.scene === 'noise' ? 0 : vignetteFor(a.from.scene, a.fromTheme.light);
    const toVignette = vignetteFor(a.to.scene, a.to.light);
    const vignette = a.motion === 'video_entry'
      ? fromVignette + (toVignette - fromVignette) * f.values.backgroundMix
      : vignetteFor(current.scene, displayedTheme.light);
    renderer.applyVignette(vignette);
    if (a.progress >= 1) { current = target = a.to; finishMotion(); fade = null; }
  }
  function paint(seconds) {
    if (!canvas || !current || deck.el.hasAttribute('data-ending-active')) return;
    if (fade?.motion) { paintChapter(seconds); return; }
    if (previousLive && (!fade || fade.progress >= 1)) releasePrevious();
    if (previousLive) {
      // Both simulations run once in this RAF, sharing the same canvas/context.
      const [width, height] = fullSize();
      if (previousLive.renderer) {
        previousLive.renderer.resize(width, height);
        previousLive.renderer.render(seconds);
      } else {
        noiseTime += seconds;
        noise.draw(width, height, noiseTime, previousLive.theme.light, previousLive.theme.lightBase, 1);
      }
      renderer.updateTransitionSource();
    }
    let brightness = 1, transition = {};
    if (fade) {
      const frame = (fade.frame ?? sectionFadeFrame)(fade.progress);
      transition = frame;
      current = frame.next ? fade.to : fade.from;
      brightness = frame.opacity;
      if (fade.progress >= 1) { current = target = fade.to; fade = null; }
    }
    const config = current;
    if (theme && !fade) {
      const x = theme.duration > 0 ? Math.min(1, (performance.now() - theme.started) / (theme.duration * 1000)) : 1;
      displayedTheme = blendTheme(theme.from, theme.to, x * x * (3 - 2 * x));
      if (x === 1) theme = null;
    } else displayedTheme = themeOf(config);
    const { light, lightBase } = displayedTheme;
    canvas.dataset.scene = config.scene;
    canvas.dataset.rawNoise = String(config.scene === 'noise' && light === 0);
    canvas.dataset.lightBackgroundColor = JSON.stringify(config.lightBase);
    if (config.scene === 'noise') {
      noiseTime += seconds;
      // The title lens samples raw full-intensity noise and applies its own theme.
      const [width, height] = previousLive ? fullSize() : [Math.max(1, Math.round(innerWidth * NOISE_PARAMS.resolution)), Math.max(1, Math.round(innerHeight * NOISE_PARAMS.resolution))];
      noise.draw(width, height, noiseTime, light, lightBase, 1);
      brightness *= NOISE_PARAMS.darkIntensityScale + (1 - NOISE_PARAMS.darkIntensityScale) * light;
      if (transition.mix !== undefined) {
        renderer?.compositeTransition(transition, brightness); brightness = 1;
      } else renderer?.endTransition();
      applied = null;
    } else {
      if (!renderer) renderer = createBackgroundRenderer(canvas, { ...settingsFor(config.scene), ...config });
      const appearanceKey = `${config.scene}:${light}:${lightBase}`;
      if (applied !== appearanceKey) {
        const sceneChanged = renderer.settings.scene !== config.scene;
        renderer.configure(sceneChanged ? { ...settingsFor(config.scene), ...config, light, lightBase } : { light, lightBase }, { preserveHistory: !sceneChanged });
        applied = appearanceKey;
      }
      renderer.resize(innerWidth, innerHeight, backgroundScale());
      renderer.render(seconds, transition);
      renderer.applyVignette(vignetteFor(config.scene, light));
    }
    setBrightness(brightness);
  }
  const skip = throttle();
  function frame(now) {
    raf = 0;
    if (disposed) return;
    // Keep `last`, so the skipped time goes into the next frame's step.
    if (skip(now)) { start(); return; }
    const seconds = Math.min((now - last) / 1000, .1); last = now;
    if (!document.hidden && !document.documentElement.classList.contains('glide-print')) {
      if (fade && !fade.controlled) fade.progress = fade.duration > 0 ? Math.min(1, (now - fade.started) / (fade.duration * 1000)) : 1;
      paint(reduced.matches ? 0 : seconds);
    }
    start();
  }
  function start() { if (!raf && !disposed && canvas && !reduced.matches) raf = requestAnimationFrame(frame); }
  // The section transition supplies its actual progress, including reverse/cancel.
  const disconnect = connectBackgroundTransition((frame = sectionFadeFrame, motion) => {
    const active = fade;
    if (!active) return;
    active.controlled = true;
    if (active.motion === motion && motion) {
      return progress => { if (fade === active) active.progress = progress; };
    }
    if (frame(0).mix !== undefined) {
      releasePrevious();
      previousLive = { renderer: current.scene === 'noise' ? null : renderer, theme: displayedTheme ?? themeOf(current) };
      if (current.scene === 'noise') renderer?.dispose({ loseContext: false });
      renderer = createBackgroundRenderer(canvas, settingsFor(active.to.scene === 'noise' ? 'graphics' : active.to.scene));
      applied = null;
      const brightness = current.scene === 'noise' ? NOISE_PARAMS.darkIntensityScale + (1 - NOISE_PARAMS.darkIntensityScale) * previousLive.theme.light : 1;
      renderer.beginTransition(brightness);
    }
    active.frame = frame;
    return progress => {
      if (fade !== active) return;
      // Only update state here; the background RAF renders it once per frame.
      // This includes progress=1 from end/cancel, so cleanup runs on the next RAF.
      active.progress = progress;
    };
  });
  const refresh = () => { mountAll(); last = performance.now(); start(); };
  deck.el.addEventListener('glide:mount', mountAll, { signal: abort.signal });
  document.addEventListener('load', event => {
    if (event.target.matches?.('link[rel="stylesheet"]')) refresh();
  }, { capture: true, signal: abort.signal });
  document.addEventListener('visibilitychange', () => { last = performance.now(); }, { signal: abort.signal });
  addEventListener('resize', () => paint(0), { signal: abort.signal });
  addEventListener('beforeprint', mountAll, { signal: abort.signal });
  addEventListener('afterprint', refresh, { signal: abort.signal });
  reduced.addEventListener('change', () => {
    if (target) select(target, true);
    last = performance.now(); start();
  }, { signal: abort.signal });
  mountAll();
  return () => {
    disposed = true; abort.abort(); disconnect(); cancelAnimationFrame(raf);
    liveBackgrounds.delete(deck);
    releasePrevious();
    noise?.dispose(); renderer?.dispose();
    if (!renderer) canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas?.remove(); delete deck.el.dataset.backgroundLayer; stills.clear();
  };
}
