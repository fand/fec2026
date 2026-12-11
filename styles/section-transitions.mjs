import { fluidCrossfade } from './section-backgrounds/shaders.mjs';
import { SCENE_PRESETS } from './section-backgrounds/presets.mjs';

// Foreground transitions and the persistent background share one timing envelope.
// Add transition classes here; background rendering stays independent of slide capture.
export function sectionFadeFrame(progress) {
  const next = progress >= .5;
  const x = Math.max(0, Math.min(1, next ? progress * 2 - 1 : 1 - progress * 2));
  return { next, opacity: x * x * (3 - 2 * x) };
}
let connect;
export function connectBackgroundTransition(callback) {
  connect = callback;
  return () => { if (connect === callback) connect = null; };
}
const FADE = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D previous, next;
uniform float progress;
out vec4 outColor;
void main() {
  outColor = progress < .5
    ? texture(previous, uv) * (1. - smoothstep(0., .5, progress))
    : texture(next, uv) * smoothstep(.5, 1., progress);
}`;

export class SectionFade {
  name = 'section_fade';
  ease = 'linear';
  start() { this.connected = false; this.background = null; }
  render(ctx) {
    if (ctx.holding) { ctx.blit(ctx.from); return; }
    // Glide calls start before mounting the destination. Connect after mount.
    if (!this.connected) { this.background = connect?.(); this.connected = true; }
    this.background?.(ctx.progress.x);
    ctx.draw({ frag: FADE, uniforms: { previous: ctx.from, next: ctx.src, progress: ctx.progress.t } });
  }
  end() { this.background?.(1); this.background = null; }
  dispose() { this.end(); }
}
// Both slides travel in the same fixed noise direction throughout the crossfade.
export const COLOR_REVEAL = { strength: 1, dispersion: .8 };
export function colorTimingFrame(progress, reverse = false, params = CHAPTER_PARAMS.color_reveal) {
  const t = (reverse ? 1 - clamp(progress) : clamp(progress)) * chapterDuration(params);
  return {
    warpProgress: phase(t, params.exit + params.enter),
    backgroundBlend: smooth(phase(t - params.exit, params.backgroundFade)),
    textBlend: smooth(phase(t - (params.exit + params.textDelay), params.textFade)),
  };
}
export function colorRevealFrame(progress, reverse = false) {
  const timing = colorTimingFrame(progress, reverse);
  return { next: true, opacity: 1, mix: progress, reverse, ...COLOR_REVEAL,
    warpProgress: timing.warpProgress, blendAmount: timing.backgroundBlend };
}
export class ColorReveal extends SectionFade {
  name = 'color_reveal';
  render(ctx) {
    if (ctx.holding) { ctx.blit(ctx.from); return; }
    if (!this.connected) {
      this.background = connect?.(p => colorRevealFrame(p, ctx.reverse));
      this.connected = true;
    }
    this.background?.(ctx.progress.x);
    const timing = colorTimingFrame(ctx.progress.x, ctx.reverse);
    ctx.draw({ frag: fluidCrossfade, uniforms: {
      previous: ctx.from, next: ctx.src, previousBrightness: 1, nextBrightness: 1, clampEdges: false, reverse: ctx.reverse, outgoingOnly: false,
      resolution: [ctx.src.width, ctx.src.height], progress: ctx.progress.t,
      customTiming: true, warpProgress: timing.warpProgress, blendAmount: timing.textBlend,
      ...COLOR_REVEAL,
    } });
  }
}
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const phase = (elapsed, duration) => duration > 0 ? clamp(elapsed / duration) : Number(elapsed >= 0);

// Seconds. textDelay and waveDelay start when the incoming background begins.
// Total duration covers the background, text, and the Sec3 entry wave.
export const CHAPTER_PARAMS = {
  graphics_entry: { exit: .4, enter: 1.3, textDelay: 1.3, textFade: .8, backFade: .8, backdropFade: .4 },
  video_entry: { exit: 1.3, enter: 2.4, textDelay: 1.6, textFade: .8, backFade: .8, entryBrightness: 1.35 },
  text_entry: { exit: 1.3, enter: 1.9, textDelay: 0, textFade: .8, backFade: .8 },
  // Preserve the existing 1.6s noise warp and its .64s–.96s crossfade.
  color_reveal: { exit: .64, enter: .96, textDelay: 0, textFade: .32, backFade: 1.6, backgroundFade: .32 },
  section3_entry: { exit: 2.1, exitFadeDelay: .8, crossfade: true, enter: 1.6, textDelay: 1.6, textFade: .8, backFade: .8,
    waveDelay: 1.6, waveHold: 2.8, waveSettle: 1.6, entryWaveStrength: 3 },
};
const chapterEntryStart = params => params.crossfade ? params.exitFadeDelay : params.exit;
export function chapterDuration(params) {
  return Math.max(params.exit, chapterEntryStart(params) + Math.max(params.enter, params.textDelay + params.textFade,
    params.backgroundFade ?? 0,
    params.waveHold !== undefined ? (params.waveDelay ?? params.enter) + params.waveHold + (params.waveSettle ?? 0) : 0));
}
const motion = (name, from, to) => {
  const params = CHAPTER_PARAMS[name];
  return { from, to, ...params, duration: chapterDuration(params) };
};
export const CHAPTER_MOTIONS = {
  graphics_entry: motion('graphics_entry', 'noise', 'graphics'),
  video_entry: motion('video_entry', 'graphics', 'video'),
  text_entry: motion('text_entry', 'video', 'text'),
  section3_entry: motion('section3_entry', 'color', 'section3'),
};
// Keep Glide's foreground clock and the background clock on the same params.
export function applyChapterDurations(slides) {
  for (const slide of slides) {
    const forward = CHAPTER_PARAMS[slide.transition?.name];
    if (forward) slide.duration = chapterDuration(forward);
    if (forward && slide.transitionBack?.name === 'section_fade') slide.durationBack = forward.backFade;
    const backward = CHAPTER_PARAMS[(slide.transitionBack ?? slide.transition)?.name];
    if (backward) slide.durationBack = backward.backFade;
  }
}
export function chapterMotionFor(from, to, transition, forward) {
  const motion = CHAPTER_MOTIONS[transition];
  return forward && motion?.from === from && motion.to === to ? transition : null;
}
export function chapterMotionFrame(name, progress, params = CHAPTER_PARAMS[name]) {
  const spec = { ...CHAPTER_MOTIONS[name], ...params, duration: chapterDuration(params) }, t = clamp(progress) * spec.duration;
  const entryStart = chapterEntryStart(spec);
  const entered = t >= entryStart, p = phase(t - entryStart, spec.enter);
  const waveStart = entryStart + (params.waveDelay ?? spec.enter);
  const waveReady = t >= waveStart;
  const exitProgress = phase(t, spec.exit);
  const exitFadeDelay = spec.exitFadeDelay ?? 0;
  const exitBlend = smooth(phase(t - exitFadeDelay, spec.exit - exitFadeDelay));
  const values = name === 'graphics_entry'
    ? { graphicsReveal: p, backbufferBlend: .3 + .6 * smooth(p) }
    : name === 'video_entry'
    ? { backgroundMix: smooth(progress), graphicsExit: exitProgress, cameraTravel: -130 * (1 - p) ** 3 }
    : name === 'text_entry'
      ? { cameraTravel: 160 * exitProgress ** 2, textReveal: 1 - (1 - p) ** 3,
          textOpacity: progress < 1 ? 1 : SCENE_PRESETS.text.textOpacity,
          textAgitation: (1 - smooth(p)) * 1.6, backbufferBlend: .35 + .55 * smooth(p) }
      : { cameraTravel: -80 * (1 - p) ** 3,
          waveStrength: !waveReady ? 0 : progress < 1 ? spec.entryWaveStrength : SCENE_PRESETS.section3.waveStrength,
          waveSpeed: SCENE_PRESETS.section3.waveSpeed + (34 - SCENE_PRESETS.section3.waveSpeed) * (1 - smooth(phase(t - waveStart - spec.waveHold, spec.waveSettle))) };
  return { entered, waveReady, t, exitProgress, exitBlend, elapsed: Math.max(0, t - entryStart), values,
    brightness: 1 + ((spec.entryBrightness ?? 1) - 1) * (1 - smooth(p)),
    outgoing: 1 - exitBlend, incoming: smooth(phase(t - (entryStart + spec.textDelay), spec.textFade)),
    backdrop: smooth(phase(t - spec.exit, spec.backdropFade ?? 0)) };
}
const CHAPTER_FADE = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D previous, next;
uniform float outgoing, incoming;
out vec4 outColor;
void main(){ outColor=texture(previous,uv)*outgoing+texture(next,uv)*incoming; }
`;
class ChapterReveal extends SectionFade {
  render(ctx) {
    if (ctx.holding) { ctx.blit(ctx.from); return; }
    if (!this.connected) {
      this.background = connect?.(sectionFadeFrame, this.name);
      this.connected = true;
    }
    this.background?.(ctx.progress.x);
    const frame = chapterMotionFrame(this.name, ctx.progress.x);
    if (this.name === 'section3_entry') {
      ctx.draw({ frag: fluidCrossfade, uniforms: {
        previous: ctx.from, next: ctx.src, previousBrightness: 1, nextBrightness: frame.incoming,
        resolution: [ctx.src.width, ctx.src.height], progress: ctx.progress.t,
        customTiming: true, warpProgress: frame.exitProgress, blendAmount: frame.exitBlend,
        reverse: false, clampEdges: false, outgoingOnly: true, ...COLOR_REVEAL,
      } });
      return;
    }
    ctx.draw({ frag: CHAPTER_FADE, uniforms: {
      previous: ctx.from, next: ctx.src, outgoing: frame.outgoing, incoming: frame.incoming,
    } });
  }
}
export class VideoEntry extends ChapterReveal { name = 'video_entry'; }
export class GraphicsEntry extends ChapterReveal { name = 'graphics_entry'; }
export class TextEntry extends ChapterReveal { name = 'text_entry'; }
export class Section3Entry extends ChapterReveal { name = 'section3_entry'; }
export const SECTION_TRANSITIONS = { section_fade: SectionFade, color_reveal: ColorReveal,
  graphics_entry: GraphicsEntry, video_entry: VideoEntry, text_entry: TextEntry, section3_entry: Section3Entry };
export function registerSectionTransitions() {
  for (const [name, Transition] of Object.entries(SECTION_TRANSITIONS)) {
    window.Glide.registerTransition({ name, load: async () => Transition });
  }
}
