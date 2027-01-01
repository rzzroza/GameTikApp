// Undian untuk perintah chat (batang ramalan, tarik kartu, ramalan...). Dideklarasikan tema di theme.json:
//   "draws": { "undian": { "perDay": true, "items": [ { "title": "...", "text": "..." } ] } }
// lalu arahkan satu perintah chat ke sana: "chatCommands": [{ "keywords": ["undian"], "action": "draw", "draw": "undian" }].
// perDay (bawaan): satu hasil tetap per orang per hari; bertanya lagi mengembalikan hasil yang sama (dengan flag again).

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export function createDraws() {
  const given = new Map(); // orang + hari + kunci set undian → item hasil undian

  function pick(draws, name, userId, now = new Date()) {
    const d = draws?.[name];
    const items = Array.isArray(d?.items) ? d.items : [];
    if (!items.length) return null;
    const day = now.toLocaleDateString('sv-SE');
    const key = `${userId}|${day}|${name}`;
    const i = d.perDay === false ? Math.floor(Math.random() * items.length) : hash(key) % items.length;
    const again = d.perDay !== false && given.has(key);
    given.set(key, true);
    if (given.size > 5000) given.delete(given.keys().next().value);
    return { name, n: i + 1, again, ...items[i] };
  }

  return { pick };
}
