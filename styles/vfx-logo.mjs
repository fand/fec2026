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
  const active = new Map();

  async function mount(img) {
    if (active.has(img)) return;
    const section = img.closest(".slide");
    const entry = { vfx: null, dead: false };
    active.set(img, entry);
    // For the loader (settled.mjs): "pending" until the glass is drawn.
    img.dataset.vfxReady = "pending";
    const cleanup = () => {
      entry.dead = true;
      entry.vfx?.destroy();
      active.delete(img);
    };
    section?.addEventListener("glide:unmount", cleanup, { once: true });

    try {
      const [{ VFX }, { GlassEffect, LightStreakEffect }] = await loadLibs();
      await img.decode();
      if (entry.dead || !img.isConnected) {
        delete img.dataset.vfxReady;
        return;
      }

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
      img.dataset.vfxReady = "ready";
    } catch (error) {
      img.dataset.vfxReady = "fallback";
      cleanup();
      console.warn('VFX logo unavailable; showing plain image.', error);
    }
  }

  function mountAll() {
    document.querySelectorAll("img.vfx-logo").forEach((img) => {
      if (!img.closest("[data-glide-clone]")) mount(img);
    });
  }

  deck.el.addEventListener("glide:mount", mountAll);
  mountAll();
  return () => {
    deck.el.removeEventListener("glide:mount", mountAll);
    for (const img of [...active.keys()]) active.get(img).vfx?.destroy();
    active.clear();
  };
}
