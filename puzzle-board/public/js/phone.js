// Trove · the phone page (after scanning the QR code). Choose a photo, see it in the glass piece, send it: it flies into
// the house. With ?slot=N (the QR inside the house's edit-piece screen) the photo goes into that empty place.
// Two moments: nothing chosen ("Upload a memory" on the piece), and a photo in the piece (Draw, Undo, Delete, choose
// another, send). Draw: the finger draws glowing lines on the piece, over the photo; they go to the house with it.
// Delete empties the piece (photo and drawing) and goes back to the first moment.
// What the photo shows (people, food, places …) is guessed quietly on the phone, for the coloured threads in the house.
import { CONFIG } from './config.js';
import { api } from './api.js';
import { guessTopic, warmUp } from './classify.js';
import { createPiece3D } from './piece3d.js';
import { stampOutline } from './glass.js';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
let wantSlot = params.has('slot') && /^\d+$/.test(params.get('slot')) ? +params.get('slot') : null;
const state = { img: null, topic: null, panX: 0, panY: 0, zoom: 1, guessing: null, strokes: [], drawing: false, pen: null };
const words = {
  line: CONFIG.phoneLine || 'Choose a memory that reminds you of home.',
  chosen: CONFIG.phoneChosenLine || CONFIG.phoneLine || 'Choose a memory that reminds you of home.',
  sent: CONFIG.phoneSentLine || 'Your piece is flying to the house. Look up at the screen.',
};

let toastTimer = 0;
function toast(msg, ms = 2800) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, ms); }
// the moments of the one screen: 'pick' (nothing chosen yet: one pill), 'chosen' (the photo in the piece: send it, or
// choose another), 'sent'. The wordmark, the heading, the piece and the first pill never move.
function stage(s) {
  $('#chooseBtn').hidden = s !== 'pick'; $('#again').hidden = s !== 'sent';
  for (const id of ['#tools', '#changeBtn', '#send']) $(id).hidden = s !== 'chosen';
  if (s !== 'chosen') setDrawing(false);
  $('#line').textContent = s === 'pick' ? words.line : s === 'chosen' ? words.chosen : words.sent;
  updateTools();
}

