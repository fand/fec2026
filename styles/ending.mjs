import { createEndingRenderer } from './ending/renderer.mjs';
import { DEFAULTS, frameAt, totalDuration } from './ending/timeline.mjs';
import { endingStateFor } from './section-backgrounds.mjs';
import { throttle } from './loader.mjs';

// Keep the flight outside the captured stage, like the live Sec3 background.
export default function ending(deck) {
  if (deck.print) return;
  const abort = new AbortController();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let active, cleanup;

  function mount() {
    const slide = [...deck.el.querySelectorAll('.slide')].find(s =>
      !s.closest('[data-glide-clone]') && Number(s.dataset.index) === deck.current);
    if (slide === active) return;
    cleanup?.();
    const cover = slide?.querySelector('.ending-cover');
    if (!cover) return;
    active = slide;
    const initial = endingStateFor(deck);
    const params = { ...DEFAULTS, initialVelocity: initial ? initial.speed * 2.6 : undefined };
    const layer = document.createElement('div');
    layer.className = 'ending-layer';
    const credit = cover.querySelector('.ending-credit').cloneNode(true);
    const message = cover.querySelector('.ending-message')?.cloneNode(true);
    const canvas = document.createElement('canvas');
    canvas.className = 'ending-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    layer.append(canvas, credit);
    if (message) layer.append(message);
    deck.el.prepend(layer);
    deck.el.setAttribute('data-ending-active', '');
    const life = new AbortController();
    const duration = totalDuration(DEFAULTS);
    let renderer, raf = 0, elapsed = 0, last = performance.now();

    function showCredit(value, messageOpacity = 1 - value) {
      if (message) {
        message.style.opacity = String(messageOpacity);
        message.setAttribute('aria-hidden', String(messageOpacity === 0));
      }
      credit.style.opacity = String(value);
      credit.style.transform = `translateY(${(1 - value) * 12}px)`;
      credit.setAttribute('aria-hidden', String(value === 0));
    }
    function finish() {
      elapsed = duration;
      cancelAnimationFrame(raf);
      renderer?.dispose(); renderer = null;
      canvas.remove();
      showCredit(1);
    }
    function draw() {
      try {
        const frame = frameAt(elapsed, params);
        renderer.render(frame, params);
        showCredit(frame.credit, frame.message);
      } catch (error) {
        console.warn('Ending animation unavailable; showing final message.', error);
        finish();
      }
    }
    const skip = throttle();
    function tick(now) {
      // Keep `last`, so the skipped time goes into the next step.
      if (skip(now)) { raf = requestAnimationFrame(tick); return; }
      if (!document.hidden && !document.documentElement.classList.contains('glide-print')) {
        elapsed = Math.min(duration, elapsed + Math.min((now - last) / 1000, .1));
        if (elapsed >= duration) finish();
        else draw();
      }
      last = now;
      if (elapsed < duration) raf = requestAnimationFrame(tick);
    }
    cleanup = () => {
      life.abort(); cancelAnimationFrame(raf);
      renderer?.dispose(); renderer = null;
      layer.remove();
      credit.style.removeProperty('opacity'); credit.style.removeProperty('transform');
      credit.removeAttribute('aria-hidden');
      delete deck.el.dataset.endingActive;
      deck.el.style.removeProperty('cursor');
      active = cleanup = null;
    };
    slide.addEventListener('glide:unmount', () => cleanup?.(), { signal: life.signal });
    // The layer sits under the stage, so route clicks on the credit link by hand.
    const linkAt = e => {
      if (credit.getAttribute('aria-hidden') === 'true') return null;
      for (const a of credit.querySelectorAll('a[href]')) {
        const r = a.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return a;
      }
      return null;
    };
    deck.el.addEventListener('click', e => {
      const a = e.button === 0 && linkAt(e);
      if (!a) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      window.open(a.href, a.target || '_self', 'noopener');
    }, { capture: true, signal: life.signal });
    deck.el.addEventListener('pointermove', e => {
      deck.el.style.cursor = linkAt(e) ? 'pointer' : '';
    }, { signal: life.signal });
    document.addEventListener('visibilitychange', () => { last = performance.now(); }, { signal: life.signal });
    addEventListener('afterprint', () => { last = performance.now(); }, { signal: life.signal });
    addEventListener('resize', () => { if (renderer) draw(); }, { signal: life.signal });
    reduced.addEventListener('change', () => { if (reduced.matches) finish(); }, { signal: life.signal });
    if (reduced.matches) { finish(); return; }
    showCredit(0);
    try {
      renderer = createEndingRenderer(canvas, initial);
      draw();
      last = performance.now();
      if (elapsed < duration) raf = requestAnimationFrame(tick);
    } catch (error) {
      console.warn('Ending animation unavailable; showing final message.', error);
      finish();
    }
  }

  deck.el.addEventListener('glide:mount', mount, { signal: abort.signal });
  mount();
  return () => { abort.abort(); cleanup?.(); };
}
