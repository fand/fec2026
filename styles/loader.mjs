import { titleSettled, vfxLogoSettled } from './settled.mjs';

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
// Hide the template's mask once glide's deck.ready resolves and the effects on
// screen (title capture, VFX logo glass) are drawn.
export default function loader(deck) {
  if (deck.print) return;
  deck.el.toggleAttribute('data-low-power', lowPower);
  const mask = document.getElementById('slide-loader');
  const life = new AbortController();
  deck.el.setAttribute('aria-busy', 'true');
  // Glide handles keyboard navigation on window, even behind the overlay.
  const navigationKeys = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'PageUp', 'PageDown', 'Home', 'End']);
  window.addEventListener('keydown', event => {
    if (navigationKeys.has(event.key)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true, signal: life.signal });
  const finish = () => {
    life.abort();
    mask?.remove();
    deck.el.removeAttribute('aria-busy');
  };
  // 全スクリプト（vfx-logo の pending 付与を含む）が走った後に待機対象を集める
  deck.ready.then(() => Promise.all([titleSettled(deck.el), vfxLogoSettled(deck.el)])).then(async () => {
    if (life.signal.aborted) return;
    if (mask && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await mask.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-out', fill: 'forwards' })
        .finished.catch(() => {});
    }
    finish();
  }, () => {});
  return finish;
}
