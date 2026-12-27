// Validates a server address entered on the local setup screen.
// Returns the normalized base URL, or null when the input is not a usable http(s) server.
export function normalizeServerUrl(input) {
  let raw = String(input || '').trim();
  if (!raw) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `http://${raw}`;
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname || u.username || u.password) return null;
  u.hash = '';
  u.search = '';
  return u.origin + u.pathname.replace(/\/+$/, '');
}

export function serverTarget(url, token) {
  return `${url}/games${token ? `?token=${encodeURIComponent(token)}` : ''}`;
}

export function embeddedGamesUrl(base = 'http://127.0.0.1:3939') {
  return serverTarget(normalizeServerUrl(base) || 'http://127.0.0.1:3939', '');
}
