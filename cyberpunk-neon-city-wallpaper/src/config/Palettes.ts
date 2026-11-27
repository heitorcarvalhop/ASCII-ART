import * as THREE from 'three';
import type { PaletteName } from './Settings';

/**
 * Chromatic directions of the neon city. Colours are authored as sRGB hex and converted to linear for the shaders.
 *
 * Target distribution of a finished frame: ~45 % black / deep blue, ~20 % purple / dark magenta, ~15 % cyan-blue neon,
 * ~10 % neon pink, ~5 % yellow-orange accent signs, ~5 % white light and strong reflections.
 */
export interface Palette {
  id: PaletteName;
  label: string;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  /** warm-ish light dome glowing over the horizon */
  glow: number;
  /** building body colour far -> near */
  bodyFar: number;
  bodyNear: number;
  /** distance haze colour */
  haze: number;
  /** edge lights on the left / right side of buildings */
  rimL: number;
  rimR: number;
  /** warm and cool window light */
  warm: number;
  cool: number;
  /** neon signs: primary, secondary, tertiary, accent (yellow/orange), white */
  neon: [number, number, number, number, number];
  fog: number;
  ground: number;
  rain: number;
  /** light that hits the protagonist: key (from the main sign side), rim (from the opposite side), fill */
  keyL: number;
  rimLight: number;
  fill: number;
}

export const PALETTES: Record<PaletteName, Palette> = {
  neonDusk: {
    id: 'neonDusk', label: 'Neon Dusk',
    skyTop: 0x04010f, skyMid: 0x1c0a40, skyHorizon: 0x7a1d86, glow: 0xff3fa4,
    bodyFar: 0x2a1b52, bodyNear: 0x0c0818, haze: 0x5a2a86,
    rimL: 0xff35b8, rimR: 0x25e3ff, warm: 0xffb347, cool: 0x56d8ff,
    neon: [0xff2fb4, 0x1fe4ff, 0x9a5cff, 0xffc233, 0xeaf6ff],
    fog: 0x7a3fb0, ground: 0x07040f, rain: 0x9fe8ff,
    keyL: 0xff3fb8, rimLight: 0x2ee6ff, fill: 0x4a2a9a,
  },
  electricAlley: {
    id: 'electricAlley', label: 'Electric Alley',
    skyTop: 0x01050f, skyMid: 0x06214a, skyHorizon: 0x0f4f8f, glow: 0x2f8bff,
    bodyFar: 0x0e2a56, bodyNear: 0x050a18, haze: 0x1a5a9a,
    rimL: 0x39ff88, rimR: 0xff3fa8, warm: 0xffa52e, cool: 0x4fb4ff,
    neon: [0x2e7bff, 0x39ff88, 0xff3fa8, 0xffa52e, 0xe6fbff],
    fog: 0x2a6fc0, ground: 0x030811, rain: 0xa6ffe0,
    keyL: 0x37ff8c, rimLight: 0x3a8cff, fill: 0xff3fa8,
  },
  sakuraCircuit: {
    id: 'sakuraCircuit', label: 'Sakura Circuit',
    skyTop: 0x0a0214, skyMid: 0x32104e, skyHorizon: 0xa8286a, glow: 0xff6fae,
    bodyFar: 0x3a1b4e, bodyNear: 0x120818, haze: 0x8a3a8c,
    rimL: 0xff6fb5, rimR: 0xb26bff, warm: 0xffb09a, cool: 0xcfa8ff,
    neon: [0xff6fb5, 0xb26bff, 0xff4d5e, 0xffd2e4, 0x4be0d0],
    fog: 0xa04a98, ground: 0x0a0412, rain: 0xffc8e8,
    keyL: 0xff6fb5, rimLight: 0xb88cff, fill: 0xff4d5e,
  },
};

export const PALETTE_IDS = Object.keys(PALETTES) as PaletteName[];

export const col = (hex: number) => new THREE.Color(hex);
