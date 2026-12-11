// Fade the footer section label with the same duration as the slide transition.
import { resolveTransitionDuration } from './section-backgrounds.mjs';

export default function sectionLabel(deck) {
  if (deck.print) return;
  const el = deck.el;
  // Section title slides already show the name.
  const apply = (index, duration) => {
    el.style.setProperty('--section-label-duration', `${duration}s`);
    el.toggleAttribute('data-section-label-hidden', deck.slides[index]?.layout === 'center');
  };
  const onChange = e => apply(e.detail.to, resolveTransitionDuration(deck.slides, e.detail.from, e.detail.to));
  const onMount = () => apply(deck.current, 0);

  apply(deck.current, 0);
  el.addEventListener('glide:change', onChange);
  el.addEventListener('glide:mount', onMount, { once: true });
  return () => {
    el.removeEventListener('glide:change', onChange);
    el.removeEventListener('glide:mount', onMount);
  };
}
