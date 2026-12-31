// Load a theme from themes/<id>/: theme.json (content, rules, voice...) + scene.json (scene layout).

import fs from 'node:fs';
import path from 'node:path';

const readJson = (f, fallback = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fallback; } };

/** Themes in one or more folders (the first folder wins on duplicate names). Each theme carries the `dir` that contains it. */
export function listThemes(dirs) {
  const seen = new Map();
  for (const dir of [].concat(dirs)) {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const d of entries) {
      if (!d.isDirectory() || d.name.startsWith('_') || d.name.startsWith('.') || seen.has(d.name)) continue;
      const t = readJson(path.join(dir, d.name, 'theme.json'));
      // `accent` dipakai kartu Game untuk pita pratinjau. Hanya satu warna yang dikirim;
      // `colors` penuh tetap di server karena isinya detail overlay (panel, glow, border).
      // Nilainya masuk ke style halaman sebagai CSS custom property, jadi hanya hex yang diterima:
      // nama warna, gradien, atau angka akan menyuntikkan teks sembarang ke sana.
      const accent = typeof t?.colors?.accent === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(t.colors.accent.trim())
        ? t.colors.accent.trim().toLowerCase()
        : null;
      if (t) seen.set(d.name, { id: d.name, name: t.name || d.name, description: t.description || '', template: Boolean(t.template), accent, dir: path.join(dir, d.name) });
    }
  }
  return [...seen.values()];
}

// Kit settings added to every theme (if a theme declares the same id, the theme's version is used)
const STANDARD_SETTINGS = [
  { id: 'voiceEnabled', label: 'Suara pembaca nama', type: 'toggle', default: true },
  { id: 'voiceVolume', label: 'Volume suara pembaca', type: 'range', min: 0, max: 100, default: 90, unit: '%' },
  { id: 'musicVolume', label: 'Volume musik latar', type: 'range', min: 0, max: 100, default: 30, unit: '%' },
  { id: 'sfxVolume', label: 'Volume efek suara', type: 'range', min: 0, max: 100, default: 60, unit: '%' },
  { id: 'ambientFx', label: 'Efek lingkungan (asap, partikel jatuh, sinar)', type: 'toggle', default: true },
  { id: 'cameraFx', label: 'Zoom kamera ke pengirim gift besar', type: 'toggle', default: true },
  { id: 'chroma', label: 'Latar hijau untuk chroma key OBS', type: 'toggle', default: false },
  { id: 'periodicEnabled', label: 'Konten berkala saat chat sepi', type: 'toggle', default: true },
];

export function loadTheme(dirs, id) {
  const all = listThemes(dirs);
  const found = all.find((t) => t.id === id) || all.find((t) => !t.template) || all[0];
  if (!found) throw new Error(`Tidak ada tema di ${[].concat(dirs).join(', ')}`);
  if (found.id !== id) console.warn(`[theme] "${id}" tidak ditemukan, memakai "${found.id}"`);
  const pick = found.id, dir = found.dir;
  const t = readJson(path.join(dir, 'theme.json'), {});
  const own = Array.isArray(t.settings) ? t.settings : [];
  return {
    id: pick,
    dir,
    name: t.name || pick,
    width: t.width || 1080,
    height: t.height || 1920,
    actions: Array.isArray(t.actions) && t.actions.length ? t.actions : [{ id: 'default', label: 'Default' }],
    titles: t.titles || [],
    goals: t.goals || [],
    rules: t.rules || {},
    text: t.text || {},
    settings: [...own, ...STANDARD_SETTINGS.filter((s) => !own.some((o) => o.id === s.id))],
    voice: t.voice || {},
    periodic: t.periodic || {},
    prompts: t.prompts || {},
    draws: t.draws || {},
    // overlay-only fields, passed through unchanged by the server
    characters: t.characters || [],
    animations: t.animations || {},
    npcs: t.npcs || [],
    hud: t.hud || {},
    colors: t.colors || {},
    sounds: t.sounds || {},
    bigGift: t.bigGift || {},
    reactions: t.reactions || {},
    ai: t.ai || {},
    hosts: t.hosts || [],
    // Tata letak host untuk layar miring; dibaca server sebagai hosts-landscape.
    'hosts-landscape': t['hosts-landscape'] || null,
    scene: readJson(path.join(dir, 'scene.json'), {}),
    // Tata letak alternatif per orientasi. `scene.json` = portrait (bawaan),
    // `scene-landscape.json` = miring. Isinya boleh menimpa width/height/renderer
    // dan punya hosts sendiri.
    sceneLandscape: readJson(path.join(dir, 'scene-landscape.json'), null),
  };
}

/** Copy of setting values safe to send to the overlay: secret settings never leave the server. */
export function redactSettings(theme, values = {}) {
  const out = { ...values };
  for (const f of theme.settings) if (f.secret) out[f.id] = values[f.id] ? '********' : '';
  return out;
}

/** Theme setting values: defaults from theme.json, overridden by saved values (only declared keys are accepted). */
export function settingValues(theme, saved = {}) {
  const out = {};
  for (const f of theme.settings) {
    let v = saved[f.id] ?? f.default;
    if (f.type === 'range') v = Math.min(f.max ?? 100, Math.max(f.min ?? 0, Number(v) || 0));
    else if (f.type === 'toggle') v = Boolean(v);
    else if (f.type === 'select') v = (f.options || []).some((o) => o.value === v) ? v : f.default;
    else v = String(v ?? '').slice(0, 500);
    out[f.id] = v;
  }
  return out;
}
