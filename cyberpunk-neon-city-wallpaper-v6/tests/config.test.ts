import { describe, it, expect } from 'vitest';
import { DEFAULTS, SCHEMA, coerce, merge, weColorToHex, hexToWeColor, Settings } from '../src/config/Settings';
import { PRESETS, applyPreset, findPreset } from '../src/config/Presets';
import { PALETTES, PALETTE_IDS } from '../src/config/Palettes';
import { COMPOSITIONS } from '../src/city/Compositions';
import { HERO_ATLAS_SIZE, HERO_LAYERS } from '../src/character/sprite/heroData';
import { WORDS, WORD_LENS } from '../src/city/SignAtlas';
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
    expect(coerce('composition', 'alley')).toBe('alley');
    expect(coerce('composition', 'forest')).toBeUndefined();
    expect(coerce('palette', 'sakuraCircuit')).toBe('sakuraCircuit');
    expect(coerce('palette', 'beige')).toBeUndefined();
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

describe('palettes and compositions', () => {
  it('has the three public compositions, the V5 design studies and six palettes (three V5, three V6 colour directions)', () => {
    expect(Object.keys(COMPOSITIONS).sort()).toEqual(['alley', 'balcony', 'studyA', 'studyB', 'studyC', 'vertical']);
    expect(PALETTE_IDS.sort()).toEqual(['electricAlley', 'kowloonMidnight', 'neonDusk', 'neonNoir', 'sakuraCircuit', 'tokyoAfterHours']);
  });

  it('every composition has five or six city layers, a hero inside the frame and valid layer parameters', () => {
    for (const c of Object.values(COMPOSITIONS).filter((k) => !k.id.startsWith('study'))) {
      expect(c.layers.length).toBeGreaterThanOrEqual(5);
      expect(c.layers.length).toBeLessThanOrEqual(6);
      expect(c.hero.x).toBeGreaterThan(0);
      expect(c.hero.x).toBeLessThan(1);
      expect(c.hero.y).toBeGreaterThan(0.4);
      expect(c.hero.y).toBeLessThan(1);
      expect(c.hero.h).toBeGreaterThan(0.2);
      for (const l of c.layers) {
        expect(l.hMax).toBeGreaterThanOrEqual(l.hMin);
        expect(l.W).toBeGreaterThan(0);
        expect(l.thr).toBeGreaterThan(0);
        expect(l.haze).toBeGreaterThanOrEqual(0);
        expect(l.haze).toBeLessThanOrEqual(1);
      }
      // far layers are hazier than near ones (atmospheric depth)
      expect(c.layers[0].haze).toBeGreaterThan(c.layers[4].haze);
      // far layers move less than near ones (parallax depth)
      expect(c.layers[0].parallax).toBeLessThan(c.layers[4].parallax);
    }
  });

  it('every palette defines five neon colours and the hero lights', () => {
    for (const p of Object.values(PALETTES)) {
      expect(p.neon).toHaveLength(5);
      expect(p.keyL).toBeDefined();
      expect(p.rimLight).toBeDefined();
      expect(p.fill).toBeDefined();
    }
  });
});

describe('protagonist sprite data', () => {
  it('lists the painted layers back to front, each inside the atlas', () => {
    const names = HERO_LAYERS.map((l) => l.name);
    expect(names).toEqual(['arm_far', 'pack', 'jacket', 'collar', 'head', 'hair', 'mask', 'hose', 'sleeve']);
    expect(names).toContain('mask');
    expect(names).toContain('hose');
    for (const l of HERO_LAYERS) {
      expect(l.rx + l.w).toBeLessThanOrEqual(HERO_ATLAS_SIZE[0]);
      expect(l.ry + l.h).toBeLessThanOrEqual(HERO_ATLAS_SIZE[1]);
      expect(l.w).toBeGreaterThan(0);
      expect(l.h).toBeGreaterThan(0);
      expect([0, 1, 2, 3]).toContain(l.mode);
    }
  });
});

