// Where pieces come from and go to: ONLY the little server in this folder (../server.js),
// running on this laptop. Photos are saved in trove-rasika/data/ on the laptop.
//
// Rasika's copy: the shared online database (Supabase) has been removed on purpose. There is no
// online address or key anywhere in this folder, so nothing the house or a phone sends can reach
// it. The server also tells the browser to refuse any connection to another website.
//
// A piece is { id, slot, url, t, topic }: slot is its place in the house.

// Always false in this copy: never online.
export const online = false;

export const api = {
  async info() { return (await fetch('/api/info')).json(); },
  async next() { return (await (await fetch('/api/next', { cache: 'no-store' })).json()).slot; },
  async list() { return (await fetch('/api/pieces')).json(); },
  async upload(dataUrl, { topic = null, slot = null, redraw = false } = {}) {
    const r = await fetch('/api/pieces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: dataUrl, topic, slot, redraw }) });
    const piece = await r.json();
    if (!r.ok) throw new Error(piece.error || 'Could not send');
    return piece;
  },
  subscribe({ onPiece, onInfo, onOnline }) {
    let opened = false;
    const es = new EventSource('/api/stream');
    es.addEventListener('piece', e => onPiece(JSON.parse(e.data)));
    es.addEventListener('info', e => onInfo(JSON.parse(e.data).phoneUrl));
    es.onopen = () => { onOnline(true, opened); opened = true; };
    es.onerror = () => onOnline(false);
  },
  qr(url) { return '/api/qr.svg?u=' + encodeURIComponent(url); },
};
