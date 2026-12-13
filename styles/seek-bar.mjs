// Tap the page counter to show a seek bar left of it. Hidden slides are skipped.
export default function seekBar(deck) {
  if (deck.print) return;
  const root = deck.el;
  const overlay = root.querySelector('#overlay');
  const counter = overlay?.querySelector('.counter');
  if (!counter) return;

  const shown = deck.slides.flatMap((s, i) => (s.hidden ? [] : [i]));
  const bar = document.createElement('input');
  bar.type = 'range';
  bar.className = 'seek-bar';
  bar.min = '0';
  bar.max = String(Math.max(0, shown.length - 1));
  bar.step = '1';
  bar.setAttribute('aria-label', 'Seek slide');
  overlay.append(bar);
  // Glide skips page turns on interactive elements.
  counter.setAttribute('data-glide-interactive', '');

  // Position of the current slide, or of the last shown slide before it.
  const posOf = index => {
    let pos = 0;
    shown.forEach((i, p) => { if (i <= index) pos = p; });
    return pos;
  };
  const sync = index => {
    bar.value = String(posOf(index));
    const max = Number(bar.max);
    bar.style.setProperty('--seek-progress', max ? Number(bar.value) / max : 0);
  };

  const isOpen = () => root.hasAttribute('data-seek-open');
  const open = () => {
    sync(deck.current);
    // Stop left of the counter, or of the whole control bar in embed mode.
    const anchor = counter.closest('.embed-bar') ?? counter;
    const right = overlay.getBoundingClientRect().right - anchor.getBoundingClientRect().left;
    root.style.setProperty('--seek-right', `${right}px`);
    root.setAttribute('data-seek-open', '');
    bar.focus({ preventScroll: true });
  };
  const close = () => {
    root.removeAttribute('data-seek-open');
    bar.blur();
  };

  const onCounterClick = e => {
    e.stopPropagation();
    if (isOpen()) close(); else open();
  };
  const onInput = () => {
    const index = shown[Number(bar.value)];
    sync(index);
    if (index !== undefined && index !== deck.current) deck.goto(index);
  };
  const onKey = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };
  // A tap outside closes the bar and does not turn the page.
  const onOutsideClick = e => {
    if (!isOpen() || bar.contains(e.target) || counter.contains(e.target)) return;
    e.stopPropagation();
    e.preventDefault();
    close();
  };
  const onChange = e => sync(e.to);

  counter.addEventListener('click', onCounterClick);
  bar.addEventListener('input', onInput);
  bar.addEventListener('keydown', onKey);
  window.addEventListener('click', onOutsideClick, true);
  // Move with the transition, and on a cut.
  const offs = [deck.on('transition', onChange), deck.on('change', onChange)];
  return () => {
    counter.removeEventListener('click', onCounterClick);
    counter.removeAttribute('data-glide-interactive');
    window.removeEventListener('click', onOutsideClick, true);
    offs.forEach(off => off());
    root.removeAttribute('data-seek-open');
    bar.remove();
  };
}
