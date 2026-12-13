// Promises for the loader: resolve once async effects in `root` have finished,
// after fonts have loaded. Each effect marks its element with a data attribute
// ("pending", then "ready" or "fallback"); a re-capture (fonts, resize) sets it
// back to "pending", so this waits for that too.
function settled(root, selector, key) {
  const done = el => el.dataset[key] === 'ready' || el.dataset[key] === 'fallback';
  return document.fonts.ready.then(() => new Promise(resolve => {
    const check = () => {
      const els = [...root.querySelectorAll(selector)].filter(el => !el.closest('[data-glide-clone]'));
      if (els.every(done)) {
        observer.disconnect();
        resolve();
      }
    };
    // childList: an element that unmounts while pending no longer counts.
    const observer = new MutationObserver(check);
    const attribute = `data-${key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`;
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: [attribute] });
    check();
  }));
}

// Every title: title-glass mounts each one it finds (a missing WebGL marks "fallback").
export const titleSettled = root => settled(root, '.title-cover', 'titleReady');
// Only logos vfx-logo has started on (it skips print and low-power devices).
export const vfxLogoSettled = root => settled(root, 'img.vfx-logo[data-vfx-ready]', 'vfxReady');