// ---------- the glass piece: the house's own piece, drawn live (js/piece3d.js, using js/glass.js) ----------
const TILT = 4.84 * Math.PI / 180;                                   // tilted as in the Figma (anticlockwise)
const BODY = 0.747;                                                  // the square body, as a part of the canvas (tabs and glow around it)
const P = 0.6, FACE = P / 1.05;                                      // the piece and its flat front face (as in the house)
const ZOOM_MAX = 4;                                                  // how far you can pinch in on the photo
const clampPan = (v, m) => Math.max(-m, Math.min(m, v));
// how far the photo may slide each way (as a part of the square) at the current zoom
function panLimits() {
  const img = state.img, k = Math.max(1 / img.width, 1 / img.height) * state.zoom;
  return [Math.max(0, (img.width * k - 1) / 2), Math.max(0, (img.height * k - 1) / 2)];
}
function keepInside() { const [mx, my] = panLimits(); state.panX = clampPan(state.panX, mx); state.panY = clampPan(state.panY, my); }
// the photo, cropped square: exactly what is sent to the house (and what the preview shows)
function square(size, strokes = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), img = state.img;
  if (!img) return c;
  const k = Math.max(size / img.width, size / img.height) * state.zoom, w = img.width * k, h = img.height * k;
  x.drawImage(img, (size - w) / 2 + state.panX * size, (size - h) / 2 + state.panY * size, w, h);
  if (strokes) drawStrokes(x, size);
  return c;
}
// ---------- drawing: glowing lines on the piece (the same neon pen as the house), kept in parts of the square ----------
const PEN = (CONFIG.drawColours && CONFIG.drawColours[0]?.colour) || '#ff4fa8';
const PEN_SIZE = 1.5 * (CONFIG.brushSize || 1);                      // a finger on a phone: a little bolder than the house's pen
function mixWhite(hex, k) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return `rgb(${Math.round(r + (255 - r) * k)},${Math.round(g + (255 - g) * k)},${Math.round(b + (255 - b) * k)})`; }
function neon(x, pts, col, s, glow) {
  x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
  const line = () => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); };
  x.shadowColor = col; x.shadowBlur = 26 * s * glow; x.strokeStyle = col; x.globalAlpha = 0.22 * Math.min(1.5, glow); x.lineWidth = 22 * s; line();
  x.shadowBlur = 12 * s * glow; x.globalAlpha = 0.7; x.lineWidth = 8 * s; line();
  x.shadowBlur = 4 * s * glow; x.globalAlpha = 0.95; x.strokeStyle = mixWhite(col, 0.75); x.lineWidth = 3 * s; line(); x.restore();
}
function drawStrokes(x, size) {
  const s = size / 900 * PEN_SIZE;
  for (const k of state.strokes) neon(x, k.pts.map(([a, b]) => [a * size, b * size]), k.c, s, CONFIG.glowStrength || 1);
}
const wrap = $('.piece-wrap'), piece = $('#piece'), photoLayer = $('#photo');
const glass = createPiece3D(piece, { body: BODY, tilt: TILT });     // the glass itself
// The chosen photo. With WebGL it is painted into the 3D glass piece itself, the way the house shows an opened photo:
// its own colours under a pane of glass (lit bevel, reflection, streaks of light), so it sits in the piece instead
// of on top of it. The flat layer below is only for the photo flying off to the house, and for phones without WebGL.
// The glass faces the camera straight on, so its face on screen is simply turned by the tilt and scaled.
const faceOutline = stampOutline(FACE).map(p => [p.x, -p.y]);
let flying = false;   // the sent photo flies off on the flat layer
function drawPhoto() {
  const in3D = glass.live && !flying;
  const r = wrap.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3);
  const W = Math.round(r.width * dpr);
  // made about as big as it shows on screen, so the glass reads it sharp (a much bigger picture would be blurred down)
  if (glass.live) glass.setPhoto(in3D && state.img ? square(Math.min(1024, Math.max(256, Math.round(W * BODY * 1.1 / 1.05)))) : null);
  if (photoLayer.width !== W) photoLayer.width = photoLayer.height = W;
  const x = photoLayer.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, W);
  if (!state.img || in3D) return;
  const s = BODY * W / P;                                            // pixels per house unit
  x.translate(W / 2, W / 2); x.rotate(-TILT); x.scale(s, s);
  const path = new Path2D(); faceOutline.forEach(([px, py], i) => i ? path.lineTo(px, py) : path.moveTo(px, py)); path.closePath();
  x.save(); x.clip(path);
  const big = FACE * 1.1;                                            // a little past the face, so the tabs show the photo too
  x.imageSmoothingQuality = 'high';
  x.drawImage(square(1024), -big / 2, -big / 2, big, big);
  const sheen = x.createLinearGradient(-FACE / 2, -FACE / 2, FACE / 2, FACE / 2);   // a faint glassy sheen, it stays clear
  sheen.addColorStop(0, 'rgba(255, 240, 248, 0.16)'); sheen.addColorStop(0.35, 'rgba(255, 240, 248, 0)'); sheen.addColorStop(1, 'rgba(255, 160, 210, 0.08)');
  x.fillStyle = sheen; x.fillRect(-big / 2, -big / 2, big, big);
  x.restore();
  x.lineWidth = 1.2 / s * dpr; x.strokeStyle = 'rgba(255, 225, 240, 0.55)'; x.stroke(path);   // a thin light edge where photo meets glass
}
let redrawQueued = false;
const redraw = () => { if (redrawQueued) return; redrawQueued = true; requestAnimationFrame(() => { redrawQueued = false; drawPhoto(); }); };
addEventListener('resize', redraw);

