/**
 * Single source of truth for every user-facing option.
 * The same schema drives: defaults, presets, the hidden dev panel, URL overrides, Wallpaper Engine properties
 * (scripts/package-we.mjs generates project.json "properties" from SCHEMA) and unit tests.
 */

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type CompositionName = 'balcony' | 'alley' | 'vertical' | 'studyA' | 'studyB' | 'studyC';
export type PaletteName = 'neonDusk' | 'electricAlley' | 'sakuraCircuit' | 'neonNoir' | 'kowloonMidnight' | 'tokyoAfterHours';
export type Charset = 'detailed' | 'classic' | 'minimal';

export interface Settings {
  preset: string;
  /** which of the three studied compositions is shown */
  composition: CompositionName;
  /** colour direction of the neon */
  palette: PaletteName;
  // performance
  fpsLimit: number; // 0 = follow display refresh
  quality: Quality;
  powerSaving: boolean;
  // ASCII
  charSize: number; // cell height in device pixels (smaller = finer)
  charset: Charset;
  brightness: number;
  contrast: number;
  gamma: number;
  // colour / light
  neon: number; // emission of signs and windows
  saturation: number;
  lightIntensity: number; // neon light on the protagonist
  // motion
  windStrength: number;
  animSpeed: number;
  // city
  rain: number;
  steam: number;
  fog: number;
  signs: number;
  windows: number;
  traffic: number;
  reflections: number;
  particles: number;
  // protagonist / layout
  character: boolean;
  scale: number;
  posX: number; // -0.5..0.5 of the screen width
  posY: number;
  // interaction
  mouseInteraction: boolean;
  parallax: number; // 0..1
}

export type NumberField = { type: 'number'; min: number; max: number; step: number };
export type BoolField = { type: 'bool' };
export type EnumField = { type: 'enum'; options: readonly string[]; labels?: readonly string[] };
export type ColorField = { type: 'color' };
export type FieldKind = NumberField | BoolField | EnumField | ColorField;

export interface FieldDef {
  key: keyof Settings;
  label: string;
  group: 'Performance' | 'ASCII' | 'Color' | 'Light' | 'Motion' | 'City' | 'Character' | 'Layout' | 'Interaction';
  kind: FieldKind;
  /** exposed as a Wallpaper Engine property */
  we?: boolean;
}

const n = (min: number, max: number, step: number): NumberField => ({ type: 'number', min, max, step });

export const SCHEMA: readonly FieldDef[] = [
  { key: 'fpsLimit', label: 'FPS limit (0 = display rate)', group: 'Performance', kind: { type: 'enum', options: ['0', '24', '30', '60', '90', '120', '144'] }, we: true },
  { key: 'quality', label: 'Quality', group: 'Performance', kind: { type: 'enum', options: ['low', 'medium', 'high', 'ultra'], labels: ['Low', 'Medium', 'High', 'Ultra'] }, we: true },
  { key: 'powerSaving', label: 'Power saving', group: 'Performance', kind: { type: 'bool' }, we: true },
  { key: 'charSize', label: 'Character size (px, smaller = denser)', group: 'ASCII', kind: n(4, 14, 0.1), we: true },
  { key: 'charset', label: 'Character set', group: 'ASCII', kind: { type: 'enum', options: ['detailed', 'classic', 'minimal'], labels: ['Detailed (all ASCII)', 'Classic ramp', 'Minimal'] }, we: true },
  { key: 'brightness', label: 'Brightness', group: 'ASCII', kind: n(0.4, 1.8, 0.01), we: true },
  { key: 'contrast', label: 'Contrast', group: 'ASCII', kind: n(0.8, 3.5, 0.05), we: true },
  { key: 'gamma', label: 'Gamma', group: 'ASCII', kind: n(1.0, 3.0, 0.05) },
  { key: 'neon', label: 'Neon intensity', group: 'Color', kind: n(0.3, 1.8, 0.01), we: true },
  { key: 'saturation', label: 'Colour saturation', group: 'Color', kind: n(0.5, 1.8, 0.01), we: true },
  { key: 'lightIntensity', label: 'Neon light on the protagonist', group: 'Light', kind: n(0.4, 2.0, 0.01), we: true },
  { key: 'windStrength', label: 'Wind (jacket, hair, steam)', group: 'Motion', kind: n(0, 2, 0.01), we: true },
  { key: 'animSpeed', label: 'Animation speed', group: 'Motion', kind: n(0.1, 2, 0.01), we: true },
  { key: 'composition', label: 'Composition', group: 'City', kind: { type: 'enum', options: ['balcony', 'alley', 'vertical'], labels: ['Rooftop balcony', 'Neon alley', 'Vertical city'] }, we: true },
  { key: 'palette', label: 'Colour direction', group: 'City', kind: { type: 'enum', options: ['neonDusk', 'electricAlley', 'sakuraCircuit', 'neonNoir', 'kowloonMidnight', 'tokyoAfterHours'], labels: ['Neon Dusk', 'Electric Alley', 'Sakura Circuit', 'Neon Noir', 'Kowloon Midnight', 'Tokyo After Hours'] }, we: true },
  { key: 'rain', label: 'Rain', group: 'City', kind: n(0, 1.5, 0.01), we: true },
  { key: 'steam', label: 'Steam from vents', group: 'City', kind: n(0, 2, 0.01), we: true },
  { key: 'fog', label: 'Urban fog', group: 'City', kind: n(0, 2, 0.01), we: true },
  { key: 'signs', label: 'Neon signs', group: 'City', kind: n(0, 1.6, 0.01), we: true },
  { key: 'windows', label: 'Lit windows', group: 'City', kind: n(0, 1.6, 0.01), we: true },
  { key: 'traffic', label: 'Air traffic & trains', group: 'City', kind: n(0, 2, 0.01), we: true },
  { key: 'reflections', label: 'Wet reflections', group: 'City', kind: n(0, 1.5, 0.01), we: true },
  { key: 'particles', label: 'Airborne particles', group: 'City', kind: n(0, 1.5, 0.01), we: true },
  { key: 'character', label: 'Show the protagonist', group: 'Character', kind: { type: 'bool' }, we: true },
  { key: 'scale', label: 'Protagonist scale', group: 'Layout', kind: n(0.3, 1.8, 0.01), we: true },
  { key: 'posX', label: 'Horizontal offset', group: 'Layout', kind: n(-0.5, 0.5, 0.005), we: true },
  { key: 'posY', label: 'Vertical offset', group: 'Layout', kind: n(-0.5, 0.5, 0.005), we: true },
  { key: 'mouseInteraction', label: 'Mouse stirs the wind', group: 'Interaction', kind: { type: 'bool' }, we: true },
  { key: 'parallax', label: 'Mouse parallax', group: 'Interaction', kind: n(0, 1, 0.01), we: true },
];

