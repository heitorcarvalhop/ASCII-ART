import { SCHEMA, Settings, DEFAULTS } from '../config/Settings';
import { PRESETS } from '../config/Presets';
import { Engine } from '../engine/Engine';

const STORE_KEY = 'wwm.settings.v1';

/** Loads persisted user settings (dev panel only; Wallpaper Engine persists its own properties). */
export function loadStored(): Partial<Settings> {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Partial<Settings>) : {};
  } catch {
    return {};
  }
}

export function store(settings: Settings) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(settings));
  } catch {
    /* storage can be unavailable (private mode / sandbox) */
  }
}

/**
 * Hidden settings panel: toggle with F2 (or Ctrl+Shift+D). Not part of the wallpaper unless opened on purpose;
 * the screen never shows UI or FPS text otherwise.
 */
export function installDevPanel(engine: Engine) {
  const root = document.createElement('div');
  root.style.cssText =
    'position:fixed;top:12px;right:12px;width:300px;max-height:calc(100vh - 24px);overflow:auto;z-index:100;display:none;' +
    'background:rgba(8,8,8,.92);color:#d8d8d0;font:12px/1.35 Consolas,monospace;border:1px solid #333;padding:10px;cursor:default';
  document.body.appendChild(root);
  const inputs = new Map<string, HTMLInputElement | HTMLSelectElement>();
  const fpsEl = document.createElement('div');

  const commit = (patch: Partial<Record<keyof Settings, unknown>>) => {
    engine.update(patch);
    store(engine.settings);
    refresh();
  };

  const title = document.createElement('div');
  title.textContent = 'ECHOES OF THE WIND — settings (F2)';
  title.style.cssText = 'color:#e03440;margin-bottom:6px;font-weight:bold';
  root.appendChild(title);
  fpsEl.style.cssText = 'color:#888;margin-bottom:6px';
  root.appendChild(fpsEl);

  // preset selector + reset
  const presetRow = document.createElement('div');
  const presetSel = document.createElement('select');
  for (const p of PRESETS) presetSel.add(new Option(p.name, p.id));
  presetSel.onchange = () => commit({ preset: presetSel.value });
  const reset = document.createElement('button');
  reset.textContent = 'Reset';
  reset.onclick = () => {
    commit({ ...DEFAULTS });
  };
  const copy = document.createElement('button');
  copy.textContent = 'Copy JSON';
  copy.onclick = () => void navigator.clipboard?.writeText(JSON.stringify(engine.settings, null, 2));
  presetRow.append(presetSel, ' ', reset, ' ', copy);
  presetRow.style.marginBottom = '8px';
  root.appendChild(presetRow);

  let group = '';
  for (const f of SCHEMA) {
    if (f.group !== group) {
      group = f.group;
      const h = document.createElement('div');
      h.textContent = group.toUpperCase();
      h.style.cssText = 'margin:8px 0 2px;color:#777;letter-spacing:.08em';
      root.appendChild(h);
    }
    const row = document.createElement('label');
    row.style.cssText = 'display:grid;grid-template-columns:130px 1fr 44px;gap:6px;align-items:center;margin:1px 0';
    const name = document.createElement('span');
    name.textContent = f.label.replace(/ \(.*\)/, '');
    name.title = f.label;
    row.appendChild(name);
    const k = f.kind;
    let el: HTMLInputElement | HTMLSelectElement;
    const val = document.createElement('span');
    val.style.cssText = 'text-align:right;color:#888';
    if (k.type === 'number') {
      const i = document.createElement('input');
      i.type = 'range';
      i.min = String(k.min);
      i.max = String(k.max);
      i.step = String(k.step);
      i.oninput = () => commit({ [f.key]: Number(i.value) });
      el = i;
    } else if (k.type === 'bool') {
      const i = document.createElement('input');
      i.type = 'checkbox';
      i.onchange = () => commit({ [f.key]: i.checked });
      el = i;
    } else if (k.type === 'color') {
      const i = document.createElement('input');
      i.type = 'color';
      i.oninput = () => commit({ [f.key]: i.value });
      el = i;
    } else {
      const sel = document.createElement('select');
      k.options.forEach((o, idx) => sel.add(new Option(k.labels?.[idx] ?? o, o)));
      sel.onchange = () => commit({ [f.key]: sel.value });
      el = sel;
    }
    inputs.set(f.key, el);
    row.append(el, val);
    (row as HTMLElement & { _val?: HTMLElement })._val = val;
    root.appendChild(row);
  }

  function refresh() {
    const s = engine.settings as unknown as Record<string, unknown>;
    presetSel.value = engine.settings.preset;
    for (const f of SCHEMA) {
      const el = inputs.get(f.key)!;
      const v = s[f.key];
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = !!v;
      else el.value = String(v);
      const valEl = (el.parentElement as (HTMLElement & { _val?: HTMLElement }) | null)?._val;
      if (valEl && typeof v === 'number') valEl.textContent = v.toFixed(v < 10 ? 2 : 0);
    }
  }
  refresh();

  setInterval(() => {
    if (root.style.display !== 'none') fpsEl.textContent = `${engine.stats.fps.toFixed(0)} fps · ${engine.stats.frameMs.toFixed(1)} ms · ${engine.ascii.cols}×${engine.ascii.rows} cells`;
  }, 500);

  const toggle = () => {
    root.style.display = root.style.display === 'none' ? 'block' : 'none';
    document.body.style.cursor = root.style.display === 'none' ? 'none' : 'default';
    refresh();
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F2' || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd')) {
      e.preventDefault();
      toggle();
    }
  });
  return { toggle, refresh };
}
