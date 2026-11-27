import { DEFAULTS, Settings, merge } from './Settings';

export interface Preset {
  id: string;
  name: string;
  description: string;
  /** overrides relative to the defaults */
  values: Partial<Settings>;
}

/**
 * Presets only change the look / atmosphere (including which composition is shown). Performance, layout and interaction
 * choices are kept from the user's current settings (see applyPreset) so switching mood never silently changes the FPS
 * cap or the protagonist's position.
 */
export const PRESETS: readonly Preset[] = [
  {
    id: 'neon-noir',
    name: 'Neon Noir',
    description: 'V6: deep black city, magenta and cyan neon, a few small warm highlights. The rooftop balcony.',
    values: {},
  },
  {
    id: 'neon-dusk',
    name: 'Neon Dusk',
    description: 'The V5 look: magenta, cyan and violet over a wet city, a lone figure on a rooftop balcony above the neon canyon.',
    values: { composition: 'balcony', palette: 'neonDusk' },
  },
  {
    id: 'electric-alley',
    name: 'Electric Alley',
    description: 'Electric blue, neon green and hot pink in a rain-slick alley: dense vertical signs, puddle reflections, air traffic.',
    values: { composition: 'alley', palette: 'electricAlley', rain: 0.7, reflections: 1.2, signs: 1.15, steam: 1.2 },
  },
  {
    id: 'sakura-circuit',
    name: 'Sakura Circuit',
    description: 'Neon pink, violet and soft red: the most Japanese of the three, paper lanterns and kana signs above a vertical city.',
    values: { composition: 'vertical', palette: 'sakuraCircuit', rain: 0.1, fog: 1.2, particles: 1.0, signs: 1.1 },
  },
  {
    id: 'kowloon-midnight',
    name: 'Kowloon Midnight',
    description: 'V6: night blue and violet atmosphere, red commercial lighting, amber windows. The rooftop balcony.',
    values: { composition: 'balcony', palette: 'kowloonMidnight', signs: 1.1 },
  },
  {
    id: 'tokyo-after-hours',
    name: 'Tokyo After Hours',
    description: 'V6: deep blue, neon pink and cyan, striking Japanese signs. The rooftop balcony.',
    values: { composition: 'balcony', palette: 'tokyoAfterHours', signs: 1.15 },
  },
];

/** Keys a preset is allowed to change. */
const LOOK_KEYS: (keyof Settings)[] = [
  'composition', 'palette', 'neon', 'saturation', 'brightness', 'contrast', 'gamma', 'lightIntensity', 'windStrength', 'animSpeed',
  'rain', 'steam', 'fog', 'signs', 'windows', 'traffic', 'reflections', 'particles',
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