// adjust the crop: drag with one finger to move the photo, pinch with two to zoom in or out
const touches = new Map(); let gesture = null;
const canCrop = () => state.img && $('#again').hidden && !document.body.classList.contains('sending');
// a finger on the screen → a point on the square photo (0..1 each way). The square spans a little more than the glass face
// (1.1 ×), centred on the piece, and is turned with it by the tilt.
function toSquare(cx, cy) {
  const r = wrap.getBoundingClientRect(), face = r.width * BODY / 1.05 * 1.1;
  const dx = (cx - (r.left + r.width / 2)) / face, dy = (cy - (r.top + r.height / 2)) / face, c = Math.cos(TILT), sn = Math.sin(TILT);
  return [0.5 + dx * c - dy * sn, 0.5 + dx * sn + dy * c];
}
function startGesture() {
  const p = [...touches.values()];
  gesture = { zoom: state.zoom, panX: state.panX, panY: state.panY, x: (p[0].x + (p[1] || p[0]).x) / 2, y: (p[0].y + (p[1] || p[0]).y) / 2,
    d: p[1] ? Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) : 0 };
}
wrap.addEventListener('pointerdown', e => {
  if (!canCrop()) return;
  if (state.drawing) {   // one finger draws; a second finger is ignored
    if (state.pen) return;
    try { wrap.setPointerCapture(e.pointerId); } catch {}
    state.pen = { id: e.pointerId, c: PEN, pts: [toSquare(e.clientX, e.clientY)] }; state.strokes.push(state.pen); updateTools(); redraw(); return;
  }
  try { wrap.setPointerCapture(e.pointerId); } catch {} touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); startGesture(); });
wrap.addEventListener('pointermove', e => {
  if (state.pen) { if (e.pointerId === state.pen.id) { state.pen.pts.push(toSquare(e.clientX, e.clientY)); redraw(); } return; }
  if (!gesture || !touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const p = [...touches.values()], mx = (p[0].x + (p[1] || p[0]).x) / 2, my = (p[0].y + (p[1] || p[0]).y) / 2;
  if (p[1] && gesture.d > 10) state.zoom = Math.max(1, Math.min(ZOOM_MAX, gesture.zoom * Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) / gesture.d));
  // the finger's move, turned into the photo's own direction (it is tilted) and measured in parts of the photo
  const face = wrap.getBoundingClientRect().width * BODY / 1.05 * 1.1, dx = (mx - gesture.x) / face, dy = (my - gesture.y) / face;
  const c = Math.cos(TILT), sn = Math.sin(TILT);
  state.panX = gesture.panX + dx * c - dy * sn; state.panY = gesture.panY + dx * sn + dy * c;
  keepInside(); redraw();
});
const endTouch = e => {
  if (state.pen && e.pointerId === state.pen.id) {   // a tap leaves a dot
    if (state.pen.pts.length < 2) state.pen.pts.push(state.pen.pts[0].map(v => v + 0.002));
    state.pen = null; redraw(); return;
  }
  touches.delete(e.pointerId); if (touches.size) startGesture(); else gesture = null; };
wrap.addEventListener('pointerup', endTouch); wrap.addEventListener('pointercancel', endTouch);
wrap.addEventListener('wheel', e => { if (!canCrop() || state.drawing) return; e.preventDefault(); state.zoom = Math.max(1, Math.min(ZOOM_MAX, state.zoom * Math.exp(-e.deltaY * 0.002))); keepInside(); redraw(); }, { passive: false });

// ---------- the photo ----------
function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));   // shrink big phone photos right away (big enough to stay sharp when you pinch in)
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
    state.img = img; state.panX = state.panY = 0; state.zoom = 1; state.topic = null; photoLayer.classList.remove('fly');
    stage('chosen'); redraw();
    state.guessing = guessTopic(square(320, false)).then(t => { if (state.img === img) state.topic = t; return t; });   // quietly, while they look
  } catch (e) { toast(e.message); }
}
for (const id of ['#photoIn', '#photoIn2']) $(id).addEventListener('change', e => { setPhoto(e.target.files[0]); e.target.value = ''; });

