#!/usr/bin/env node
// Rasika's Trove house: a tiny server that runs ONLY on this laptop.
// Copied from ../puzzle-board/server.js and changed so it cannot touch the shared online database:
//
//   · Pieces (photos and drawings) are saved in ./data on this laptop, nowhere else.
//   · Every page it serves comes from ./public, which has no online database address or key.
//   · Every page is sent with a rule (Content-Security-Policy) that makes the browser refuse any
//     connection to another website, so even a changed address (?online) cannot reach it.
//
//   node server.js   → house on http://localhost:8095, phones on the same Wi-Fi
//
// Needs Node.js 18+, no npm install. The hand-tracking engine and model are read, unchanged,
// from the repository's shared ../vendor and ../models folders.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const qrcode = require('./vendor/qrcode.js');

const PORT = Number(process.env.PORT || 8095);
const HERE = __dirname;
const REPO = path.join(HERE, '..');
const DATA = path.join(HERE, 'data');
const PIECES_DIR = path.join(DATA, 'pieces');
const DB = path.join(DATA, 'pieces.json');
const MAX_UPLOAD = 4 * 1024 * 1024;

fs.mkdirSync(PIECES_DIR, { recursive: true });
let pieces = [];
try { pieces = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { pieces = []; }
const save = () => fs.writeFile(DB, JSON.stringify(pieces), () => {});

// ---------- addresses ----------
function lanIp() {
  const all = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal);
  const pref = all.find(a => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address));
  return (pref || all[0] || { address: 'localhost' }).address;
}
const publicBase = null;   // always this laptop's own Wi-Fi address
const phoneUrl = () => `${publicBase || `http://${lanIp()}:${PORT}`}/phone`;

// ---------- live updates ----------
const clients = new Set();
function broadcast(type, payload) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) res.write(msg);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 20000);

// ---------- static files ----------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.task': 'application/octet-stream',
  '.woff2': 'font/woff2',
};
// URL prefix → folder. Only the hand-tracking engine and model come from the shared repository
// folders (read only); everything else is this folder's own copy.
const MOUNTS = [
  ['/pieces/', PIECES_DIR],
  ['/vendor/', path.join(REPO, 'vendor')],
  ['/models/', path.join(REPO, 'models')],
  ['/', path.join(HERE, 'public')],
];
// The browser may only talk to this laptop server: no other website, so no online database.
const LOCAL_ONLY = "connect-src 'self' data: blob:; form-action 'self'";
function serveStatic(req, res, urlPath) {
  if (urlPath === '/' ) urlPath = '/house.html';
  if (urlPath === '/phone' || urlPath === '/phone/') urlPath = '/phone.html';
  if (urlPath === '/house' || urlPath === '/house/') urlPath = '/house.html';
  for (const [prefix, dir] of MOUNTS) {
    if (!urlPath.startsWith(prefix)) continue;
    const file = path.join(dir, decodeURIComponent(urlPath.slice(prefix.length)));
    if (!file.startsWith(dir)) break;                       // no ../ tricks
    return fs.stat(file, (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
      const long = prefix === '/pieces/' || prefix === '/vendor/' || prefix === '/models/';
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
        'Content-Length': st.size,
        'Cache-Control': long ? 'public, max-age=86400' : 'no-cache',
        'Content-Security-Policy': LOCAL_ONLY,
      });
      fs.createReadStream(file).pipe(res);
    });
  }
  res.writeHead(404); res.end('Not found');
}

// ---------- API ----------
const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#0b0d18"/></svg>`;
}

// the first place in the house that has no photo yet
function freeSlot() { const taken = new Set(pieces.map(q => q.slot)); let s = 0; while (taken.has(s)) s++; return s; }

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/api/info') return json(res, 200, { phoneUrl: phoneUrl(), count: pieces.length });
  if (p === '/api/next') return json(res, 200, { slot: freeSlot(), count: pieces.length });
  if (p === '/api/pieces' && req.method === 'GET') return json(res, 200, pieces);
  if (p === '/api/qr.svg') {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
    const u = url.searchParams.get('u');
    return res.end(qrSvg(u && u.startsWith(phoneUrl()) ? u : phoneUrl()));
  }
  if (p === '/api/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(`event: info\ndata: ${JSON.stringify({ phoneUrl: phoneUrl() })}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (p === '/api/pieces' && req.method === 'POST') {
    let body;
    try { body = JSON.parse((await readBody(req, MAX_UPLOAD)).toString('utf8')); }
    catch { return json(res, 413, { error: 'That picture is too big. Try again.' }); }
    const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(body && body.image || '');
    if (!m) return json(res, 400, { error: 'No picture in the upload.' });
    const buf = Buffer.from(m[2], 'base64');
    const id = (pieces.length ? pieces[pieces.length - 1].id : 0) + 1;
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const file = `${id}-${Date.now().toString(36)}.${ext}`;   // unique, also for a drawing over a piece
    fs.writeFileSync(path.join(PIECES_DIR, file), buf);
    const want = Number.isInteger(body.slot) && body.slot >= 0 && body.slot < 100000 ? body.slot : null;
    const topic = typeof body.topic === 'string' && /^[a-z]{2,16}$/.test(body.topic) ? body.topic : null;
    const taken = new Set(pieces.map(q => q.slot));
    if (body.redraw && want != null && taken.has(want)) {   // a drawing on a piece that is already there: replace its picture
      const old = pieces.find(q => q.slot === want);
      old.url = `/pieces/${file}`; old.redraw = true; save();
      broadcast('piece', old);
      console.log(`  ~ piece ${old.id} drawn on`);
      return json(res, 200, old);
    }
    const piece = { id, slot: want != null && !taken.has(want) ? want : freeSlot(), topic, url: `/pieces/${file}`, t: Date.now() };
    pieces.push(piece); save();
    broadcast('piece', piece);
    console.log(`  + piece ${id} (${Math.round(buf.length / 1024)} KB)`);
    return json(res, 200, piece);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res, p);
}

http.createServer((req, res) => handle(req, res).catch(err => { console.error(err); try { json(res, 500, { error: 'Server error' }); } catch {} }))
  .listen(PORT, () => {
    console.log(`\n  Rasika's Trove house is running (local only, no online database).\n`);
    console.log(`  House (open on the laptop):  http://localhost:${PORT}`);
    console.log(`  Phones (QR code on house):   ${phoneUrl()}`);
    console.log(`  ${pieces.length} pieces so far, saved in trove-rasika/data. Press Ctrl+C to stop.\n`);
  });
