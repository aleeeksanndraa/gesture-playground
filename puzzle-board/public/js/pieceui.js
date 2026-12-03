// The piece screen: what you see after zooming into an empty place inside the house.
//
// The house's own 3D puzzle piece is the piece: the house zooms its camera so the real piece sits exactly
// where frame() says. Around it:
//   · above: the question "What feels like home to you?" and "Scan the QR to add memories from your phone
//     or draw anything you feel like."
//   · on the left: the QR code for this place, and Draw under it (then point one finger on the piece, or drag
//     the mouse)
//   · on the right: Done at the top (sends the piece into the house and closes), Undo and Trash at the bottom
// Leaving any other way (two fists together, Esc) closes without sending.
// Buttons: hold an open palm on one until its ring closes (HoldToSelect, from zoom.js), or click it.
// The same interface as zoom.js (open, close, tick, hand, receivePhoto, isOpen), plus frame().
import { HoldToSelect } from './zoom.js';

const ICONS = {
  done: '<svg viewBox="0 0 24 24"><path d="M5.5 12.5l4.2 4.2L18.5 7.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 6.5 4.5 11 9 15.5M5 11h9.5a5 5 0 0 1 0 10H12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5.5 7h13M9.5 7V5.2h5V7M7.5 7l.9 12h7.2l.9-12M10.5 10.5v5.5M13.5 10.5v5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  draw: '<svg viewBox="0 0 24 24"><path d="M4 14.5c2.2-5.5 4.6-5.8 6.4-2.6s4 3.4 5.8-.6 2.8-3.4 3.8-1.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  camera: '<svg viewBox="0 0 24 24"><path d="M4.5 8.5a1.5 1.5 0 0 1 1.5-1.5h2l1.3-1.8h5.4L16 7h2a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 18 18.5H6A1.5 1.5 0 0 1 4.5 17z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="12.6" r="3.1" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
};
// the hold rings (HoldToSelect draws them with these ids)
const DEFS = `<defs>
  <linearGradient id="zmRingGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a62"/><stop offset=".4" stop-color="#ff5c9a"/><stop offset=".75" stop-color="#a77bff"/><stop offset="1" stop-color="#6f9bff"/></linearGradient>
  <filter id="zmRingGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;

// drawing with a pointing finger (ms, and part of the piece's width)
const PEN_START = 120, PEN_BRIDGE = 160, PEN_JUMP = 0.12;

// a glowing line: a soft halo, a coloured body and a bright core, added together so overlaps glow more
function neon(x, pts, col, s) {
  x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
  const line = () => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); };
  x.strokeStyle = col; x.shadowColor = col;
  x.shadowBlur = 26 * s; x.globalAlpha = 0.25; x.lineWidth = 22 * s; line();
  x.shadowBlur = 12 * s; x.globalAlpha = 0.75; x.lineWidth = 8 * s; line();
  x.shadowBlur = 4 * s; x.globalAlpha = 0.95; x.strokeStyle = '#fff3f8'; x.lineWidth = 3 * s; line(); x.restore();
}
// cover-fit an image, canvas or video frame into a square (optionally mirrored like a selfie)
function cover(ctx, src, w, h, mirror) {
  const iw = src.videoWidth || src.naturalWidth || src.width, ih = src.videoHeight || src.naturalHeight || src.height;
  if (!iw || !ih) return false;
  const k = Math.max(w / iw, h / ih);
  ctx.save(); if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k); ctx.restore(); return true;
}

// deps: { CONFIG, api, video, outline(body) → [[x,y]…] (y up), phoneUrl(), slotOf(v), onSent(v, canvas, redrawSlot), onClose(),
//         onTexture(canvas | null) }
// The photo, the live camera (during the countdown) and the drawing are not shown as 2D layers: they are
// combined into one canvas (covering 1.1 × the piece's body) and handed to the house with onTexture,
// which paints it onto the 3D piece. The drawing layer stays on screen, invisible, to catch the mouse.
export function createPieceUI(deps) {
  const C = deps.CONFIG;
  const set = { hold: C.holdTime, grace: C.holdGrace, leave: C.holdLeave, hitPadding: C.holdHitPadding, ringGap: C.holdRingGap, repeat: C.undoRepeat };
  const colour = (C.drawColours && C.drawColours[0] && C.drawColours[0].colour) || '#ff5c9a';
  const root = document.createElement('div'); root.id = 'pieceUI'; root.hidden = true;
  root.innerHTML = `
    <h2 class="pu-title">What feels like home to you?</h2>
    <p class="pu-sub">Scan the QR to add memories from your phone<br>or draw anything you feel like.</p>
    <canvas class="pu-on" data-c="photo"></canvas><canvas class="pu-on" data-c="live"></canvas><canvas class="pu-on pu-ink" data-c="ink"></canvas>
    <div class="pu-count"></div>
    <button class="pu-btn" data-k="done" aria-label="Done: put the piece in the house">${ICONS.done}</button>
    <button class="pu-btn" data-k="undo" aria-label="Undo">${ICONS.undo}</button>
    <button class="pu-btn" data-k="trash" aria-label="Empty the piece">${ICONS.trash}</button>
    <button class="pu-btn" data-k="draw" aria-label="Draw">${ICONS.draw}</button>
    <div class="pu-qr"><div class="pu-qrbox"><img alt="QR code for this place"></div></div>
    <svg class="pu-rings">${DEFS}</svg>
    <div class="pu-flash"></div>`;
  document.body.appendChild(root);
  const q = s => root.querySelector(s), btn = k => q(`[data-k="${k}"]`), cv = n => q(`canvas[data-c="${n}"]`);
  const hold = new HoldToSelect(q('.pu-rings'), set);
  const tex = document.createElement('canvas'); tex.width = tex.height = 1024;
  const tx = tex.getContext('2d');
  let dirty = false;
  function compose() {   // photo (or the live camera) + drawing → the piece's texture
    dirty = false;
    tx.clearRect(0, 0, 1024, 1024);
    const live = st.counting, has = live || !!st.photo || st.strokes.length > 0;
    if (live) tx.drawImage(cv('live'), 0, 0, 1024, 1024); else if (st.photo) tx.drawImage(cv('photo'), 0, 0, 1024, 1024);
    if (st.strokes.length) tx.drawImage(ink, 0, 0, 1024, 1024);
    deps.onTexture?.(has ? tex : null);
  }
  const st = { v: null, strokes: [], photo: null, phoneSlot: null, drawing: false, counting: false, pen: null, mousePen: false,
    hand: null, handPen: false, mouse: null, mouseAt: 0, L: null, lastT: performance.now() };

  // ---------- layout, after the reference: the piece in the middle, question and hint above, QR and Draw on
  // the left, Done (top), Undo and Trash (bottom) on the right. Sizes follow the piece (S) and screen height ----------
  function layout() {
    const W = innerWidth, H = innerHeight;
    const S = Math.round(Math.min(H * 0.63, W * 0.38)), cx = W / 2, cy = H * 0.546, top = cy - S / 2, left = cx - S / 2, right = cx + S / 2;
    const d = Math.max(64, Math.round(H * 0.075));   // button size
    st.L = { S, cx, cy };
    root.style.setProperty('--btn', d + 'px');
    const at = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
    const title = q('.pu-title'); title.style.fontSize = Math.round(H * 0.075) + 'px'; at(title, cx, top - H * 0.125);
    const sub = q('.pu-sub'); sub.style.fontSize = Math.max(13, Math.round(H * 0.02)) + 'px'; at(sub, cx, top - H * 0.058);
    // left: the QR card, Draw under it (their right edges line up, a gap away from the piece)
    const qs = Math.round(S * 0.19), qrRight = left - S * 0.07, qr = q('.pu-qr');
    qr.style.setProperty('--qs', qs + 'px'); at(qr, qrRight - qs, top + S * 0.09);
    at(btn('draw'), qrRight - d / 2, top + S * 0.39);
    // right: Done at the top, Undo and Trash at the bottom
    const rx = right + S * 0.18;
    at(btn('done'), rx, top + S * 0.15); at(btn('undo'), rx, top + S * 0.725); at(btn('trash'), rx, top + S * 0.917);
    q('.pu-rings').setAttribute('viewBox', `0 0 ${W} ${H}`);
    // the drawing / photo surfaces lie on the piece, cut to its stamp outline
    const path = (body, ox, oy) => deps.outline(body).map((p, i) => (i ? 'L' : 'M') + (ox + p[0]).toFixed(1) + ' ' + (oy - p[1]).toFixed(1)).join('') + 'Z';
    for (const n of ['photo', 'live', 'ink']) {
      const c = cv(n), s2 = S * 1.1;
      Object.assign(c.style, { left: (cx - s2 / 2) + 'px', top: (cy - s2 / 2) + 'px', width: s2 + 'px', height: s2 + 'px', clipPath: `path('${path(S * 0.985, s2 / 2, s2 / 2)}')` });
      c.width = c.height = Math.round(s2 * Math.min(2, devicePixelRatio));
    }
    Object.assign(q('.pu-count').style, { left: (cx - S / 2) + 'px', top: top + 'px', width: S + 'px', height: S + 'px', fontSize: (S * 0.5) + 'px' });
    paintPhoto(); redraw();
  }

  // ---------- the piece: photo + drawing ----------
  function paintPhoto() { const c = cv('photo'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); if (st.photo) cover(x, st.photo, c.width, c.height, false); dirty = true; }
  const drawStrokes = (x, w, h) => { const s = w / 900 * (C.brushSize || 1); for (const k of st.strokes) neon(x, k.map(([a, b]) => [a * w, b * h]), colour, s); };
  function redraw() { const c = cv('ink'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); drawStrokes(x, c.width, c.height); dirty = true; }
  const ink = cv('ink');
  const toPiece = (sx, sy) => { const r = ink.getBoundingClientRect(); return [(sx - r.left) / r.width, (sy - r.top) / r.height]; };
  const onPiece = (sx, sy) => { const { S, cx, cy } = st.L; return Math.abs(sx - cx) <= S / 2 && Math.abs(sy - cy) <= S / 2; };
  const penDown = (sx, sy) => { st.pen = [toPiece(sx, sy)]; st.strokes.push(st.pen); redraw(); };
  const penMove = (sx, sy) => { if (st.pen) { st.pen.push(toPiece(sx, sy)); redraw(); } };
  const penUp = () => { if (st.pen && st.pen.length < 2) st.pen.push(st.pen[0].map(v => v + 0.002)); st.pen = null; redraw(); };
  ink.addEventListener('pointerdown', e => { if (!st.drawing || st.counting) return; try { ink.setPointerCapture(e.pointerId); } catch {} st.mousePen = true; penDown(e.clientX, e.clientY); });
  ink.addEventListener('pointermove', e => { if (st.mousePen) penMove(e.clientX, e.clientY); });
  ink.addEventListener('pointerup', () => { if (st.mousePen) { st.mousePen = false; penUp(); } });
  root.addEventListener('pointermove', e => { st.mouse = { x: e.clientX, y: e.clientY, open: true }; st.mouseAt = performance.now(); });

  // ---------- the buttons ----------
  const nudge = el => { el.classList.remove('pu-nudge'); void el.offsetWidth; el.classList.add('pu-nudge'); };
  const empty = () => !st.strokes.length && !st.photo;
  function setDrawing(on) { st.drawing = on; btn('draw').classList.toggle('on', on); ink.classList.toggle('drawing', on); }
  hold.add(btn('draw'), () => setDrawing(!st.drawing));
  const cameraReady = () => { const v = deps.video; return !!(v && v.srcObject && v.readyState >= 2 && v.videoWidth); };
  function countdown() {
    if (st.counting || !cameraReady()) return;
    st.counting = true; dirty = true;
    const cnt = q('.pu-count'); let n = 3;
    const step = () => {
      if (st.v == null) { st.counting = false; return; }
      if (!n) {
        cnt.textContent = ''; dirty = true;
        const f = q('.pu-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
        const shot = document.createElement('canvas'); shot.width = shot.height = 512;
        if (cameraReady()) { cover(shot.getContext('2d'), deps.video, 512, 512, true); st.photo = shot; st.phoneSlot = null; }   // mirrored, like the live view
        st.counting = false; paintPhoto(); return;
      }
      cnt.textContent = n; cnt.classList.remove('pu-tick'); void cnt.offsetWidth; cnt.classList.add('pu-tick'); n--; setTimeout(step, 1000);
    };
    step();
  }
  hold.add(btn('undo'), el => { if (st.strokes.length) { st.strokes.pop(); redraw(); } else if (st.photo && st.phoneSlot == null) { st.photo = null; paintPhoto(); } else nudge(el); }, { repeat: true });
  hold.add(btn('trash'), el => { if (empty()) return nudge(el); st.strokes = []; if (st.phoneSlot == null) st.photo = null; paintPhoto(); redraw(); });
  hold.add(btn('done'), el => { if (empty()) return nudge(el); finish(); });   // Done: into the house

  // ---------- finishing: anything new on the piece goes into its place in the house ----------
  function send() {
    const size = 512, big = Math.round(size * 1.1);
    const c = document.createElement('canvas'); c.width = c.height = big; const x = c.getContext('2d');
    if (st.photo) cover(x, st.photo, big, big, false); else { x.fillStyle = '#1a0b12'; x.fillRect(0, 0, big, big); }
    drawStrokes(x, big, big);
    const out = document.createElement('canvas'); out.width = out.height = size;
    out.getContext('2d').drawImage(c, (big - size) / 2, (big - size) / 2, size, size, 0, 0, size, size);   // just the piece itself
    const redrawSlot = st.phoneSlot != null ? st.phoneSlot : deps.slotOf(st.v);
    deps.onSent(st.v, out, redrawSlot);
  }

  // ---------- open / close ----------
  function open(v) {
    Object.assign(st, { v, strokes: [], photo: null, phoneSlot: null, counting: false, pen: null, handPen: false, mousePen: false });
    setDrawing(false);
    const url = deps.phoneUrl(); q('.pu-qr img').src = url ? deps.api.qr(url + (url.includes('?') ? '&' : '?') + 'slot=' + v) : '';
    q('.pu-qr').classList.toggle('unavailable', !url);
    hold.reset(); root.hidden = false; layout(); deps.onTexture?.(null);
    root.classList.remove('pu-come'); void root.offsetWidth; root.classList.add('pu-come');
  }
  // close = finish: a drawing, or a webcam photo, is sent in first (a phone's photo is in the house already)
  function finish() { if (st.strokes.length || (st.photo && st.phoneSlot == null)) send(); close(); }
  function close() {
    if (st.v == null) return;
    // closing (two fists together, Esc) sends nothing; Done (finish) sends first
    st.v = null; st.counting = false; root.hidden = true; q('.pu-count').textContent = ''; deps.onTexture?.(null); deps.onClose();
  }
  function receivePhoto(slot, img) { if (st.v == null) return; st.photo = img; st.phoneSlot = slot; paintPhoto(); }
  function frame() { layout(); return { ...st.L }; }

  // ---------- every frame: the hand draws (pointing finger, when Draw is on) and chooses buttons (open palm) ----------
  function tick(now) {
    if (st.v == null) return;
    const dt = Math.min(0.05, (now - st.lastT) / 1000); st.lastT = now;
    const ok = cameraReady();
    if (st.counting && ok) { const c = cv('live'); cover(c.getContext('2d'), deps.video, c.width, c.height, true); dirty = true; }   // the live camera, on the piece
    // the pen: pointing must hold for PEN_START before a stroke starts; a flicker out of pointing shorter
    // than PEN_BRIDGE doesn't end the stroke (and adds nothing); a leap bigger than PEN_JUMP starts a new
    // ends the stroke (no straight line across the piece); drawing starts again once pointing holds
    const h = st.hand, pointing = !!(h && h.pen);
    if (pointing) { if (!st.ptOn) st.ptOn = now; st.ptOff = 0; }
    else if (st.ptOn) { if (!st.ptOff) st.ptOff = now; if (now - st.ptOff > PEN_BRIDGE) st.ptOn = 0; }
    const penOk = st.drawing && !st.counting && st.ptOn && now - st.ptOn >= PEN_START;
    if (penOk && pointing && (st.handPen || onPiece(h.x, h.y))) {
      if (!st.handPen) { st.handPen = true; penDown(h.x, h.y); }
      else {
        const last = st.pen && st.pen[st.pen.length - 1], cur = toPiece(h.x, h.y);
        if (last && Math.hypot(cur[0] - last[0], cur[1] - last[1]) > PEN_JUMP) { penUp(); st.handPen = false; st.ptOn = now; }   // a leap: end the stroke; a new one needs pointing to hold again (a one-frame glitch draws nothing)
        else penMove(h.x, h.y);
      }
    } else if (st.handPen && !(penOk && st.ptOn)) { st.handPen = false; penUp(); }
    const ptr = st.pen ? null : (st.mouse && now - st.mouseAt < 1500 ? st.mouse : h ? { x: h.x, y: h.y, open: h.open } : st.mouse);
    hold.update(ptr, now, dt);
    if (dirty) compose();
  }
  // the hand, from the house: { x, y, open, pinch } in screen pixels (pinch = pointing one finger: the pen), or null
  function hand(h) { st.hand = h ? { x: h.x, y: h.y, open: h.open, pen: !!(h.pinch || h.pen) } : null; }
  addEventListener('resize', () => { if (st.v != null) layout(); });
  addEventListener('keydown', e => { if (st.v != null && e.key === 'Escape') close(); });
  return { open, close, tick, hand, receivePhoto, frame, isOpen: () => st.v != null, place: () => st.v, _state: st };
}