describe('presets', () => {
  it('provides the V6 colour directions (Neon Noir first) and the V5 looks', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(['neon-noir', 'neon-dusk', 'electric-alley', 'sakura-circuit', 'kowloon-midnight', 'tokyo-after-hours']);
    expect(findPreset('neon-noir')?.values).toEqual({});
  });

  it('only contains valid values', () => {
    for (const p of PRESETS)
      for (const [k, v] of Object.entries(p.values)) expect(coerce(k as keyof Settings, v), `${p.id}.${k}`).toBe(v);
  });

  it('each preset selects its own composition and palette; Neon Noir is the default look', () => {
    expect(DEFAULTS.preset).toBe('neon-noir');
    expect(DEFAULTS.palette).toBe('neonNoir');
    expect(DEFAULTS.composition).toBe('balcony');
    expect(applyPreset(DEFAULTS, 'electric-alley')).toMatchObject({ composition: 'alley', palette: 'electricAlley' });
    expect(applyPreset(DEFAULTS, 'sakura-circuit')).toMatchObject({ composition: 'vertical', palette: 'sakuraCircuit' });
    expect(applyPreset(DEFAULTS, 'kowloon-midnight')).toMatchObject({ composition: 'balcony', palette: 'kowloonMidnight' });
    expect(applyPreset(DEFAULTS, 'tokyo-after-hours')).toMatchObject({ composition: 'balcony', palette: 'tokyoAfterHours' });
    expect(applyPreset(DEFAULTS, 'neon-dusk')).toMatchObject({ composition: 'balcony', palette: 'neonDusk' });
  });

  it('applying Neon Noir restores the default look from any other preset', () => {
    for (const p of PRESETS) {
      const back = applyPreset(applyPreset(DEFAULTS, p.id), 'neon-noir');
      expect(back).toEqual({ ...DEFAULTS, preset: 'neon-noir' });
    }
  });

  it('never changes performance, layout or interaction settings', () => {
    const custom: Settings = { ...DEFAULTS, fpsLimit: 30, quality: 'low', scale: 1.2, posX: 0.2, mouseInteraction: true, charSize: 9 };
    for (const p of PRESETS) {
      const s = applyPreset(custom, p.id);
      for (const k of ['fpsLimit', 'quality', 'powerSaving', 'scale', 'posX', 'posY', 'mouseInteraction', 'parallax', 'charSize', 'charset'] as const)
        expect(s[k]).toBe(custom[k]);
    }
  });

  it('Electric Alley is rainier than Neon Dusk and Sakura Circuit is drier', () => {
    expect(applyPreset(DEFAULTS, 'electric-alley').rain).toBeGreaterThan(DEFAULTS.rain);
    expect(applyPreset(DEFAULTS, 'sakura-circuit').rain).toBeLessThan(DEFAULTS.rain);
  });

  it('unknown preset id leaves settings untouched', () => {
    expect(applyPreset(DEFAULTS, 'does-not-exist')).toBe(DEFAULTS);
  });
});

describe('Wallpaper Engine property batches', () => {
  it('applies a single changed property', () => {
    expect(resolveWeBatch({ fog: { value: 0.4 } })).toEqual({ fog: 0.4 });
  });

  it('converts combo values and drops unknown / invalid ones', () => {
    const p = resolveWeBatch({ fpsLimit: { value: '30' }, bogus: { value: 1 }, quality: { value: 'nope' } });
    expect(p).toEqual({ fpsLimit: 30 });
  });

  it('start-up batch with a non-default preset keeps the preset look (drops values equal to project defaults)', () => {
    const p = resolveWeBatch({
      preset: { value: 'electric-alley' },
      rain: { value: DEFAULTS.rain }, // untouched slider, must not undo the preset's rain
      windStrength: { value: 1.7 }, // user-modified slider, must be kept
    });
    expect(p).toEqual({ preset: 'electric-alley', windStrength: 1.7 });
  });

  it('start-up batch with the default preset applies everything', () => {
    const p = resolveWeBatch({ preset: { value: 'neon-noir' }, rain: { value: DEFAULTS.rain } });
    expect(p).toEqual({ preset: 'neon-noir', rain: DEFAULTS.rain });
  });

  it('a later explicit change equal to a default is still applied', () => {
    expect(resolveWeBatch({ rain: { value: DEFAULTS.rain } })).toEqual({ rain: DEFAULTS.rain });
  });
});

describe('V2 art direction', () => {
  it('Neon Dusk uses the brief palette anchors', () => {
    const p = PALETTES.neonDusk;
    expect(p.skyTop).toBe(0x030509);
    expect(p.bodyFar).toBe(0x14132d);
    expect(p.neon[0]).toBe(0xe62a8a);
    expect(p.neon[1]).toBe(0x08b8c8);
    expect(p.neon[3]).toBe(0xffb64a);
    expect(p.neon[4]).toBe(0xdcecf2);
  });
  it('signs spell real words (no random glyph soup) and fit the atlas row', () => {
    expect(WORDS.length).toBeGreaterThan(10);
    expect(WORDS).toContain('夜市');
    expect(WORDS).toContain('電脳');
    for (let i = 0; i < WORDS.length; i++) {
      expect(WORD_LENS[i]).toBeGreaterThan(0);
      expect(WORD_LENS[i]).toBeLessThanOrEqual(16);
    }
  });
  it('the balcony keeps a clear dark corridor behind the protagonist', () => {
    const mid = COMPOSITIONS.balcony.layers.find((l) => l.name === 'mid1')!;
    expect(mid.clearHalf).toBeGreaterThan(0);
  });
});

