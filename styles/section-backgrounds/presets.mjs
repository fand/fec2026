import { lowPower } from '../loader.mjs';

// Selected values shared by the preview and the deck.
export const GRAPHICS_CLASSIC_PRESET = { speed: .7, rotationSpeed: 0, verticalSpeed: 1, rotationOffset: 45, intensity: .03, saturation: .2, glowSpread: 4.25, glowFalloff: 1.15, backbufferBlend: .9, rectDensity: .3, rectScale: 2.5, rectAspect: 3.2, rectSpread: 14, cameraElevation: 25, rectAlignX: true, cameraRoll: -41, pearlLight: false };

// Recovered bright Pearl glass settings, Git tree 81029b05 (preset 8944f04e).
// Separate light material values preserve the later dark appearance.
export const GRAPHICS_LIGHT_PRESET = { lightIntensity: .3, lightGlassOpacity: 1, lightGlassFrost: .37, lightPearlStrength: .85 };

export const SCENE_PRESETS = {
  graphics: { ...GRAPHICS_CLASSIC_PRESET, ...GRAPHICS_LIGHT_PRESET, rectDensity: .65, pearlLight: true, glassOpacity: 0.4, glassFrost: .3, pearlStrength: .5 },
  video: {
    speed: .14, intensity: .05, lightIntensity: .04,
    gap: 22, size: 1.6, sizeRandomness: .35, rectSpacing: 1.8,
    minCount: 6, maxCount: 12, glowSpread: 3.5, glowFalloff: 1, fogDensity: 1,
    prismLight: true, streamPalette: 'signal', prismGain: 12, prismColor: 1, prismFill: .18,
    strokeBrightness: .6, strokeSoftness: 1.5,
  },
  text: { textOpacity: .6, textGlow: .9, textSaturation: .4, textBrightness: 1.0, textBackgroundCenter: [207/255,205/255,196/255], textBackgroundEdge: [128/255,131/255,133/255], speed: .4, intensity: .4, glowSpread: 8, glowFalloff: .35, backbufferBlend: .9, convergence: .55, noiseDetail: 3, colorVariation: .7, vignette: .05 },
  color: { speed: .2, intensity: .2, saturation: .25, fluidDetail: 1.3, lightIntensityScale: 2, lightSaturationScale: 3.1 },
  section3: { speed: .1, intensity: .08, nearBrightness: 10, farBrightness: 1.2, particleDensity: 1.5, terrainScale: .7, streakX: 16, streakY: 3, streakWidth: .25, cameraPitch: 18, wavePeriod: 8, waveSpeed: 8, waveWidth: 10, waveStrength: .8 },
};

// Phones draw fewer shapes per pixel.
// Section 3 hands its particles to the ending, so both use these values.
const LOW_POWER_PRESETS = {
  graphics: { rectDensity: .45 },
  section3: { particleDensity: .5, intensity: SCENE_PRESETS.section3.intensity * 1.2, particleScale: 1.15 },
};

export function settingsFor(scene) {
  if (!SCENE_PRESETS[scene]) throw new Error(`Unknown background: ${scene}`);
  return {
    scene, graphicsExit: 0, graphicsReveal: 1, textReveal: 1, textAgitation: 0, cameraTravel: 0, streamStart: -Infinity, streamEnd: Infinity, backgroundMix: scene === 'video' ? 1 : 0, backgroundFromLight: 0, backgroundToLight: 1, vignette: .16, light: false, lightBase: [.972, .976, .965], saturation: 1,
    glowSpread: 1, glowFalloff: 1, backbufferBlend: 0,
    rectDensity: 1, rectScale: 1, cameraRoll: 0,
    rectAspect: 3.2, rectSpread: 14, cameraElevation: 25, rectAlignX: false,
    pearlLight: false, glassOpacity: .38, glassFrost: .7, pearlStrength: .85,
    prismLight: false, prismGain: 12, prismColor: 1, prismFill: .18,
    strokeBrightness: 1, strokeSoftness: 0,
    fogDensity: 1, signalPalette: false,
    rotationSpeed: 1, verticalSpeed: 1, rotationOffset: .78 * 180 / Math.PI,
    convergence: .93, noiseDetail: 1, colorVariation: .35,
    particleDensity: 1, particleScale: 1, terrainScale: 1, streakX: 8, streakY: 8, streakWidth: 1, cameraPitch: 18, nearBrightness: 1, farBrightness: 1,
    wavePeriod: 5, waveSpeed: 22, waveWidth: 3, waveStrength: 2,
    ...SCENE_PRESETS[scene],
    ...(lowPower ? LOW_POWER_PRESETS[scene] : {}),
  };
}

// Preserve the pre-transition light Graphics appearance, including its edges.
export function vignetteFor(scene, light) {
  return settingsFor(scene).vignette * (scene === 'graphics' ? 1 - Number(light) : 1);
}
