import { DEFAULTS, Settings, merge } from './Settings';

export interface Preset {
  id: string;
  name: string;
  description: string;
  /** overrides relative to the Original defaults */
  values: Partial<Settings>;
}

/**
 * Presets only change the look / atmosphere (including which composition is painted). Performance, layout and
 * interaction choices are kept from the user's current settings (see applyPreset) so switching mood never silently
 * changes FPS cap or position.
 */
export const PRESETS: readonly Preset[] = [
  {
    id: 'original',
    name: 'Original',
    description: 'A swordsman before a giant pale sun, a red maple, layered misty ridges and a red grass field.',
    values: {},
  },
  {
    id: 'wuxia',
    name: 'Moon & Cliff',
    description: 'A giant moon over still water: the swordsman on a rock, a red maple on the cliff, a long moon road.',
    values: { scene: 'moonCliff', moon: 1.0, fog: 1.6, mountains: 1.4, architecture: 1.3, particles: 0.35, brightness: 1.1 },
  },
  {
    id: 'crimson-wind',
    name: 'Crimson Wind',
    description: 'A low red sun over an endless red field: strong wind, streaming cloth, drifting red leaves.',
    values: { scene: 'redField', windStrength: 1.5, gustStrength: 1.6, animSpeed: 1.15, redIntensity: 1.3, particles: 0.7, vegetation: 1.0, fog: 1.0, contrast: 2.0, mountains: 0.9, moon: 1.0 },
  },
  {
    id: 'silent-warrior',
    name: 'Silent Warrior',
    description: 'Stillness: almost no wind or particles, quiet fog, the figure and the sun in a mostly empty frame.',
    values: { windStrength: 0.35, gustStrength: 0.2, animSpeed: 0.7, particles: 0, vegetation: 0.3, fog: 1.0, mountains: 0.6, architecture: 0.5, moon: 0.7, shadowIntensity: 1.2, redIntensity: 0.9 },
  },
];

/** Keys a preset is allowed to change. */
const LOOK_KEYS: (keyof Settings)[] = [
  'scene', 'redIntensity', 'brightness', 'contrast', 'gamma', 'lightIntensity', 'shadowIntensity', 'windStrength', 'gustStrength', 'animSpeed',
  'particles', 'fog', 'vegetation', 'mountains', 'architecture', 'moon',
];

export function findPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

/** Returns `current` with the look of preset `id` applied (unknown id -> unchanged). */
export function applyPreset(current: Settings, id: string): Settings {
  const p = findPreset(id);
  if (!p) return current;
  const patch: Record<string, unknown> = {};
  for (const k of LOOK_KEYS) patch[k] = (p.values as Record<string, unknown>)[k] ?? (DEFAULTS as unknown as Record<string, unknown>)[k];
  return merge({ ...current, preset: id }, patch);
}
