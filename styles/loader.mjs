// Start first; loader-ready.mjs runs after all deck scripts have initialized.

// Phones and tablets: draw at lower resolution and 30fps, skip the VFX logo.
export const lowPower = !!(globalThis.matchMedia?.('(pointer: coarse)').matches || globalThis.navigator?.userAgentData?.mobile);
// Returns true when a RAF callback should skip drawing this frame.
export function throttle(fps = lowPower ? 30 : Infinity) {
  const interval = 1000 / fps;
  let next = 0;
  return now => {
    if (now < next) return true;
    // 2ms slack, so a 60Hz RAF lands on every other frame.
    next = now + interval - 2;
    return false;
  };
}
const loaders = new WeakMap();

export default function loader(deck) {
  if (deck.print) return;
  deck.el.toggleAttribute('data-low-power', lowPower);
  const life = new AbortController();
  const mask = document.getElementById('slide-loader') ?? document.createElement('div');
  mask.id = 'slide-loader';
  mask.setAttribute('popover', 'manual');
  // Inline, so a slow theme stylesheet/font import cannot expose the stage.
  mask.style.cssText = 'position:fixed;inset:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box;border:0;padding:0;background:#080808;color:#aaa;z-index:2147483647;';
  const status = mask.querySelector('.slide-loader-status') ?? document.createElement('div');
  status.className = 'slide-loader-status';
  status.setAttribute('role', 'status');
  status.textContent = 'Loading...';
  status.style.cssText = 'position:absolute;top:calc(50% + 32px);width:100%;text-align:center;font:14px/1.5 sans-serif;';
  mask.append(status);
  if (!mask.isConnected) document.body.append(mask);
  if (!mask.matches(':popover-open')) mask.showPopover();
  deck.el.setAttribute('aria-busy', 'true');
  delete deck.el.dataset.slideReady;
  // Glide handles keyboard navigation on window, even behind the overlay.
  const navigationKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'PageUp', 'PageDown', 'Home', 'End']);
  window.addEventListener('keydown', event => {
    if (navigationKeys.has(event.key)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true, signal: life.signal });
  let fade;
  const finish = () => {
    life.abort();
    fade?.cancel();
    mask.remove();
    deck.el.removeAttribute('aria-busy');
    deck.el.dataset.slideReady = '';
    loaders.delete(deck);
  };
  const cancelReveal = () => {
    fade?.cancel();
    delete deck.el.dataset.slideReady;
  };
  const reveal = async () => {
    // Remove the CSS fallback first; the opaque popover still covers the deck.
    deck.el.dataset.slideReady = '';
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fade = mask.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 400, easing: 'ease-out', fill: 'forwards',
      });
      try { await fade.finished; } catch { return false; }
    }
    if (life.signal.aborted) return false;
    finish();
    return true;
  };
  loaders.set(deck, { signal: life.signal, reveal, cancelReveal, pending: new Set(), revision: 0 });
  return finish;
}

// Each async renderer owns a token, including replacement captures after fonts/resize.
export function beginPreparation(deck) {
  const state = loaders.get(deck);
  if (!state) return () => {};
  const token = {};
  state.cancelReveal();
  state.pending.add(token);
  state.revision++;
  return () => {
    if (state.pending.delete(token)) state.revision++;
  };
}

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

async function waitForGPU(signal) {
  await Promise.all([...document.querySelectorAll('canvas')].map(async canvas => {
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl || gl.isContextLost()) return;
    if (!gl.fenceSync) { gl.finish(); return; }
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    gl.flush();
    try {
      while (!signal.aborted && !gl.isContextLost() &&
             gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) await nextFrame();
    } finally {
      gl.deleteSync(fence);
    }
  }));
}

// A new task during layout, capture or GPU submission invalidates the whole check.
export async function waitForRendering(state, frame = nextFrame, gpu = waitForGPU) {
  while (!state.signal.aborted) {
    const revision = state.revision;
    await frame();
    await frame();
    if (state.pending.size || state.revision !== revision) continue;
    await gpu(state.signal);
    await frame();
    if (!state.signal.aborted && !state.pending.size && state.revision === revision) return true;
  }
  return false;
}

function waitFor(target, events, signal) {
  return new Promise(resolve => {
    const done = () => {
      for (const event of events) target.removeEventListener(event, done, true);
      signal.removeEventListener('abort', done);
      resolve();
    };
    // Capture also catches non-bubbling errors from a video's <source>.
    for (const event of events) target.addEventListener(event, done, { once: true, capture: true });
    signal.addEventListener('abort', done, { once: true });
    if (signal.aborted) done();
  });
}

export async function ready(deck) {
  const state = loaders.get(deck);
  if (!state) return;
  const { signal, reveal } = state;
  // The theme (including its font imports) can arrive after the modules.
  await Promise.all([...document.querySelectorAll('link[rel="stylesheet"]')].map(link =>
    link.sheet ? null : waitFor(link, ['load', 'error'], signal)));
  await document.fonts.ready;
  if (signal.aborted) return;
  const slide = deck.el.querySelector('.slide:not([data-glide-clone])');
  await Promise.allSettled([...(slide?.querySelectorAll('img, video') ?? [])].map(async media => {
    if (media.tagName === 'IMG') {
      media.loading = 'eager';
      await media.decode();
    } else if (media.currentSrc || media.getAttribute('src') || media.querySelector('source')) {
      media.preload = 'auto';
      if (media.readyState < 2 && media.networkState !== 3 && !media.error) {
        await waitFor(media, ['loadeddata', 'error'], signal);
      }
    }
  }));
  if (signal.aborted) return;
  while (await waitForRendering(state)) {
    if (await reveal()) return;
  }
}