/** The V6 main look: Neon Noir (chosen over Kowloon Midnight and Tokyo After Hours for the deepest blacks and the cleanest silhouettes). */
export const DEFAULTS: Settings = {
  preset: 'neon-noir',
  composition: 'balcony',
  palette: 'neonNoir',
  fpsLimit: 60,
  quality: 'high',
  powerSaving: false,
  charSize: 6.6,
  charset: 'detailed',
  brightness: 1.3,
  contrast: 1.5,
  gamma: 1.15,
  neon: 1,
  saturation: 1,
  lightIntensity: 1,
  windStrength: 1,
  animSpeed: 1,
  rain: 0.25,
  steam: 1,
  fog: 1,
  signs: 1,
  windows: 1,
  traffic: 1,
  reflections: 1,
  particles: 0.6,
  character: true,
  scale: 1,
  posX: 0,
  posY: 0,
  mouseInteraction: false,
  parallax: 0.3,
};

const byKey = new Map(SCHEMA.map((f) => [f.key, f]));

/** Clamps / coerces a value to what the schema allows; returns undefined when the value is unusable. */
export function coerce<K extends keyof Settings>(key: K, value: unknown): Settings[K] | undefined {
  const f = byKey.get(key);
  if (!f) return key === 'preset' && typeof value === 'string' ? (value as Settings[K]) : undefined;
  const k = f.kind;
  switch (k.type) {
    case 'number': {
      const v = typeof value === 'number' ? value : parseFloat(String(value));
      if (!Number.isFinite(v)) return undefined;
      return Math.min(k.max, Math.max(k.min, v)) as Settings[K];
    }
    case 'bool': {
      if (typeof value === 'boolean') return value as Settings[K];
      if (value === 'true' || value === '1' || value === 1) return true as Settings[K];
      if (value === 'false' || value === '0' || value === 0) return false as Settings[K];
      return undefined;
    }
    case 'enum': {
      const s = String(value);
      if (key === 'composition' && /^study[ABC]$/.test(s)) return s as Settings[K];   // V5 design studies: valid, but not listed in the Wallpaper Engine panel
      if (!k.options.includes(s)) return undefined;
      return (key === 'fpsLimit' ? Number(s) : s) as Settings[K];
    }
    case 'color': {
      const s = String(value).trim();
      return /^#[0-9a-fA-F]{6}$/.test(s) ? (s.toLowerCase() as Settings[K]) : undefined;
    }
  }
}

/** Applies a partial patch on top of `base`, ignoring unknown keys and invalid values. */
export function merge(base: Settings, patch: Partial<Record<keyof Settings, unknown>>): Settings {
  const out: Settings = { ...base };
  for (const key of Object.keys(patch) as (keyof Settings)[]) {
    const v = coerce(key, patch[key]);
    if (v !== undefined) (out as unknown as Record<string, unknown>)[key] = v;
  }
  return out;
}

/** Wallpaper Engine sends colours as "r g b" with components in 0..1. */
export function weColorToHex(v: string): string | undefined {
  const parts = v.trim().split(/\s+/).map(Number);
  if (parts.length < 3 || parts.some((p) => !Number.isFinite(p))) return undefined;
  const h = parts
    .slice(0, 3)
    .map((p) => Math.round(Math.min(1, Math.max(0, p)) * 255).toString(16).padStart(2, '0'))
    .join('');
  return '#' + h;
}

export function hexToWeColor(hex: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return '1 1 1';
  return [m[1], m[2], m[3]].map((x) => (parseInt(x, 16) / 255).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')).join(' ');
}
