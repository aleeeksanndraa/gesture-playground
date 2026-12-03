// Trove · the phone page (after scanning the QR code). Choose a photo, see it in the glass piece, send it: it flies into
// the house. With ?slot=N (the QR inside the house's edit-piece screen) the photo goes into that empty place.
// Layout: the Figma frames "Stories_Project" 333-1545 (choosing) and 340-1586 (send to house). Only the photo upload:
// drawing happens on the big screen.
// What the photo shows (people, food, places …) is guessed quietly on the phone, for the coloured threads in the house.
import { CONFIG } from './config.js';
import { api } from './api.js';
import { guessTopic, warmUp } from './classify.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
let wantSlot = params.has('slot') && /^\d+$/.test(params.get('slot')) ? +params.get('slot') : null;
const state = { img: null, topic: null, panX: 0, panY: 0, guessing: null };
const words = {
  line: CONFIG.phoneLine || 'Choose an image that reminds you of home.',
  chosen: CONFIG.phoneChosenLine || CONFIG.phoneLine || 'Choose an image that reminds you of home.',
  sent: CONFIG.phoneSentLine || 'Your piece is flying to the house. Look up at the screen.',
};

let toastTimer = 0;
function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, ms); }
// the moments of the one screen: 'pick' (nothing chosen yet: one pill), 'chosen' (the photo in the piece: send it, or
// choose another), 'sent'. The wordmark, the heading, the piece and the first pill never move.
function stage(s) {
  $('#chooseBtn').hidden = s !== 'pick'; $('#send').hidden = s !== 'chosen'; $('#changeBtn').hidden = s !== 'chosen'; $('#again').hidden = s !== 'sent';
  $('#line').textContent = s === 'pick' ? words.line : s === 'chosen' ? words.chosen : words.sent;
}

// ---------- the glass piece: the same square stamp shape as in the house (js/house.js: STAMP, stampOutline) ----------
const STAMP = { tab: { hw: 0.046, h: 0.039 }, notch: { hw: 0.034, h: 0.039 }, at: [0.128, 0.377, 0.622, 0.870], top: 'NTNT', right: 'NTNT', bottom: 'TNTN', left: 'TNTN' };
function stampPoints(body) {                                         // the outline (y up) for a body of this width, centred on 0
  const h = body / 2, pts = [], seg = 10;
  const edge = (ax, ay, bx, by, kinds, rev) => {
    const dx = (bx - ax) / body, dy = (by - ay) / body, nx = dy, ny = -dx;
    const feats = STAMP.at.map((c, i) => ({ c: rev ? 1 - c : c, k: kinds[i] })).sort((p, q) => p.c - q.c);
    pts.push([ax, ay]);
    for (const { c, k } of feats) {
      const f = k === 'T' ? STAMP.tab : STAMP.notch, sgn = k === 'T' ? 1 : -1;
      for (let j = 0; j <= seg; j++) {
        const th = (j / seg) * Math.PI, along = (c - f.hw * Math.cos(th)) * body, out = sgn * f.h * Math.sin(th) * body;
        pts.push([ax + dx * along + nx * out, ay + dy * along + ny * out]);
      }
    }
  };
  edge(-h, -h, h, -h, STAMP.bottom, false); edge(h, -h, h, h, STAMP.right, true); edge(h, h, -h, h, STAMP.top, true); edge(-h, h, -h, -h, STAMP.left, false);
  return pts;
}
const TILT = -4.84 * Math.PI / 180;                                  // tilted as in the Figma
const BODY = 0.747;                                                  // the square body, as a part of the canvas (tabs and glow around it)
function stampPath(S) { const p = new Path2D(), b = S * BODY; stampPoints(b).forEach(([x, y], i) => i ? p.lineTo(x, -y) : p.moveTo(x, -y)); p.closePath(); return p; }

