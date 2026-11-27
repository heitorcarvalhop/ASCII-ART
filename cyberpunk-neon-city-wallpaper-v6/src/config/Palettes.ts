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
  // ---- V6 colour directions (same composition, three moods; all stay predominantly dark)
  neonNoir: {
    id: 'neonNoir', label: 'Neon Noir',
    skyTop: 0x010103, skyMid: 0x04040c, skyHorizon: 0x240a2c, glow: 0x8a1660,
    bodyFar: 0x15102a, bodyNear: 0x05050c, haze: 0x1c1030,
    rimL: 0xff2a9a, rimR: 0x10d0e0, warm: 0xffa23a, cool: 0x50e8f0,
    neon: [0xff2a9a, 0x10d0e0, 0xb02ad8, 0xffb04a, 0xe8f4f8],
    fog: 0x1a0c24, ground: 0x010103, rain: 0x80f0ff,
    keyL: 0xff2a9a, rimLight: 0x18d8e8, fill: 0x2a1850,
  },
  kowloonMidnight: {
    id: 'kowloonMidnight', label: 'Kowloon Midnight',
    skyTop: 0x020410, skyMid: 0x081030, skyHorizon: 0x2a1c58, glow: 0x6a2a8a,
    bodyFar: 0x101a3a, bodyNear: 0x060a18, haze: 0x241a50,
    rimL: 0xe02838, rimR: 0x5a7aff, warm: 0xffb030, cool: 0x7aa0ff,
    neon: [0xe02838, 0xff7a20, 0x8a4cff, 0xffc040, 0xe8ecff],
    fog: 0x20184a, ground: 0x020410, rain: 0x9ab8ff,
    keyL: 0xe83a3a, rimLight: 0x5a7aff, fill: 0x3a2a78,
  },
  tokyoAfterHours: {
    id: 'tokyoAfterHours', label: 'Tokyo After Hours',
    skyTop: 0x01040e, skyMid: 0x061a44, skyHorizon: 0x103070, glow: 0xd02a8a,
    bodyFar: 0x0e2250, bodyNear: 0x050c20, haze: 0x143060,
    rimL: 0xff3aa8, rimR: 0x20e0ff, warm: 0xffc060, cool: 0x70e8ff,
    neon: [0xff3aa8, 0x20e0ff, 0x6a5cff, 0xffd040, 0xf0fbff],
    fog: 0x143a78, ground: 0x020612, rain: 0xa0f0ff,
    keyL: 0xff3aa8, rimLight: 0x20e0ff, fill: 0x2a3a90,
  },
};

export const PALETTE_IDS = Object.keys(PALETTES) as PaletteName[];

export const col = (hex: number) => new THREE.Color(hex);
