import * as THREE from 'three';

/**
 * Chromatic directions of the "dark wuxia" look. A palette feeds the painter (sky, moon, rock, fog), the tree and the
 * vegetation shaders, and the glyph colour ramps of the ASCII pass. Colours are authored as sRGB hex.
 *
 * Target distribution of a finished frame: ~70 % black / deep shadow, ~15 % dark grey atmosphere, ~12 % crimson,
 * ~3 % silver (lit contours, reflections).
 */
export type SceneId = 'crimsonNight' | 'midnightWuxia' | 'bloodMoon';
export const SCENE_IDS: SceneId[] = ['crimsonNight', 'midnightWuxia', 'bloodMoon'];

export interface Palette {
  id: SceneId;
  label: string;
  skyTop: number;
  skyLow: number;
  mountain: number;
  rock: number;
  fog: number;
  silver: number;
  halo: number;
  moonDeep: number;
  moonMid: number;
  moonHi: number;
  /** moon placement: x as a fraction of the aspect ratio, y and radius in screen heights */
  moon: { x: number; y: number; r: number };
  haloGain: number;
  water: number;
  fieldBase: number;
  fieldHi: number;
  bark: number;
  /** glyph ramps (sRGB hex) */
  neutral: number[];
  gold: number[];
  red: [number, number, number, number];
  /** vegetation colours dark -> lit */
  blade: [number, number, number, number];
}

export const PALETTES: Record<SceneId, Palette> = {
  crimsonNight: {
    id: 'crimsonNight',
    label: 'Crimson Night',
    skyTop: 0x030305, skyLow: 0x0c0d12, mountain: 0x191b23, rock: 0x0a0b0f, fog: 0x414550, silver: 0xa6abb5,
    halo: 0x8e0d19, moonDeep: 0x2e0307, moonMid: 0x6d0a14, moonHi: 0xa5182a,
    moon: { x: 0.55, y: 0.385, r: 0.30 }, haloGain: 1.0,
    water: 0x030306, fieldBase: 0x120306, fieldHi: 0x450509, bark: 0x030305,
    neutral: [0x262932, 0x4a4e5a, 0x767a86, 0xa6abb5, 0xd5d8de],
    gold: [0x2a1015, 0x6a1a22, 0xb02a36, 0xe83a43],
    red: [0x450509, 0x8e0d19, 0xc51f30, 0xe83a43],
    blade: [0x0a0204, 0x2a0408, 0x6d0a14, 0xc51f30],
  },
  midnightWuxia: {
    id: 'midnightWuxia',
    label: 'Midnight Wuxia',
    skyTop: 0x020308, skyLow: 0x090c16, mountain: 0x161a28, rock: 0x080a10, fog: 0x3b4458, silver: 0xb4bccd,
    halo: 0x5a6478, moonDeep: 0x2b3142, moonMid: 0x7b8496, moonHi: 0xc4cbd9,
    moon: { x: 0.55, y: 0.385, r: 0.29 }, haloGain: 0.9,
    water: 0x03040a, fieldBase: 0x100307, fieldHi: 0x450509, bark: 0x020308,
    neutral: [0x161a28, 0x3b4458, 0x707a90, 0xa9b2c4, 0xdce1ea],
    gold: [0x20283a, 0x4d586e, 0x9aa5ba, 0xd2d8e4],
    red: [0x450509, 0x8e0d19, 0xc51f30, 0xe83a43],
    blade: [0x080205, 0x270408, 0x6a0a14, 0xb91c2c],
  },
  bloodMoon: {
    id: 'bloodMoon',
    label: 'Blood Moon',
    skyTop: 0x040205, skyLow: 0x17060b, mountain: 0x12080d, rock: 0x070305, fog: 0x4a3036, silver: 0x9a8f96,
    halo: 0xa5101e, moonDeep: 0x5a070d, moonMid: 0xa5111f, moonHi: 0xe83a43,
    moon: { x: 0.54, y: 0.45, r: 0.37 }, haloGain: 1.5,
    water: 0x040205, fieldBase: 0x15040a, fieldHi: 0x5a070d, bark: 0x030203,
    neutral: [0x1a1115, 0x4a3036, 0x7d6a70, 0xb0a2a8, 0xdcd3d7],
    gold: [0x3a0a10, 0x80141f, 0xc72a36, 0xf0505a],
    red: [0x520609, 0xa5101e, 0xd42536, 0xf0505a],
    blade: [0x090205, 0x330509, 0x7a0c18, 0xd42536],
  },
};

const lin = (hex: number) => new THREE.Color(hex);
/** raw sRGB triplet, used for glyph ramps that are written to the screen without conversion */
export const rawSrgb = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

export function paletteColors(p: Palette) {
  return {
    skyTop: lin(p.skyTop), skyLow: lin(p.skyLow), mountain: lin(p.mountain), rock: lin(p.rock), fog: lin(p.fog),
    silver: lin(p.silver), halo: lin(p.halo), moonDeep: lin(p.moonDeep), moonMid: lin(p.moonMid), moonHi: lin(p.moonHi),
    water: lin(p.water), fieldBase: lin(p.fieldBase), fieldHi: lin(p.fieldHi),
  };
}
