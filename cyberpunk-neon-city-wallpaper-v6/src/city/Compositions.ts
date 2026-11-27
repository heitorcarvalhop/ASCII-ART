import type { CompositionName } from '../config/Settings';

/**
 * The three studied compositions. Units are screen heights (y up, 0 = bottom). Every composition is a stack of procedural
 * layers, back to front, plus the place where the protagonist stands and where steam rises.
 */
export interface CityLayerCfg {
  name: string;
  /** building width scale (jittered by +-36 %) */
  W: number;
  /** building heights above `base` (min, max) and the exponent that skews them towards the minimum */
  hMin: number;
  hMax: number;
  shape: number;
  base: number;
  /** fraction of lots left empty */
  gap: number;
  seed: number;
  /** 0 far .. 1 near: window size, rim light, body colour mix */
  depth: number;
  winW: number;
  lit: number;
  sign: number;
  signW: number;
  haze: number;
  rimW: number;
  rimGain: number;
  lift: number;
  fog: number;
  fogScale: number;
  fogSpeed: number;
  /** corridor with no buildings: centre x (screen heights) and half width */
  clearX: number;
  clearHalf: number;
  /** parallax factor (0 far .. 1 near) */
  parallax: number;
  /** render-target scale relative to the scene scale, update rate, glyph coverage threshold, exposure, black cut */
  res: number;
  hz: number;
  thr: number;
  gain: number;
  black: number;
  dim: number;
  occ: boolean;
}

const L = (o: Partial<CityLayerCfg> & { name: string }): CityLayerCfg => ({
  W: 0.1, hMin: 0.2, hMax: 0.6, shape: 1, base: 0, gap: 0.1, seed: 1, depth: 0.5, winW: 0.01, lit: 0.4, sign: 0.3, signW: 0.03,
  haze: 0.2, rimW: 0.004, rimGain: 0.35, lift: 1, fog: 0, fogScale: 2.2, fogSpeed: 0.02, clearX: 0, clearHalf: 0, parallax: 0.5,
  res: 1, hz: 12, thr: 0.14, gain: 1.6, black: 0.06, dim: 0.5, occ: true, ...o,
});

export interface Composition {
  id: CompositionName;
  label: string;
  /** sky horizon (glow centre) and the wet-ground mirror line (-1 = no mirror) */
  horizon: number;
  ground: number;
  layers: CityLayerCfg[];
  /** protagonist (a bust leaning on a rail): centre x (fraction of the width), rail line y (fraction of the height from the top), height of the 1000-unit sprite in screen heights */
  hero: { x: number; y: number; h: number };
  /** steam vents: x in screen heights, y, plume size, strength */
  vents: [number, number, number, number][];
  fogBase: number;
  fogHeight: number;
  /** 0: rooftop balcony, 1: street, 2: walkway */
  stage: number;
}

