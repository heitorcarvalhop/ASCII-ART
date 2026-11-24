/**
 * Single source of truth for every user-facing option.
 * The same schema drives: defaults, presets, the hidden dev panel, URL overrides, Wallpaper Engine properties
 * (scripts/package-we.mjs generates project.json "properties" from SCHEMA) and unit tests.
 */

export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type SceneName = 'sunTree' | 'moonCliff' | 'redField';
export type Charset = 'detailed' | 'classic' | 'minimal';

export interface Settings {
  preset: string;
  /** composition of the painted scene */
  scene: SceneName;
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
  // colour
  redIntensity: number;
  scarfColor: string; // #rrggbb
  // light
  lightIntensity: number;
  shadowIntensity: number;
  // motion
  windStrength: number;
  gustStrength: number;
  animSpeed: number;
  // scene
  particles: number;
  fog: number;
  vegetation: number;
  mountains: number;
  architecture: number;
  moon: number;
  // layout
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
  group: 'Performance' | 'ASCII' | 'Color' | 'Light' | 'Motion' | 'Scene' | 'Layout' | 'Interaction';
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
  { key: 'redIntensity', label: 'Crimson intensity', group: 'Color', kind: n(0, 1.5, 0.01), we: true },
  { key: 'scarfColor', label: 'Scarf colour', group: 'Color', kind: { type: 'color' }, we: true },
  { key: 'lightIntensity', label: 'Light intensity', group: 'Light', kind: n(0.4, 2.0, 0.01), we: true },
  { key: 'shadowIntensity', label: 'Shadow intensity', group: 'Light', kind: n(0, 1.5, 0.01), we: true },
  { key: 'windStrength', label: 'Wind strength', group: 'Motion', kind: n(0, 2, 0.01), we: true },
  { key: 'gustStrength', label: 'Gust strength', group: 'Motion', kind: n(0, 2, 0.01), we: true },
  { key: 'animSpeed', label: 'Animation speed', group: 'Motion', kind: n(0.1, 2, 0.01), we: true },
  { key: 'scene', label: 'Scene', group: 'Scene', kind: { type: 'enum', options: ['sunTree', 'moonCliff', 'redField'], labels: ['Sun & Red Maple', 'Moon & Cliff', 'Red Field Sunset'] }, we: true },
  { key: 'particles', label: 'Leaves & particles', group: 'Scene', kind: n(0, 1, 0.01), we: true },
  { key: 'fog', label: 'Ground fog', group: 'Scene', kind: n(0, 2.5, 0.01), we: true },
  { key: 'vegetation', label: 'Red grass field', group: 'Scene', kind: n(0, 1.5, 0.01), we: true },
  { key: 'mountains', label: 'Distant forest & mountains', group: 'Scene', kind: n(0, 3, 0.01), we: true },
  { key: 'architecture', label: 'Red maple / rock formations', group: 'Scene', kind: n(0, 3, 0.01), we: true },
  { key: 'moon', label: 'Sun / moon', group: 'Scene', kind: n(0, 2, 0.01), we: true },
  { key: 'scale', label: 'Figure scale', group: 'Layout', kind: n(0.25, 1.6, 0.01), we: true },
  { key: 'posX', label: 'Horizontal offset', group: 'Layout', kind: n(-0.5, 0.5, 0.005), we: true },
  { key: 'posY', label: 'Vertical offset', group: 'Layout', kind: n(-0.5, 0.5, 0.005), we: true },
  { key: 'mouseInteraction', label: 'Mouse stirs the wind', group: 'Interaction', kind: { type: 'bool' }, we: true },
  { key: 'parallax', label: 'Mouse parallax', group: 'Interaction', kind: n(0, 1, 0.01), we: true },
];

/** "Original" is the reference look: everything the artwork was tuned for. */
export const DEFAULTS: Settings = {
  preset: 'original',
  scene: 'sunTree',
  fpsLimit: 60,
  quality: 'high',
  powerSaving: false,
  charSize: 6.6,
  charset: 'detailed',
  brightness: 1.1,
  contrast: 1.8,
  gamma: 1.4,
  redIntensity: 1,
  scarfColor: '#c41e2c',
  lightIntensity: 1,
  shadowIntensity: 1,
  windStrength: 1,
  gustStrength: 1,
  animSpeed: 1,
  particles: 0.3,
  fog: 1.4,
  vegetation: 0.6,
  mountains: 1.3,
  architecture: 1.2,
  moon: 0.8,
  scale: 0.58,
  posX: 0,
  posY: 0,
  mouseInteraction: false,
  parallax: 0,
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
