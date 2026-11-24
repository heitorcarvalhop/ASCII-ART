import { SCHEMA, Settings, DEFAULTS, weColorToHex, coerce } from '../config/Settings';
import type { Engine } from '../engine/Engine';

export interface WeProperty {
  value: unknown;
}
export type WeProps = Record<string, WeProperty | undefined>;

const KNOWN = new Set<string>([...SCHEMA.map((f) => f.key as string), 'preset']);
const COLOR_KEYS = new Set(SCHEMA.filter((f) => f.kind.type === 'color').map((f) => f.key as string));

/**
 * Turns a Wallpaper Engine property batch into a Settings patch (pure function, unit-tested).
 *
 * WE sends every property on load but only the changed one afterwards. A preset therefore needs care: when a batch
 * carries a non-default preset *together with* other properties (= wallpaper start-up), properties still equal to the
 * project defaults are dropped, otherwise they would silently undo the preset's look. Explicit single changes
 * (the user dragging a slider later) are always applied.
 */
export function resolveWeBatch(props: WeProps): Record<string, unknown> {
  const keys = Object.keys(props).filter((k) => KNOWN.has(k) && props[k] !== undefined);
  const presetValue = props.preset?.value;
  const startup = typeof presetValue === 'string' && presetValue !== DEFAULTS.preset && keys.length > 1;
  const patch: Record<string, unknown> = {};
  for (const key of keys) {
    let v = props[key]!.value;
    if (COLOR_KEYS.has(key) && typeof v === 'string') v = weColorToHex(v);
    if (v === undefined) continue;
    if (key !== 'preset') {
      const c = coerce(key as keyof Settings, v);
      if (c === undefined) continue;
      if (startup && c === (DEFAULTS as unknown as Record<string, unknown>)[key]) continue;
      v = c;
    }
    patch[key] = v;
  }
  return patch;
}

/**
 * Wallpaper Engine bridge. WE (CEF) calls `window.wallpaperPropertyListener.applyUserProperties(props)`,
 * `applyGeneralProperties({fps})` and `setPaused(bool)`. Property keys in project.json are exactly the Settings keys
 * (generated from SCHEMA by scripts/package-we.mjs).
 */
export function installWallpaperEngine(engine: Engine, onChange?: (patch: Record<string, unknown>) => void) {
  const w = window as unknown as { wallpaperPropertyListener?: unknown };
  w.wallpaperPropertyListener = {
    applyUserProperties(props: WeProps) {
      const patch = resolveWeBatch(props);
      if (Object.keys(patch).length) {
        engine.update(patch);
        onChange?.(patch);
      }
    },
    applyGeneralProperties(general: { fps?: number }) {
      // WE tells wallpapers the user's global FPS target; never render faster than that
      if (typeof general.fps === 'number' && general.fps > 0) engine.hostFpsCap = general.fps;
    },
    setPaused(paused: boolean) {
      engine.setPaused(!!paused);
    },
  };
}