describe('V3 composition', () => {
  it('the balcony has a lower-city layer and a larger protagonist on the right third', () => {
    const c = COMPOSITIONS.balcony;
    expect(c.layers.some((l) => l.name === 'low')).toBe(true);
    expect(c.hero.h).toBeGreaterThanOrEqual(0.7);
    expect(c.hero.x).toBeGreaterThan(0.66);
  });
  it('city layers are dense (few empty lots) so buildings read as a continuous fabric', () => {
    for (const l of COMPOSITIONS.balcony.layers) expect(l.gap).toBeLessThanOrEqual(0.42);
    const mids = COMPOSITIONS.balcony.layers.filter((l) => l.name === 'mid1' || l.name === 'mid2');
    for (const l of mids) expect(l.gap).toBeLessThanOrEqual(0.1);
  });
});

describe('V4 materiality (shader sources)', () => {
  it('the city shader has five wall materials, light spill on walls, sign mounting and mist', async () => {
    const { CITY_FRAG, ATMOS_FRAG } = await import('../src/city/glsl');
    expect(CITY_FRAG).toContain('vec3 wallMat(');
    for (const m of ['concrete', 'corrugated metal', 'glass curtain wall', 'brick', 'timber']) expect(CITY_FRAG).toContain(m);
    expect(CITY_FRAG).toContain('inout vec3 spill');
    expect(CITY_FRAG).toContain('brackets');
    expect(CITY_FRAG).toContain('float mist');
    // rain cycle is expressed in screen heights and falls downwards (time added, not subtracted)
    expect(ATMOS_FRAG).toContain('(p.y + uTime * fall) / per');
  });
  it('the foreground wall is a material (brushed steel, bolts) lit by the sign colours', async () => {
    const { STAGE_FRAG } = await import('../src/city/stage');
    expect(STAGE_FRAG).toContain('brush');
    expect(STAGE_FRAG).toContain('bolt');
  });
});

describe('V5 pixel-art architecture', () => {
  it('the city shader paints on a fixed pixel grid with a Bayer dither and a component kit', async () => {
    const { CITY_FRAG } = await import('../src/city/glsl');
    expect(CITY_FRAG).toContain('const float PIX');
    expect(CITY_FRAG).toContain('float bayer4(');
    expect(CITY_FRAG).toContain('vec3 archFacade(');
    expect(CITY_FRAG).toContain('int archType(');
    for (const part of ['balcony with railing', 'air-conditioner', 'awning', 'parapet', 'water tank', 'lattice']) expect(CITY_FRAG).toContain(part);
  });
  it('signs keep the un-snapped coordinate so the lettering stays legible', async () => {
    const { CITY_FRAG } = await import('../src/city/glsl');
    expect(CITY_FRAG).toContain('signOf(pIn, j');
  });
  it('the elevated train is a five-car pixel-art train with a catenary, drawn behind the nearest layer', async () => {
    const { STAGE_FRAG } = await import('../src/city/stage');
    expect(STAGE_FRAG).toContain('const int N = 5;');
    expect(STAGE_FRAG).toContain('catenary');
    expect(STAGE_FRAG).toContain('pantograph');
  });
  it('study compositions are accepted by the settings coercion but are not offered in the Wallpaper Engine panel', () => {
    expect(coerce('composition', 'studyA')).toBe('studyA');
    expect(coerce('composition', 'studyZ')).toBeUndefined();
    const f = SCHEMA.find((x) => x.key === 'composition')!;
    expect((f.kind as unknown as { options: string[] }).options).toEqual(['balcony', 'alley', 'vertical']);
  });
  it('traditional shophouse lots are low and pagodas appear only on them', async () => {
    const { CITY_FRAG } = await import('../src/city/glsl');
    expect(CITY_FRAG).toContain('rrj >= 0.52 && rrj < 0.66');
    expect(CITY_FRAG).toContain('rrk >= 0.66');
  });
});

describe('V6 art direction', () => {
  it('landmark signs use signature words that exist in the sign atlas (indices match the shader)', async () => {
    const { WORDS } = await import('../src/city/SignAtlas');
    const sig = [0, 4, 3, 7, 16, 18].map((i) => WORDS[i]);
    expect(sig).toEqual(['夜市', '新世界', '龍', 'ラーメン', '電脳街', '大酒店']);
  });
  it('the three colour directions stay predominantly dark (sky and bodies)', () => {
    const lum = (h: number) => (((h >> 16) & 255) * 0.2126 + ((h >> 8) & 255) * 0.7152 + (h & 255) * 0.0722) / 255;
    for (const id of ['neonNoir', 'kowloonMidnight', 'tokyoAfterHours'] as const) {
      const p = PALETTES[id];
      expect(lum(p.skyTop), id).toBeLessThan(0.05);
      expect(lum(p.bodyFar), id).toBeLessThan(0.15);
      expect(lum(p.haze), id).toBeLessThan(0.2);
    }
  });
  it('far layers are wider than in V5 and have no empty lots (bulkier skyline)', () => {
    const [far2, far1, mid2] = COMPOSITIONS.balcony.layers;
    expect(far2.W).toBeGreaterThanOrEqual(0.1);
    expect(far1.W).toBeGreaterThanOrEqual(0.13);
    expect(mid2.W).toBeGreaterThanOrEqual(0.15);
    expect(far2.gap + far1.gap).toBe(0);
  });
});
