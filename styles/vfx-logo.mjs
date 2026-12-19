// VFX-JS logo with GlassEffect + LightStreakEffect, for `img.vfx-logo` in a slide.
import { lowPower } from './loader.mjs';
// glide bundles @vfx-js/core but not @vfx-js/effects, so both come from a CDN.
// `deps` makes effects use the same core module as this script.
const CORE = "https://esm.sh/@vfx-js/core@1.7.0";
const EFFECTS = "https://esm.sh/@vfx-js/effects@1.5.0?deps=@vfx-js/core@1.7.0";

let libs;
const loadLibs = () => (libs ??= Promise.all([import(CORE), import(EFFECTS)]));

export default function vfxLogo(deck) {
  // The plain <img> prints fine, and spares phones a heavy glass shader.
  if (deck.print || lowPower) return;

  // Sync, so glide gets the cleanup now; the glass loads in the background.
  function mount(img, section) {
    const entry = { vfx: null, dead: false };
    // deck.ready (and the loader) waits until the glass is drawn or fails, or
    // the slide is gone. Does nothing on later mounts, once the deck is ready.
    let settle;
    deck.waitFor(new Promise(resolve => (settle = resolve)));
    const cleanup = () => {
      entry.dead = true;
      entry.vfx?.destroy();
      settle();
    };
    load(img, section, entry, cleanup).finally(settle);
    return cleanup;
  }

  async function load(img, section, entry, cleanup) {
    try {
      const [{ VFX }, { GlassEffect, LightStreakEffect }] = await loadLibs();
      await img.decode();
      if (entry.dead || !img.isConnected) return;

      // The canvas lives inside the slide, so it moves with the slide in transitions.
      entry.vfx = new VFX({ wrapper: section ?? undefined, scrollPadding: false });
      await entry.vfx.add(img, {
        effect: [new GlassEffect({
          depth: 0.2,
          bevel: 0.02,
          dispersion: 0.2,
          bounces: 2,
          backdropScale: 0.8,
          backdropSoftness: 0.1,
          lightIntensity: 0,
          yaw: 0,
          pitch: -20,
        }), new LightStreakEffect({ streaks:2, intensity: 0.9, density: 512, dispersion:-1.0, length: 500, threshold: 0.8 })],
      });
    } catch (error) {
      cleanup();
      console.warn('VFX logo unavailable; showing plain image.', error);
    }
  }

  // Returns the off function, which also destroys the mounted logos.
  return deck.mount("img.vfx-logo", (img, { slide }) => mount(img, slide));
}
