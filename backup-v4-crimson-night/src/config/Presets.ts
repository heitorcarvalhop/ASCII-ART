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
    name: 'Crimson Night',
    description: 'Absolute black, a deep crimson moon half hidden by a gnarled red tree, a lone swordsman, red grass in the fog.',
    values: {},
  },
  {
    id: 'midnight-wuxia',
    name: 'Midnight Wuxia',
    description: 'Blue-black night, a silver moon, cold layered fog; only the tree, the grass and the sash are red.',
    values: { scene: 'midnightWuxia', fog: 1.3, mountains: 1.1 },
  },
  {
    id: 'blood-moon',
    name: 'Blood Moon',
    description: 'A monumental blood-red moon over black silhouettes and dark vegetation, dramatic backlight.',
    values: { scene: 'bloodMoon', moon: 1.2, fog: 0.9, redIntensity: 1.1 },
  },
  {
    id: 'crimson-wind',
    name: 'Crimson Wind',
    description: 'Crimson Night in a storm of wind: grass bent flat, a flood of red leaves, streaming sash.',
    values: { windStrength: 1.6, gustStrength: 1.7, animSpeed: 1.15, redIntensity: 1.2, particles: 1.0, contrast: 2.0 },
  },
  {
    id: 'silent-warrior',
    name: 'Silent Warrior',
    description: 'Stillness: almost no wind or leaves, quiet fog, the warrior and the moon in a mostly empty frame.',
    values: { windStrength: 0.35, gustStrength: 0.2, animSpeed: 0.7, particles: 0.1, vegetation: 0.8, fog: 1.1, shadowIntensity: 1.2, redIntensity: 0.9 },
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