// the photo, cropped square (what the house shows)
const clampPan = (v, m) => Math.max(-m, Math.min(m, v));
function square(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), img = state.img;
  if (!img) return c;
  const k = Math.max(size / img.width, size / img.height), w = img.width * k, h = img.height * k;
  const mx = (w - size) / 2, my = (h - size) / 2;
  x.drawImage(img, -mx + clampPan(state.panX * size, mx), -my + clampPan(state.panY * size, my), w, h);
  return c;
}
// The glass of the "add a piece" screen (js/zoom.js): dark see-through glass with a faint iridescent film, a soft inner
// glow along the edge and a thin iridescent rim, plus a pink glow around it. A chosen photo fills the piece.
function drawPiece(canvas) {
  const ctx = canvas.getContext('2d'), S = canvas.width, b = S * BODY, path = stampPath(S), px = S / canvas.getBoundingClientRect().width || 2.5;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2); ctx.rotate(TILT);
  const rim = ctx.createLinearGradient(-b / 2, -b / 2, b / 2, b / 2);
  rim.addColorStop(0, '#ff9a62'); rim.addColorStop(0.4, '#ff5c9a'); rim.addColorStop(0.8, '#a77bff'); rim.addColorStop(1, '#6f9bff');
  ctx.save(); ctx.shadowColor = 'rgba(255, 130, 190, 0.55)'; ctx.shadowBlur = 26 * px;
  ctx.fillStyle = state.img ? '#1e0d14' : 'rgba(30, 13, 20, 0.7)'; ctx.fill(path); ctx.restore();
  ctx.save(); ctx.clip(path);
  if (state.img) { const big = Math.round(b * 1.1); ctx.drawImage(square(big), -big / 2, -big / 2, big, big); }
  const film = ctx.createLinearGradient(-b / 2, -b / 2, b / 2, b / 2);
  film.addColorStop(0, 'rgba(255, 217, 234, 0.1)'); film.addColorStop(0.5, 'rgba(255, 140, 188, 0.1)'); film.addColorStop(1, 'rgba(154, 107, 255, 0.1)');
  ctx.fillStyle = film; ctx.fillRect(-S / 2, -S / 2, S, S);
  ctx.filter = `blur(${(3 * px).toFixed(1)}px)`; ctx.globalAlpha = 0.25; ctx.lineWidth = 10 * px; ctx.strokeStyle = rim; ctx.stroke(path);   // the soft inner glow
  ctx.restore();
  ctx.lineWidth = 1.8 * px; ctx.strokeStyle = rim; ctx.stroke(path);                                                                    // the thin rim
}
const piece = $('#piece');
const redraw = () => requestAnimationFrame(() => drawPiece(piece));
addEventListener('resize', redraw);
document.fonts?.ready.then(redraw);

// drag the photo inside the piece to choose what shows
let drag = null;
piece.addEventListener('pointerdown', e => { if (!state.img || !$('#again').hidden) return; drag = { x: e.clientX, y: e.clientY }; piece.setPointerCapture(e.pointerId); });
piece.addEventListener('pointermove', e => {
  if (!drag) return;
  const px = piece.getBoundingClientRect().width * BODY;             // the piece on screen, in CSS pixels
  state.panX += (e.clientX - drag.x) / px; state.panY += (e.clientY - drag.y) / px; drag = { x: e.clientX, y: e.clientY };
  const img = state.img, s = Math.max(1 / img.width, 1 / img.height);
  state.panX = clampPan(state.panX, (img.width * s - 1) / 2); state.panY = clampPan(state.panY, (img.height * s - 1) / 2);
  redraw();
});
addEventListener('pointerup', () => { drag = null; });

// ---------- the photo ----------
function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));   // shrink big phone photos right away
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not open that photo')); };
    img.src = url;
  });
}
async function setPhoto(file) {
  if (!file) return;
  try {
    const img = await loadPhoto(file);
    state.img = img; state.panX = state.panY = 0; state.topic = null;
    stage('chosen'); redraw();
    state.guessing = guessTopic(square(320)).then(t => { if (state.img === img) state.topic = t; return t; });   // quietly, while they look
  } catch (e) { toast(e.message); }
}
for (const id of ['#photoIn', '#photoIn2']) $(id).addEventListener('change', e => { setPhoto(e.target.files[0]); e.target.value = ''; });

// ---------- send ----------
$('#send').addEventListener('click', async () => {
  if (!state.img) return;
  const btn = $('#send'); btn.disabled = true; btn.textContent = 'sending…'; document.body.classList.add('sending');
  try {
    if (!state.topic && state.guessing) await Promise.race([state.guessing, new Promise(r => setTimeout(r, 1500))]);
    await api.upload(square(512).toDataURL('image/jpeg', 0.86), { topic: state.topic || 'thing', slot: wantSlot });
    stage('sent'); if (navigator.vibrate) navigator.vibrate(30);
    piece.classList.remove('fly'); void piece.offsetWidth; piece.classList.add('fly');
  } catch (e) {
    toast(e.message === 'Failed to fetch' ? 'No connection to the house. Try again.' : e.message);
  } finally { btn.disabled = false; btn.textContent = CONFIG.phoneSendButton || 'Send it to the house'; document.body.classList.remove('sending'); }
});
$('#again').addEventListener('click', () => {
  state.img = null; state.topic = null; state.guessing = null; piece.classList.remove('fly');
  if (wantSlot != null) { wantSlot = null; history.replaceState(null, '', location.pathname); }   // the next photo finds its own place
  stage('pick'); redraw();
});

// ---------- start ----------
$('#heading').textContent = CONFIG.phoneHeading || 'Add a piece of your home';
$('#chooseBtn span').textContent = CONFIG.phoneChooseButton || 'choose your photo';
$('#send').textContent = CONFIG.phoneSendButton || 'Send it to the house';
$('#changeBtn span').textContent = CONFIG.phoneAnotherButton || 'Choose another photo';
$('#again').textContent = CONFIG.phoneAgainButton || 'add another photo';
stage('pick'); redraw();
warmUp();   // load the photo guesser while they choose
