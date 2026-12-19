// Fade the footer section label with the same duration as the slide transition.

export default function sectionLabel(deck) {
  if (deck.print) return;
  const el = deck.el;
  // Section title slides already show the name.
  const apply = (index, duration) => {
    el.style.setProperty('--section-label-duration', `${duration}s`);
    el.toggleAttribute('data-section-label-hidden', deck.slides[index]?.layout === 'center');
  };
  // Deck scripts run after the first slide has mounted, so `deck.current` is final here.
  apply(deck.current, 0);
  // `change` alone on a cut; after a transition the label has already moved.
  const offs = [
    deck.on('transition', e => apply(e.to, e.duration)),
    deck.on('change', e => apply(e.to, 0)),
  ];
  return () => offs.forEach(off => off());
}
