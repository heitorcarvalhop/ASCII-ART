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
    skyTop: 0x030509, skyMid: 0x0a1026, skyHorizon: 0x302046, glow: 0x8c165f,
    bodyFar: 0x14132d, bodyNear: 0x080e20, haze: 0x302046,
    rimL: 0xe62a8a, rimR: 0x08b8c8, warm: 0xffb64a, cool: 0x63e8f2,
    neon: [0xe62a8a, 0x08b8c8, 0x7a4cd8, 0xffb64a, 0xdcecf2],
    fog: 0x302046, ground: 0x030509, rain: 0x63e8f2,
    keyL: 0xe62a8a, rimLight: 0x20d4e4, fill: 0x3a2a70,
  },
  electricAlley: {
    id: 'electricAlley', label: 'Electric Alley',
    skyTop: 0x01050f, skyMid: 0x06214a, skyHorizon: 0x0c3a6c, glow: 0x1f5fc0,
    bodyFar: 0x0e2a56, bodyNear: 0x050a18, haze: 0x1a5a9a,
    rimL: 0x39ff88, rimR: 0xff3fa8, warm: 0xffa52e, cool: 0x4fb4ff,
    neon: [0x2e7bff, 0x39ff88, 0xff3fa8, 0xffa52e, 0xe6fbff],
    fog: 0x2a6fc0, ground: 0x030811, rain: 0xa6ffe0,
    keyL: 0x37ff8c, rimLight: 0x3a8cff, fill: 0xff3fa8,
  },
  sakuraCircuit: {
    id: 'sakuraCircuit', label: 'Sakura Circuit',
    skyTop: 0x06010e, skyMid: 0x1a0a2e, skyHorizon: 0x4a1840, glow: 0x9a2e68,
    bodyFar: 0x26123a, bodyNear: 0x0c0612, haze: 0x4a2058,
    rimL: 0xff6fb5, rimR: 0xb26bff, warm: 0xffb09a, cool: 0xcfa8ff,
    neon: [0xff6fb5, 0xb26bff, 0xff4d5e, 0xffd2e4, 0x4be0d0],
    fog: 0x5a2a60, ground: 0x0a0412, rain: 0xffc8e8,
    keyL: 0xff6fb5, rimLight: 0xb88cff, fill: 0xff4d5e,
  },
};

export const PALETTE_IDS = Object.keys(PALETTES) as PaletteName[];

export const col = (hex: number) => new THREE.Color(hex);