export const COMPOSITIONS: Record<CompositionName, Composition> = {
  balcony: {
    id: 'balcony', label: 'Rooftop balcony', horizon: 0.3, ground: -1, stage: 0,
    hero: { x: 0.76, y: 0.72, h: 0.72 },
    vents: [[0.3, 0.07, 0.34, 0.9], [1.64, 0.07, 0.3, 0.7], [0, 0, 1, 0], [0, 0, 1, 0]],
    fogBase: 0.07, fogHeight: 0.1,
    layers: [
      L({ name: 'far2', W: 0.105, hMin: 0.34, hMax: 0.62, shape: 1.1, gap: 0.0, seed: 3, depth: 0.05, winW: 0.0065, lit: 0.5, sign: 0.0, haze: 0.28, rimGain: 0.1, fog: 0.9, parallax: 0.1, res: 0.8, hz: 6, thr: 0.1, gain: 1.15, black: 0.08, dim: 0.6 }),
      L({ name: 'far1', W: 0.135, hMin: 0.3, hMax: 0.72, shape: 1.1, gap: 0.0, seed: 7, depth: 0.2, winW: 0.0085, lit: 0.48, sign: 0.18, signW: 0.014, haze: 0.2, rimGain: 0.18, fog: 0.7, parallax: 0.2, res: 0.9, hz: 8, gain: 1.25, clearX: 1.3, clearHalf: 0.2 }),
      L({ name: 'mid2', W: 0.16, hMin: 0.24, hMax: 0.82, shape: 1.05, gap: 0.015, seed: 11, depth: 0.4, winW: 0.0115, lit: 0.45, sign: 0.5, signW: 0.024, haze: 0.28, rimGain: 0.3, fog: 0.45, parallax: 0.4, hz: 12, clearX: 1.3, clearHalf: 0.3 }),
      L({ name: 'mid1', W: 0.16, hMin: 0.16, hMax: 0.95, shape: 1.1, gap: 0.07, seed: 19, depth: 0.62, winW: 0.0135, lit: 0.42, sign: 0.6, signW: 0.034, haze: 0.14, rimW: 0.005, rimGain: 0.42, fog: 0.25, parallax: 0.65, hz: 15, clearX: 1.3, clearHalf: 0.3 }),
      L({ name: 'low', W: 0.15, hMin: 0.05, hMax: 0.27, shape: 1.0, base: 0, gap: 0.02, seed: 53, depth: 0.78, winW: 0.012, lit: 0.34, sign: 0.5, signW: 0.04, haze: 0.2, rimW: 0.004, rimGain: 0.4, lift: 0.8, fog: 0.9, fogScale: 3.0, parallax: 0.85, hz: 12, clearX: 1.3, clearHalf: 0.2, thr: 0.16, gain: 1.5, black: 0.06, dim: 0.5 }),
      L({ name: 'near', W: 0.32, hMin: 0.3, hMax: 1.5, shape: 0.9, gap: 0.42, seed: 31, depth: 0.9, winW: 0.02, lit: 0.34, sign: 0.85, signW: 0.062, haze: 0.04, rimW: 0.007, rimGain: 0.55, lift: 0.8, parallax: 1, hz: 15, clearX: 1.2, clearHalf: 0.32, thr: 0.18, gain: 1.7, black: 0.05 }),
    ],
  },
  alley: {
    id: 'alley', label: 'Neon alley', horizon: 0.34, ground: 0.2, stage: 1,
    hero: { x: 0.6, y: 0.76, h: 0.56 },
    vents: [[0.45, 0.2, 0.3, 0.9], [1.6, 0.2, 0.28, 0.7], [0, 0, 1, 0], [0, 0, 1, 0]],
    fogBase: 0.2, fogHeight: 0.2,
    layers: [
      L({ name: 'far2', W: 0.05, hMin: 0.28, hMax: 0.5, shape: 1.2, base: 0.245, gap: 0.04, seed: 5, depth: 0.05, winW: 0.0048, lit: 0.45, sign: 0.0, haze: 0.66, rimGain: 0.1, fog: 0.9, parallax: 0.1, res: 0.8, hz: 6, thr: 0.12, gain: 1.4, black: 0.1, dim: 0.6, clearX: 1.07, clearHalf: 0.3 }),
      L({ name: 'far1', W: 0.08, hMin: 0.3, hMax: 0.62, shape: 1.1, base: 0.235, gap: 0.1, seed: 13, depth: 0.22, winW: 0.0068, lit: 0.36, sign: 0.2, signW: 0.015, haze: 0.5, rimGain: 0.2, fog: 0.7, parallax: 0.2, res: 0.9, hz: 8, gain: 1.35, black: 0.09, clearX: 1.07, clearHalf: 0.28 }),
      L({ name: 'mid2', W: 0.12, hMin: 0.3, hMax: 0.8, shape: 1.0, base: 0.225, gap: 0.26, seed: 17, depth: 0.42, winW: 0.01, lit: 0.3, sign: 0.5, signW: 0.026, haze: 0.34, rimGain: 0.3, fog: 0.4, parallax: 0.4, hz: 12, gain: 1.3, black: 0.09, clearX: 1.07, clearHalf: 0.26 }),
      L({ name: 'mid1', W: 0.19, hMin: 0.3, hMax: 0.95, shape: 0.9, base: 0.21, gap: 0.36, seed: 23, depth: 0.65, winW: 0.0145, lit: 0.28, sign: 0.55, signW: 0.038, haze: 0.2, rimW: 0.005, rimGain: 0.42, fog: 0.2, parallax: 0.65, hz: 15, clearX: 1.07, clearHalf: 0.3, gain: 1.3, black: 0.08 }),
      L({ name: 'near', W: 0.3, hMin: 0.55, hMax: 1.25, shape: 0.8, base: 0.2, gap: 0.2, seed: 37, depth: 0.92, winW: 0.022, lit: 0.22, sign: 0.6, signW: 0.06, haze: 0.08, rimW: 0.008, rimGain: 0.55, lift: 0.7, parallax: 1, hz: 15, clearX: 1.0, clearHalf: 0.55, thr: 0.2, gain: 1.35, black: 0.08 }),
    ],
  },
  // ---- V5 architectural studies (hidden from the Wallpaper Engine panel; used to judge the pixel-art architecture before the full city)
  studyA: {
    id: 'studyA', label: 'Study A: commercial building', horizon: 0.3, ground: -1, stage: 0,
    hero: { x: 5, y: 0.72, h: 0.72 },
    vents: [[0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0]],
    fogBase: 0.05, fogHeight: 0.08,
    layers: [
      L({ name: 'far1', W: 0.075, hMin: 0.26, hMax: 0.7, shape: 1.2, gap: 0.03, seed: 19, depth: 0.2, winW: 0.0065, lit: 0.5, sign: 0.18, signW: 0.014, haze: 0.45, rimGain: 0.18, fog: 0.7, parallax: 0.2, res: 0.9, hz: 8 }),
      L({ name: 'mid2', W: 0.2, hMin: 0.3, hMax: 0.9, shape: 1.0, gap: 0.05, seed: 35, depth: 0.45, winW: 0.014, lit: 0.45, sign: 0.5, signW: 0.03, haze: 0.3, rimGain: 0.3, fog: 0.5, parallax: 0.4, hz: 12 }),
      L({ name: 'mid1', W: 0.3, hMin: 0.3, hMax: 0.95, shape: 1.0, gap: 0.08, seed: 55, depth: 0.62, winW: 0.02, lit: 0.42, sign: 0.6, signW: 0.04, haze: 0.14, rimW: 0.005, rimGain: 0.42, fog: 0.25, parallax: 0.65, hz: 15 }),
      L({ name: 'near', W: 0.62, hMin: 0.5, hMax: 1.1, shape: 1.0, gap: 0.2, seed: 79, depth: 0.9, winW: 0.03, lit: 0.34, sign: 0.9, signW: 0.075, haze: 0.04, rimW: 0.007, rimGain: 0.55, lift: 0.8, parallax: 1, hz: 15, thr: 0.18, gain: 1.7, black: 0.05 }),
    ],
  },
  studyB: {
    id: 'studyB', label: 'Study B: cyberpunk facades', horizon: 0.3, ground: -1, stage: 0,
    hero: { x: 5, y: 0.72, h: 0.72 },
    vents: [[0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0]],
    fogBase: 0.05, fogHeight: 0.08,
    layers: [
      L({ name: 'far1', W: 0.09, hMin: 0.3, hMax: 0.9, shape: 1.1, gap: 0.03, seed: 8, depth: 0.2, winW: 0.0065, lit: 0.5, sign: 0.18, signW: 0.014, haze: 0.45, rimGain: 0.18, fog: 0.7, parallax: 0.2, res: 0.9, hz: 8 }),
      L({ name: 'mid1', W: 0.34, hMin: 0.3, hMax: 1.1, shape: 0.9, gap: 0.04, seed: 23, depth: 0.62, winW: 0.019, lit: 0.42, sign: 0.6, signW: 0.045, haze: 0.16, rimW: 0.005, rimGain: 0.42, fog: 0.25, parallax: 0.65, hz: 15 }),
      L({ name: 'near', W: 0.46, hMin: 0.4, hMax: 1.3, shape: 0.9, gap: 0.12, seed: 41, depth: 0.9, winW: 0.026, lit: 0.34, sign: 0.9, signW: 0.07, haze: 0.04, rimW: 0.007, rimGain: 0.55, lift: 0.8, parallax: 1, hz: 15, thr: 0.18, gain: 1.7, black: 0.05 }),
    ],
  },
  studyC: {
    id: 'studyC', label: 'Study C: dense stretch', horizon: 0.3, ground: -1, stage: 0,
    hero: { x: 5, y: 0.72, h: 0.72 },
    vents: [[0.4, 0.07, 0.34, 0.9], [1.4, 0.07, 0.3, 0.7], [0, 0, 1, 0], [0, 0, 1, 0]],
    fogBase: 0.07, fogHeight: 0.1,
    layers: [
      L({ name: 'far2', W: 0.05, hMin: 0.3, hMax: 0.52, shape: 1.3, gap: 0.02, seed: 3, depth: 0.05, winW: 0.0045, lit: 0.55, sign: 0.0, haze: 0.62, rimGain: 0.1, fog: 0.9, parallax: 0.1, res: 0.8, hz: 6, thr: 0.1, gain: 1.7, black: 0.08, dim: 0.6 }),
      L({ name: 'far1', W: 0.075, hMin: 0.26, hMax: 0.62, shape: 1.2, gap: 0.03, seed: 7, depth: 0.2, winW: 0.0065, lit: 0.5, sign: 0.18, signW: 0.014, haze: 0.45, rimGain: 0.18, fog: 0.7, parallax: 0.2, res: 0.9, hz: 8 }),
      L({ name: 'mid2', W: 0.14, hMin: 0.2, hMax: 0.78, shape: 1.15, gap: 0.03, seed: 11, depth: 0.4, winW: 0.0115, lit: 0.45, sign: 0.5, signW: 0.028, haze: 0.28, rimGain: 0.3, fog: 0.45, parallax: 0.4, hz: 12 }),
      L({ name: 'mid1', W: 0.22, hMin: 0.16, hMax: 0.95, shape: 1.1, gap: 0.07, seed: 19, depth: 0.62, winW: 0.0165, lit: 0.42, sign: 0.6, signW: 0.04, haze: 0.14, rimW: 0.005, rimGain: 0.42, fog: 0.25, parallax: 0.65, hz: 15 }),
      L({ name: 'low', W: 0.2, hMin: 0.05, hMax: 0.27, shape: 1.0, base: 0, gap: 0.02, seed: 53, depth: 0.78, winW: 0.015, lit: 0.34, sign: 0.5, signW: 0.04, haze: 0.34, rimW: 0.004, rimGain: 0.4, lift: 0.8, fog: 0.9, fogScale: 3.0, parallax: 0.85, hz: 12, thr: 0.16, gain: 1.5, black: 0.06, dim: 0.5 }),
    ],
  },
  vertical: {
    id: 'vertical', label: 'Vertical city', horizon: 0.16, ground: -1, stage: 2,
    hero: { x: 0.28, y: 0.76, h: 0.4 },
    vents: [[0.9, 0.06, 0.3, 0.9], [1.6, 0.06, 0.34, 0.8], [0, 0, 1, 0], [0, 0, 1, 0]],
    fogBase: 0.1, fogHeight: 0.18,
    layers: [
      L({ name: 'far2', W: 0.045, hMin: 0.5, hMax: 1.2, shape: 1.0, gap: 0.05, seed: 9, depth: 0.05, winW: 0.0048, lit: 0.45, sign: 0.1, signW: 0.012, haze: 0.66, rimGain: 0.12, fog: 0.8, parallax: 0.1, res: 0.8, hz: 6, thr: 0.12, gain: 1.4, black: 0.1, dim: 0.6, clearX: 0.5, clearHalf: 0.2 }),
      L({ name: 'far1', W: 0.07, hMin: 0.5, hMax: 1.3, shape: 0.9, gap: 0.08, seed: 15, depth: 0.22, winW: 0.0068, lit: 0.4, sign: 0.4, signW: 0.018, haze: 0.5, rimGain: 0.22, fog: 0.6, parallax: 0.2, res: 0.9, hz: 8, gain: 1.35, black: 0.09, clearX: 0.5, clearHalf: 0.18 }),
      L({ name: 'mid2', W: 0.1, hMin: 0.45, hMax: 1.5, shape: 0.8, gap: 0.14, seed: 21, depth: 0.42, winW: 0.01, lit: 0.34, sign: 0.7, signW: 0.03, haze: 0.36, rimGain: 0.34, fog: 0.35, parallax: 0.4, hz: 12, gain: 1.3, black: 0.09, clearX: 0.5, clearHalf: 0.16 }),
      L({ name: 'mid1', W: 0.15, hMin: 0.4, hMax: 1.6, shape: 0.8, gap: 0.24, seed: 27, depth: 0.65, winW: 0.0145, lit: 0.3, sign: 0.7, signW: 0.044, haze: 0.2, rimW: 0.005, rimGain: 0.44, fog: 0.18, parallax: 0.65, hz: 15, clearX: 0.5, clearHalf: 0.16, gain: 1.3, black: 0.08 }),
      L({ name: 'near', W: 0.3, hMin: 0.6, hMax: 1.8, shape: 0.7, gap: 0.3, seed: 43, depth: 0.92, winW: 0.024, lit: 0.24, sign: 0.4, signW: 0.07, haze: 0.08, rimW: 0.008, rimGain: 0.55, lift: 0.7, parallax: 1, hz: 15, clearX: 0.5, clearHalf: 0.24, thr: 0.2, gain: 1.35, black: 0.08 }),
    ],
  },
};
