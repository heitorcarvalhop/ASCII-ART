import { describe, it, expect } from 'vitest';
import { DEFAULTS, SCHEMA, coerce, merge, weColorToHex, hexToWeColor, Settings } from '../src/config/Settings';
import { PRESETS, applyPreset, findPreset } from '../src/config/Presets';
import { resolveWeBatch } from '../src/integrations/WallpaperEngine';

describe('settings schema', () => {
  it('has unique keys and a default for every field', () => {
    const keys = SCHEMA.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const f of SCHEMA) expect(DEFAULTS).toHaveProperty(f.key);
  });

  it('every default is valid under its own schema (round-trips through coerce unchanged)', () => {
    for (const f of SCHEMA) expect(coerce(f.key, DEFAULTS[f.key])).toBe(DEFAULTS[f.key]);
  });

  it('clamps numbers, converts enums/bools and rejects garbage', () => {
    expect(coerce('windStrength', 99)).toBe(2);
    expect(coerce('windStrength', -5)).toBe(0);
    expect(coerce('windStrength', '1.25')).toBe(1.25);
    expect(coerce('windStrength', 'abc')).toBeUndefined();
    expect(coerce('windStrength', NaN)).toBeUndefined();
    expect(coerce('fpsLimit', '30')).toBe(30);
    expect(coerce('fpsLimit', '31')).toBeUndefined();
    expect(coerce('quality', 'ultra')).toBe('ultra');
    expect(coerce('quality', 'extreme')).toBeUndefined();
    expect(coerce('powerSaving', 'true')).toBe(true);
    expect(coerce('powerSaving', 0)).toBe(false);
    expect(coerce('powerSaving', 'maybe')).toBeUndefined();
    expect(coerce('scarfColor', '#C41E2C')).toBe('#c41e2c');
    expect(coerce('scarfColor', 'red')).toBeUndefined();
  });

  it('merge ignores unknown keys and invalid values', () => {
    const s = merge(DEFAULTS, { fog: 0.5, nonsense: 1, quality: 'bad', charSize: 100 } as never);
    expect(s.fog).toBe(0.5);
    expect(s.quality).toBe(DEFAULTS.quality);
    expect(s.charSize).toBe(14); // clamped to schema max
    expect((s as unknown as Record<string, unknown>).nonsense).toBeUndefined();
  });

  it('converts Wallpaper Engine colours both ways', () => {
    expect(weColorToHex('1 0 0')).toBe('#ff0000');
    expect(weColorToHex('0.7686 0.1176 0.1725')).toBe('#c41e2c');
    expect(weColorToHex('garbage')).toBeUndefined();
    expect(weColorToHex('2 -1 0.5')).toBe('#ff0080'); // clamped
    expect(weColorToHex(hexToWeColor('#c41e2c'))).toBe('#c41e2c');
  });
});

describe('presets', () => {
  it('provides the three chromatic presets, Crimson Wind and Silent Warrior', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(['original', 'midnight-wuxia', 'blood-moon', 'crimson-wind', 'silent-warrior']);
    expect(findPreset('original')?.values).toEqual({});
  });

  it('only contains valid values', () => {
    for (const p of PRESETS)
      for (const [k, v] of Object.entries(p.values)) expect(coerce(k as keyof Settings, v), `${p.id}.${k}`).toBe(v);
  });

  it('applying Original restores the reference look', () => {
    for (const p of PRESETS) {
      const back = applyPreset(applyPreset(DEFAULTS, p.id), 'original');
      expect(back).toEqual({ ...DEFAULTS, preset: 'original' });
    }
  });

  it('never changes performance, layout or interaction settings', () => {
    const custom: Settings = { ...DEFAULTS, fpsLimit: 30, quality: 'low', scale: 1.2, posX: 0.2, mouseInteraction: true, scarfColor: '#112233', charSize: 9 };
    for (const p of PRESETS) {
      const s = applyPreset(custom, p.id);
      for (const k of ['fpsLimit', 'quality', 'powerSaving', 'scale', 'posX', 'posY', 'mouseInteraction', 'parallax', 'scarfColor', 'charSize', 'charset'] as const)
        expect(s[k]).toBe(custom[k]);
    }
  });

  it('Silent Warrior is calmer than Original and Crimson Wind is windier', () => {
    const silent = applyPreset(DEFAULTS, 'silent-warrior');
    const crimson = applyPreset(DEFAULTS, 'crimson-wind');
    expect(silent.windStrength).toBeLessThan(DEFAULTS.windStrength);
    expect(silent.particles).toBeLessThan(DEFAULTS.particles);
    expect(crimson.windStrength).toBeGreaterThan(DEFAULTS.windStrength);
  });

  it('unknown preset id leaves settings untouched', () => {
    expect(applyPreset(DEFAULTS, 'does-not-exist')).toBe(DEFAULTS);
  });
});

describe('Wallpaper Engine property batches', () => {
  it('applies a single changed property', () => {
    expect(resolveWeBatch({ fog: { value: 0.4 } })).toEqual({ fog: 0.4 });
  });

  it('converts colour and combo values and drops unknown / invalid ones', () => {
    const p = resolveWeBatch({
      scarfColor: { value: '0.0 0.0 1.0' },
      fpsLimit: { value: '30' },
      bogus: { value: 1 },
      quality: { value: 'nope' },
    });
    expect(p).toEqual({ scarfColor: '#0000ff', fpsLimit: 30 });
  });

  it('start-up batch with a non-default preset keeps the preset look (drops values equal to project defaults)', () => {
    const p = resolveWeBatch({
      preset: { value: 'midnight-wuxia' },
      mountains: { value: DEFAULTS.mountains }, // untouched slider, must not undo the preset
      windStrength: { value: 1.7 }, // user-modified slider, must be kept
    });
    expect(p).toEqual({ preset: 'midnight-wuxia', windStrength: 1.7 });
  });

  it('start-up batch with the Original preset applies everything', () => {
    const p = resolveWeBatch({ preset: { value: 'original' }, mountains: { value: DEFAULTS.mountains } });
    expect(p).toEqual({ preset: 'original', mountains: DEFAULTS.mountains });
  });

  it('a later explicit change equal to a default is still applied', () => {
    expect(resolveWeBatch({ mountains: { value: DEFAULTS.mountains } })).toEqual({ mountains: DEFAULTS.mountains });
  });
});

describe('scene composition setting', () => {
  it('every preset only uses a valid scene and the three scenes are selectable', async () => {
    const { SCHEMA, coerce } = await import('../src/config/Settings');
    const f = SCHEMA.find((x) => x.key === 'scene');
    expect(f && f.kind.type === 'enum' ? f.kind.options : []).toEqual(['crimsonNight', 'midnightWuxia', 'bloodMoon']);
    expect(coerce('scene', 'bloodMoon')).toBe('bloodMoon');
    expect(coerce('scene', 'nope')).toBeUndefined();
    for (const p of PRESETS) if (p.values.scene) expect(['crimsonNight', 'midnightWuxia', 'bloodMoon']).toContain(p.values.scene);
  });
  it('applying a preset switches the painted scene', () => {
    expect(applyPreset(DEFAULTS, 'midnight-wuxia').scene).toBe('midnightWuxia')
    expect(applyPreset(DEFAULTS, 'blood-moon').scene).toBe('bloodMoon');
    expect(applyPreset(applyPreset(DEFAULTS, 'midnight-wuxia'), 'original').scene).toBe(DEFAULTS.scene);
  });
});
