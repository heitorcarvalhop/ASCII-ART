// Packages the Vite output (dist/) into a Wallpaper Engine "web" wallpaper folder:
//   release/NeonSolitudeV6_CyberpunkASCIICity/{index.html, assets/*, project.json, preview.jpg}
// project.json "properties" are generated from the same SCHEMA / PRESETS the runtime uses (single source of truth).
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, 'release', 'NeonSolitudeV6_CyberpunkASCIICity');

if (!existsSync(join(dist, 'index.html'))) throw new Error('dist/index.html not found - run `vite build` first');

// ---- load the TypeScript config modules through Vite (no duplicated schema)
const vite = await createServer({ root, logLevel: 'silent', server: { middlewareMode: true }, appType: 'custom', plugins: [] });
const S = await vite.ssrLoadModule('/src/config/Settings.ts');
const P = await vite.ssrLoadModule('/src/config/Presets.ts');
await vite.close();

// ---- clean output folder
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// ---- index.html: classic (non-module) script, no crossorigin attributes (file:// safe)
let html = readFileSync(join(dist, 'index.html'), 'utf8');
html = html
  .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
  .replace(/<script type="module" src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
  .replace(/<link rel="stylesheet" crossorigin /g, '<link rel="stylesheet" ')
  .replace(/<link rel="modulepreload"[^>]*>\s*/g, '');
if (/type="module"/.test(html)) throw new Error('module script still present in index.html');
writeFileSync(join(out, 'index.html'), html);
if (existsSync(join(dist, 'assets'))) cpSync(join(dist, 'assets'), join(out, 'assets'), { recursive: true });

// ---- project.json
const hexToWe = S.hexToWeColor;
const properties = {};
let order = 0;
const entry = (extra) => ({ order: order++, ...extra });

properties.preset = entry({
  text: 'Preset',
  type: 'combo',
  value: S.DEFAULTS.preset,
  options: P.PRESETS.map((p) => ({ label: p.name, value: p.id })),
});

for (const f of S.SCHEMA) {
  if (!f.we) continue;
  const def = S.DEFAULTS[f.key];
  const k = f.kind;
  if (k.type === 'number') {
    properties[f.key] = entry({ text: f.label, type: 'slider', value: def, min: k.min, max: k.max, step: k.step, editable: true });
  } else if (k.type === 'bool') {
    properties[f.key] = entry({ text: f.label, type: 'bool', value: def });
  } else if (k.type === 'color') {
    properties[f.key] = entry({ text: f.label, type: 'color', value: hexToWe(def) });
  } else if (k.type === 'enum') {
    properties[f.key] = entry({
      text: f.label,
      type: 'combo',
      value: String(def),
      options: k.options.map((o, i) => ({ label: k.labels?.[i] ?? (o === '0' ? 'Display rate' : o), value: o })),
    });
  }
}

const project = {
  file: 'index.html',
  title: 'Neon Solitude V6 - Cyberpunk ASCII City',
  type: 'web',
  description:
    'A procedural ASCII-art wallpaper (V5): a lone hooded, gas-masked mercenary in a dark leather jacket leans on a rooftop rail above a neon, rain-slick Asian cyberpunk city. ' +
    'Three presets (Neon Dusk, Electric Alley, Sakura Circuit), drawn entirely by code with no image assets of the scene.',
  preview: 'preview.jpg',
  tags: ['Sci-Fi', 'Cyberpunk', 'Abstract'],
  contentrating: 'Everyone',
  general: { properties },
};
writeFileSync(join(out, 'project.json'), JSON.stringify(project, null, 2));

// ---- preview image (captured from the running wallpaper by the capture endpoint, see docs/BUILD.md)
const preview = join(root, 'captures', 'preview.jpg');
if (existsSync(preview)) cpSync(preview, join(out, 'preview.jpg'));
else console.warn('WARNING: captures/preview.jpg missing - the package has no preview image');

// ---- licenses travel with the package
for (const f of ['THIRD_PARTY_LICENSES.md', 'README.md']) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f));

// ---- report
function size(dir) {
  let n = 0;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    n += statSync(p).isDirectory() ? size(p) : statSync(p).size;
  }
  return n;
}
const kb = (size(out) / 1024).toFixed(0);
console.log(`Wallpaper Engine package: ${out}`);
console.log(`  ${Object.keys(properties).length} properties, ${kb} KB total`);
