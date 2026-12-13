// Fade the footer section label with the same duration as the slide transition.

export default function sectionLabel(deck) {
  if (deck.print) return;
  const el = deck.el;
  // Section title slides already show the name.
  const apply = (index, duration) => {
    el.style.setProperty('--section-label-duration', `${duration}s`);
    el.toggleAttribute('data-section-label-hidden', deck.slides[index]?.layout === 'center');
  };
  const onMount = () => apply(deck.current, 0);

  apply(deck.current, 0);
  // `change` alone on a cut; after a transition the label has already moved.
  const offs = [
    deck.on('transition', e => apply(e.to, e.duration)),
    deck.on('change', e => apply(e.to, 0)),
  ];
  el.addEventListener('glide:mount', onMount, { once: true });
  return () => {
    offs.forEach(off => off());
    el.removeEventListener('glide:mount', onMount);
  };
}
