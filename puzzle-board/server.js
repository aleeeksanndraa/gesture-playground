#!/usr/bin/env node
// Piece of Home: tiny server for the puzzle board.
// No npm install needed, only Node 18+.
//
//   node server.js              → board on http://localhost:8080, phones on the same Wi-Fi
//   TUNNEL=1 node server.js     → also opens a free public https link (needs `cloudflared`),
//                                  so phones can join over mobile data
//   PUBLIC_URL=https://… node server.js → use your own public address for the QR code
//   Double-click "Start Trove with phone link.command" → the server plus the public link, in one go
//
// The QR code's address can also be set in public/js/config.js (phoneAddress, publicLink).
//
// It does three things: serves the pages, stores the pieces phones send (in ./data), and pushes
// every new piece to the board live (Server-Sent Events).

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFileSync } = require('child_process');
const qrcode = require('./vendor/qrcode.js');

const PORT = Number(process.env.PORT || 8080);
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
// Two settings from public/js/config.js (the app's settings file), read as plain text:
//   phoneAddress: 'http://…'  → always use this address for phones / the QR code
//   publicLink:   'https://…' → the same, for a public address you already have
function setting(name) {
  try {
    const txt = fs.readFileSync(path.join(HERE, 'public', 'js', 'config.js'), 'utf8');
    const m = new RegExp(`^\\s*${name}\\s*:\\s*['"]([^'"]*)['"]`, 'm').exec(txt);
    return m ? m[1].trim().replace(/\/$/, '') : '';
  } catch { return ''; }
}
const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 2000 }); } catch { return ''; } };
// Which address phones should use. In order:
//   1. the Mac's Wi-Fi address (the network your phone is most likely on)
//   2. the Mac's own shared Wi-Fi (Internet Sharing): phones must JOIN the Mac's Wi-Fi network for it to work
//   3. the connection the laptop uses for the internet (for example a cable)
// VPNs and virtual adapters (utun, ipsec, vmnet, docker, …) are never used.
function lanInfo() {
  const nets = os.networkInterfaces();
  const v4 = name => (nets[name] || []).find(a => a.family === 'IPv4' && !a.internal);
  const virtual = /^(utun|ipsec|ppp|tun|tap|vmnet|vboxnet|docker|veth|llw|awdl|gif|stf|anpi|ap\d|lo)/;
  let wifi = 'en0';
  const ports = sh('networksetup', ['-listallhardwareports']);
  const m = /Hardware Port: (?:Wi-Fi|AirPort)\s*\nDevice: (\S+)/.exec(ports);
  if (m) wifi = m[1];
  if (v4(wifi)) return { ip: v4(wifi).address, kind: 'wifi', name: wifi };
  const share = Object.keys(nets).find(n => /^bridge\d/.test(n) && v4(n) && /member: ap\d/.test(sh('ifconfig', [n])));
  if (share) return { ip: v4(share).address, kind: 'sharing', name: share };
  const def = (/interface: (\S+)/.exec(sh('route', ['-n', 'get', 'default'])) || [])[1];
  if (def && !virtual.test(def) && v4(def)) return { ip: v4(def).address, kind: 'cable', name: def };
  const any = Object.keys(nets).find(n => !virtual.test(n) && !/^bridge/.test(n) && v4(n));
  return any ? { ip: v4(any).address, kind: 'other', name: any } : { ip: 'localhost', kind: 'none', name: 'none' };
}
let lan = lanInfo();
setInterval(() => { const before = phoneUrl(); lan = lanInfo(); if (phoneUrl() !== before) { broadcast('info', { phoneUrl: phoneUrl() }); console.log(`  The network changed. Phones now: ${phoneUrl()}`); } }, 15000);
const lanIp = () => lan.ip;
let publicBase = (process.env.PUBLIC_URL || setting('publicLink') || setting('phoneAddress') || '').replace(/\/$/, '') || null;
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
// URL prefix → folder. The hand tracking (MediaPipe + model + gesture code) is shared with the
// Doodle Away playground in the folder above, so it isn't copied twice.
const MOUNTS = [
  ['/pieces/', PIECES_DIR],
  ['/shared/', path.join(REPO, 'js')],
  ['/vendor/', path.join(REPO, 'vendor')],
  ['/models/', path.join(REPO, 'models')],
  ['/fonts/', path.join(REPO, 'fonts')],
  ['/', path.join(HERE, 'public')],
];
function serveStatic(req, res, urlPath) {
  if (urlPath === '/' ) urlPath = '/board.html';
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
    return res.end(qrSvg(phoneUrl()));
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
    console.log(`\n  Piece of Home is running.\n`);
    console.log(`  Board (open on the laptop):  http://localhost:${PORT}`);
    console.log(`  Phones (QR code on board):   ${phoneUrl()}`);
    if (!publicBase) {
      const why = {
        wifi: `This is the laptop's Wi-Fi address. Phones must be on the SAME Wi-Fi network.\n  University Wi-Fi (eduroam) usually blocks this: then use "Start Trove with phone link.command".`,
        sharing: `The laptop is not on Wi-Fi; it shares its internet as its own Wi-Fi network (Internet Sharing).\n  Phones must JOIN the laptop's Wi-Fi network first, or use "Start Trove with phone link.command".`,
        cable: `The laptop is not on Wi-Fi (it is on a cable). Phones on Wi-Fi or mobile data will most likely\n  NOT reach this. Use "Start Trove with phone link.command" instead.`,
        other: `This may not be reachable from a phone. Use "Start Trove with phone link.command" to be sure.`,
        none: `The laptop has no network. Phones cannot reach it.`,
      }[lan.kind];
      console.log(`  ${why}`);
    }
    console.log(`  ${pieces.length} pieces so far. Press Ctrl+C to stop.\n`);
    if (process.env.TUNNEL) startTunnel();
    else if (!publicBase) console.log(`  Test first: open ${phoneUrl()} on your phone. If it loads, the QR code works.\n`);
  });

// Optional: a free temporary https address via Cloudflare, so phones can use mobile data.
function startTunnel() {
  let proc;
  // cloudflared from the project's own tools folder (not saved in git), or one installed on the Mac
  const local = path.join(HERE, 'tools', 'cloudflared'), bin = fs.existsSync(local) ? local : 'cloudflared';
  console.log('  Opening the public link for phones (takes about 5-10 seconds)…');
  try { proc = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`]); }
  catch { return console.log('  (TUNNEL: cloudflared is not installed, see README)'); }
  proc.on('error', () => console.log('  (TUNNEL: cloudflared is not installed, see README)'));
  const look = buf => {
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(buf.toString());
    if (m && publicBase !== m[0]) {
      publicBase = m[0];
      const line = '='.repeat(Math.max(40, phoneUrl().length + 4));
      console.log(`\n  ${line}\n  OPEN THIS ON YOUR PHONE FIRST (any network, also mobile data):\n\n    ${phoneUrl()}\n\n  If it opens, the QR code on the board works too (it now shows this link).\n  The link is new every time you start. Close this window to stop.\n  ${line}\n`);
      broadcast('info', { phoneUrl: phoneUrl() });
    }
  };
  proc.stdout.on('data', look); proc.stderr.on('data', look);
  process.on('exit', () => proc.kill());
  process.on('SIGINT', () => process.exit());
}