// ---------- Draw, Undo, Delete ----------
function setDrawing(on) {
  state.drawing = on; if (!on) state.pen = null;
  $('#drawBtn').classList.toggle('on', on); $('#drawBtn').setAttribute('aria-pressed', String(on));
  document.body.classList.toggle('drawing', on);
  touches.clear(); gesture = null;
}
function updateTools() { $('#undoBtn').classList.toggle('off', !state.strokes.length); }
function nudge(el) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }
$('#drawBtn').addEventListener('click', () => setDrawing(!state.drawing));
$('#undoBtn').addEventListener('click', e => {
  if (!state.strokes.length) return nudge(e.currentTarget);
  state.strokes.pop(); state.pen = null; updateTools(); redraw();
});
// Delete: the piece is emptied (the photo and the drawing) and the screen goes back to "Upload a memory"
$('#clearBtn').addEventListener('click', () => {
  state.img = null; state.topic = null; state.guessing = null; state.strokes = []; state.pen = null;
  photoLayer.classList.remove('fly'); stage('pick'); redraw();
});

// ---------- send ----------
$('#send').addEventListener('click', async () => {
  if (!state.img) return;
  const btn = $('#send'); btn.disabled = true; btn.classList.add('on'); btn.textContent = 'sending…'; document.body.classList.add('sending');
  try {
    if (!state.topic && state.guessing) await Promise.race([state.guessing, new Promise(r => setTimeout(r, 1500))]);
    await api.upload(square(512).toDataURL('image/jpeg', 0.86), { topic: state.topic || 'thing', slot: wantSlot });
    stage('sent'); if (navigator.vibrate) navigator.vibrate(30);
    // the photo flies off to the house; the glass stays behind, empty again, ready for the next one
    const sent = state.img;
    flying = true; drawPhoto();   // the photo moves from the glass onto the flat layer, which flies
    photoLayer.classList.remove('fly'); void photoLayer.offsetWidth; photoLayer.classList.add('fly');
    setTimeout(() => { flying = false; if (state.img === sent) { state.img = null; state.topic = null; state.guessing = null; state.strokes = []; } drawPhoto(); photoLayer.classList.remove('fly'); }, 1300);
  } catch (e) {
    toast(e.message === 'Failed to fetch' ? 'No connection to the house. Try again.' : e.message);
  } finally { btn.disabled = false; btn.classList.remove('on'); btn.textContent = CONFIG.phoneSendButton || 'Send it to the house'; document.body.classList.remove('sending'); }
});
$('#again').addEventListener('click', () => {
  state.img = null; state.topic = null; state.guessing = null; state.strokes = []; photoLayer.classList.remove('fly');
  if (wantSlot != null) { wantSlot = null; history.replaceState(null, '', location.pathname); }   // the next photo finds its own place
  stage('pick'); redraw();
});

// ---------- start ----------
$('#heading').textContent = CONFIG.phoneHeading || 'What feels like home to you?';
$('#chooseBtn span').textContent = CONFIG.phoneChooseButton || 'Upload a memory';
$('#send').textContent = CONFIG.phoneSendButton || 'Send it to the house';
$('#changeBtn span').textContent = CONFIG.phoneAnotherButton || 'Choose another memory';
$('#again').textContent = CONFIG.phoneAgainButton || 'Add another memory';
$('#drawLabel').textContent = CONFIG.phoneDrawButton || 'Draw';
stage('pick'); redraw();
warmUp();   // load the photo guesser while they choose
document.addEventListener('touchstart', () => {}, { passive: true });   // lets iPhones show the pressed (pink) buttons
