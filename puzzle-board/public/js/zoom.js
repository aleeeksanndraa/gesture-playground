// The edit-piece menu: the zoomed-in screen for an empty place, and the hold-to-select gesture.
//
// HoldToSelect: hold an open palm (or rest the mouse) on a round item; a thin glowing ring draws once
// round, clockwise from the top; when it closes, the item is chosen (a soft pulse). Leaving cancels
// (the ring unwinds); a pinch or a fist never chooses; after choosing, the hand must leave and come back,
// except for items marked `repeat` (Undo). A mouse click chooses at once. Reusable for every future
// choice (starting the house, stepping in and out, choosing a piece).
//
// The zoom screen: the big glass piece in the middle (the canvas) and three glass "bento" boxes:
//   Draw (left): 3 glow colours, Neon line and Sparkle, Undo · Take a photo (right, top): the live camera
//   (the webcam hand tracking already uses) and the shutter (3-2-1, then the photo lands on the piece;
//   Retake appears) · Upload a photo (right, bottom): the QR code for this place.
//   Under the piece: Trash (empties the piece) and Done (sends it into the house). Close in a corner.
// Drawing: drag the mouse on the piece, or point the right index finger on the piece and move it.
// All sizes and times come from config.js.

const SVGNS = 'http://www.w3.org/2000/svg';

export class HoldToSelect {
  constructor(svg, set) { this.svg = svg; this.set = set; this.items = []; }
  add(el, onSelect, opts = {}) {
    const mk = () => document.createElementNS(SVGNS, 'circle');
    const ring = mk(), pulse = mk();
    ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', 'url(#zmRingGrad)'); ring.setAttribute('stroke-width', '2.5'); ring.setAttribute('stroke-linecap', 'round'); ring.setAttribute('filter', 'url(#zmRingGlow)');
    pulse.setAttribute('fill', 'none'); pulse.setAttribute('stroke', 'url(#zmRingGrad)'); pulse.setAttribute('stroke-width', '3'); pulse.setAttribute('opacity', '0');
    this.svg.append(pulse, ring);
    const it = { el, onSelect, repeat: !!opts.repeat, ring, pulse, p: 0, on: false, enter: 0, last: 0, needLeave: false, nextRepeat: 0, pulseT: -1, show: null };
    el.addEventListener('click', e => { e.stopPropagation(); if (this.enabled(it)) this.fire(it, performance.now(), true); });
    this.items.push(it); return it;
  }
  enabled(it) { return !it.el.classList.contains('off') && !it.el.classList.contains('unavailable') && it.el.getClientRects().length > 0; }
  geom(it) { const r = it.el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; }
  fire(it, now, byClick) {
    it.onSelect(it.el); it.pulseT = now; it.p = 0;
    if (it.repeat && !byClick) it.nextRepeat = now + this.set.repeat * 1000; else it.needLeave = !byClick;
  }
  reset() { for (const it of this.items) { it.on = false; it.p = 0; it.needLeave = false; it.nextRepeat = 0; } }
  // ptr: { x, y, open } in screen pixels, or null
  update(ptr, now, dt) {
    const S = this.set;
    for (const it of this.items) {
      const g = this.geom(it), ok = this.enabled(it);
      const inside = ok && !!ptr && Math.hypot(ptr.x - g.x, ptr.y - g.y) <= g.r + S.hitPadding;
      if (inside && ptr.open) { if (!it.on) { it.on = true; it.enter = now; } it.last = now; }
      else if (it.on && now - it.last > S.leave * 1000) { it.on = false; it.needLeave = false; it.nextRepeat = 0; }   // left: cancel
      if (!it.on && !inside) it.needLeave = false;
      if (it.on && !it.needLeave) {
        if (it.nextRepeat) { if (now >= it.nextRepeat) this.fire(it, now, false); }
        else { it.p = Math.min(1, Math.max(0, (now - it.enter - S.grace * 1000) / (S.hold * 1000))); if (it.p >= 1) this.fire(it, now, false); }
      } else if (it.p > 0) it.p = Math.max(0, it.p - dt / 0.18);                                          // unwind quickly
      const p = it.show != null ? it.show : it.p;
      const R = g.r + S.ringGap, C = 2 * Math.PI * R;
      it.ring.setAttribute('cx', g.x); it.ring.setAttribute('cy', g.y); it.ring.setAttribute('r', R);
      it.ring.setAttribute('transform', `rotate(-90 ${g.x} ${g.y})`);
      it.ring.setAttribute('stroke-dasharray', `${(p * C).toFixed(1)} ${C.toFixed(1)}`); it.ring.setAttribute('opacity', p > 0 ? 1 : 0);
      const pt = it.pulseT < 0 ? 1 : (now - it.pulseT) / 500;
      it.pulse.setAttribute('cx', g.x); it.pulse.setAttribute('cy', g.y); it.pulse.setAttribute('r', R + pt * 14); it.pulse.setAttribute('opacity', pt < 1 ? (1 - pt) * 0.8 : 0);
    }
  }
}

// ---------- glowing strokes: a bright core and a soft halo, added together so overlaps glow brighter ----------
function mixWhite(hex, k) { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return `rgb(${Math.round(r + (255 - r) * k)},${Math.round(g + (255 - g) * k)},${Math.round(b + (255 - b) * k)})`; }
function neon(x, pts, col, s, glow) {
  x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
  const line = () => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); };
  x.shadowColor = col; x.shadowBlur = 26 * s * glow; x.strokeStyle = col; x.globalAlpha = 0.22 * Math.min(1.5, glow); x.lineWidth = 22 * s; line();
  x.shadowBlur = 12 * s * glow; x.globalAlpha = 0.7; x.lineWidth = 8 * s; line();
  x.shadowBlur = 4 * s * glow; x.globalAlpha = 0.95; x.strokeStyle = mixWhite(col, 0.75); x.lineWidth = 3 * s; line(); x.restore();
}
function sparkle(x, pts, col, s, glow, seed = 1) {
  x.save(); x.globalCompositeOperation = 'lighter'; let r = seed * 9301 + 7; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < pts.length; i += 2) {
    const [px, py] = pts[i], ox = (rnd() - 0.5) * 18 * s, oy = (rnd() - 0.5) * 18 * s, rad = (2 + rnd() * 5) * s;
    const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad * 3 * glow); g.addColorStop(0, mixWhite(col, 0.8)); g.addColorStop(0.3, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.globalAlpha = 0.85; x.beginPath(); x.arc(px + ox, py + oy, rad * 3 * glow, 0, 7); x.fill();
    if (rnd() < 0.18) { const L2 = (6 + rnd() * 6) * s; x.strokeStyle = mixWhite(col, 0.85); x.lineWidth = 1.2 * s; x.globalAlpha = 0.9; x.shadowColor = col; x.shadowBlur = 8 * s * glow;
      x.beginPath(); x.moveTo(px + ox - L2, py + oy); x.lineTo(px + ox + L2, py + oy); x.moveTo(px + ox, py + oy - L2); x.lineTo(px + ox, py + oy + L2); x.stroke(); x.shadowBlur = 0; }
  }
  x.restore();
}
// cover-fit an image, a canvas or a video frame into a square canvas (optionally mirrored like a selfie)
function cover(ctx, src, w, h, mirror) {
  const iw = src.videoWidth || src.naturalWidth || src.width, ih = src.videoHeight || src.naturalHeight || src.height;
  if (!iw || !ih) return false;
  const k = Math.max(w / iw, h / ih);
  ctx.save(); if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k); ctx.restore(); return true;
}

const ICONS = {
  neon: '<svg viewBox="0 0 40 40"><path d="M7 28c5-14 11 6 16-6s8-10 11-8" fill="none" stroke="#ff5c9a" stroke-opacity=".35" stroke-width="8" stroke-linecap="round" filter="url(#zmSoft)"/><path d="M7 28c5-14 11 6 16-6s8-10 11-8" fill="none" stroke="url(#zmIconRim)" stroke-width="3.4" stroke-linecap="round"/><path d="M7 28c5-14 11 6 16-6s8-10 11-8" fill="none" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/></svg>',
  sparkle: '<svg viewBox="0 0 40 40"><path d="M20 6l2.6 8.4L31 17l-8.4 2.6L20 28l-2.6-8.4L9 17l8.4-2.6z" fill="url(#zmIconBody)" stroke="url(#zmIconRim)" stroke-width="1.4" stroke-linejoin="round" filter="url(#zmSoft)"/><circle cx="31" cy="29" r="2.4" fill="#ffd1e6" filter="url(#zmSoft)"/><circle cx="10" cy="31" r="1.6" fill="#c7a8ff" filter="url(#zmSoft)"/><circle cx="33" cy="9" r="1.4" fill="#ffc2a0" filter="url(#zmSoft)"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 6.5 4.5 11 9 15.5M5 11h9.5a5 5 0 0 1 0 10H12" fill="none" stroke="url(#zmIconRim)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  retake: '<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.1-5M19 4.5V8h-3.5" fill="none" stroke="url(#zmIconRim)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5.5 7h13M9.5 7V5.2h5V7M7.5 7l.9 12h7.2l.9-12M10.5 10.5v5.5M13.5 10.5v5.5" fill="none" stroke="url(#zmIconRim)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  done: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="url(#zmIconRim)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="url(#zmIconRim)" stroke-width="2" stroke-linecap="round"/></svg>',
};
const DEFS = `<svg width="0" height="0" style="position:absolute"><defs>
  <linearGradient id="zmIconRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc2a0"/><stop offset=".45" stop-color="#ff8fbf"/><stop offset=".8" stop-color="#c7a8ff"/><stop offset="1" stop-color="#a8c0ff"/></linearGradient>
  <linearGradient id="zmIconBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2f8" stop-opacity=".55"/><stop offset=".55" stop-color="#ffb3d4" stop-opacity=".16"/><stop offset="1" stop-color="#a77bff" stop-opacity=".22"/></linearGradient>
  <filter id="zmSoft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <linearGradient id="zmRingGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a62"/><stop offset=".4" stop-color="#ff5c9a"/><stop offset=".75" stop-color="#a77bff"/><stop offset="1" stop-color="#6f9bff"/></linearGradient>
  <filter id="zmRingGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs></svg>`;

// deps: { CONFIG, outline(body) → [[x,y]…] (y up), api, phoneUrl(), video, slotOf(v) → the slot already in place v or null,
//         onSent(v, canvas, redrawSlot), onClose() }
export function createZoom(deps) {
  const C = deps.CONFIG;
  const set = { hold: C.holdTime, grace: C.holdGrace, leave: C.holdLeave, hitPadding: C.holdHitPadding, ringGap: C.holdRingGap, repeat: C.undoRepeat };
  const root = document.createElement('div'); root.id = 'zoom'; root.hidden = true;
  const colourItems = C.drawColours.map(k => `<button class="zm-glass zm-item" data-k="colour" data-c="${k.colour}" style="--c:${k.colour}" aria-label="${k.name}"><span class="zm-orb"></span></button>`).join('');
  root.innerHTML = `${DEFS}
    <svg class="zm-piece" aria-hidden="true"></svg>
    <canvas class="zm-on" data-c="photo"></canvas><canvas class="zm-on" data-c="live"></canvas><canvas class="zm-on zm-ink" data-c="ink"></canvas>
    <div class="zm-count"></div>
    <div class="zm-glass zm-box" data-b="draw"><span class="zm-tag">Draw</span></div>
    <div class="zm-glass zm-box" data-b="cam"><span class="zm-tag">Take a photo</span></div>
    <div class="zm-glass zm-box" data-b="qr"><span class="zm-tag">Upload a photo</span></div>
    ${colourItems}
    <button class="zm-glass zm-item" data-k="brush" data-b="neon" aria-label="Neon line">${ICONS.neon}</button>
    <button class="zm-glass zm-item" data-k="brush" data-b="sparkle" aria-label="Sparkle">${ICONS.sparkle}</button>
    <button class="zm-glass zm-item" data-k="undo" aria-label="Undo">${ICONS.undo}</button>
    <div class="zm-glass zm-lens"><canvas width="320" height="320"></canvas></div>
    <button class="zm-glass zm-item zm-shutter" data-k="shutter" aria-label="Take a photo"><span class="zm-orb"></span></button>
    <button class="zm-glass zm-item off" data-k="retake" aria-label="Retake">${ICONS.retake}</button>
    <div class="zm-glass zm-qr"><img alt="QR code for this place"></div>
    <button class="zm-glass zm-item" data-k="trash" aria-label="Empty the piece">${ICONS.trash}</button>
    <button class="zm-glass zm-item zm-big" data-k="done" aria-label="Done">${ICONS.done}</button>
    <button class="zm-glass zm-item" data-k="close" aria-label="Close">${ICONS.close}</button>
    <svg class="zm-rings"></svg>
    <div class="zm-flash"></div>`;
  document.body.appendChild(root);
  const q = s => root.querySelector(s), qa = s => [...root.querySelectorAll(s)];
  const cv = name => q(`canvas[data-c="${name}"]`);
  const item = k => q(`[data-k="${k}"]`);
  const hold = new HoldToSelect(q('.zm-rings'), set);

  const st = { v: null, colour: C.drawColours[0].colour, brush: 'neon', strokes: [], photo: null, phoneSlot: null, counting: false, pen: null, mouse: null, mouseAt: 0, hand: null, handPen: null, lastActive: 0, L: null };

  // ---------- layout: the piece in the middle; Draw on the left, Take a photo and Upload a photo on the right ----------
  function layout() {
    const W = innerWidth, H = innerHeight, m = 22, G = C.zoomPiecePadding, P = C.zoomBoxPadding;
    const d = C.zoomItemSize, dDone = C.zoomDoneSize, rr = d / 2 + C.holdRingGap, rrD = dDone / 2 + C.holdRingGap, SP = 2 * rr + C.holdRingClearance, lens = C.zoomCameraSize;
    root.style.setProperty('--item', d + 'px'); root.style.setProperty('--done', dDone + 'px');
    const tagRoom = 48, lensPad = 16;
    const drawW = SP + 2 * (rr + P);
    const camRowH = Math.max(lens, 2 * rr), camH = tagRoom + camRowH + P, camWfull = lensPad + lens + 12 + rr + SP + rr + P;
    const sideW = drawW + G, rightW = camWfull + G, fitW = W - 2 * m - sideW - rightW;
    const drawMinH = tagRoom + 2 * SP + 2 * rr + P, below = G + dDone + C.holdRingGap;
    let closeTop = true, top = m + 2 * rr + 10;
    let S = Math.min(H - top - below - m, fitW);
    if (S < drawMinH) { closeTop = false; top = G; S = Math.min(H - top - below - m, fitW); }
    S = Math.max(S, 240);
    const total = sideW + S + rightW, x0 = (W - total) / 2;
    const cx = x0 + drawW + G + S / 2, cy = top + S / 2 + (closeTop ? 0 : Math.max(0, (H - top - m - S - below) / 2));
    const pTop = cy - S / 2, pBot = cy + S / 2;
    st.L = { S, cx, cy };
    const box = (b, x, y, w, h) => Object.assign(q(`[data-b="${b}"]`).style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    const at = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
    box('draw', x0, pTop, drawW, S);
    const dcy = pTop + tagRoom + (S - tagRoom - P) / 2, colA = x0 + P + rr, colB = colA + SP;
    qa('[data-k="colour"]').forEach((el, i) => at(el, colA, dcy + (i - 1) * SP));
    [...qa('[data-k="brush"]'), item('undo')].forEach((el, i) => at(el, colB, dcy + (i - 1) * SP));
    const bx = cx + S / 2 + G, rowCy = pTop + tagRoom + camRowH / 2, shX = bx + lensPad + lens + 12 + rr;
    box('cam', bx, pTop, (st.photo ? shX + SP + rr + P : shX + rr + P) - bx, camH);
    const lensEl = q('.zm-lens'); at(lensEl, bx + lensPad + lens / 2, rowCy); lensEl.style.width = lensEl.style.height = lens + 'px';
    at(item('shutter'), shX, rowCy); at(item('retake'), shX + SP, rowCy);
    const qs = 150, upW = qs + 2 * lensPad, upH = tagRoom + qs + lensPad;
    box('qr', bx, pBot - upH, upW, upH);
    const qrEl = q('.zm-qr'); at(qrEl, bx + upW / 2, pBot - lensPad - qs / 2); qrEl.style.width = qrEl.style.height = qs + 'px';
    const apart = rr + rrD + C.holdRingClearance, shift = (d - dDone) / 4;
    at(item('trash'), cx - apart / 2 + shift, pBot + G + d / 2); at(item('done'), cx + apart / 2 + shift, pBot + G + dDone / 2);
    at(item('close'), W - m - rr, closeTop ? m + rr : pBot + G + dDone / 2);
    // the big glass piece (the stamp shape) and the canvases on it
    const path = (body, ox, oy) => deps.outline(body).map((p, i) => (i ? 'L' : 'M') + (ox + p[0]).toFixed(1) + ' ' + (oy - p[1]).toFixed(1)).join('') + 'Z';
    const svg = q('.zm-piece'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.transformOrigin = `${cx}px ${cy}px`;   // it comes towards you from its place in the wall
    const main = path(S, cx, cy);
    svg.innerHTML = `<defs><linearGradient id="zmRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a62"/><stop offset=".4" stop-color="#ff5c9a"/><stop offset=".75" stop-color="#a77bff"/><stop offset="1" stop-color="#6f9bff"/></linearGradient>
      <linearGradient id="zmGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd9ea" stop-opacity=".14"/><stop offset=".5" stop-color="#ff8cbc" stop-opacity=".06"/><stop offset="1" stop-color="#9a6bff" stop-opacity=".1"/></linearGradient>
      <filter id="zmGlowRim" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <path d="${main}" fill="rgba(30,13,20,0.7)"/><path d="${main}" fill="url(#zmGlass)"/>
      <path d="${main}" fill="none" stroke="url(#zmRim)" stroke-width="7" stroke-opacity=".24" filter="url(#zmGlowRim)"/>
      <path d="${main}" fill="none" stroke="url(#zmRim)" stroke-width="1.8"/>`;
    q('.zm-rings').setAttribute('viewBox', `0 0 ${W} ${H}`);
    for (const name of ['photo', 'live', 'ink']) {
      const c = cv(name), s2 = S * 1.1;
      Object.assign(c.style, { left: (cx - s2 / 2) + 'px', top: (cy - s2 / 2) + 'px', width: s2 + 'px', height: s2 + 'px', clipPath: `path('${path(S * 0.985, s2 / 2, s2 / 2)}')` });
      c.width = c.height = Math.round(s2 * Math.min(2, devicePixelRatio));
    }
    Object.assign(q('.zm-count').style, { left: (cx - S / 2) + 'px', top: (cy - S / 2) + 'px', width: S + 'px', height: S + 'px', fontSize: (S * 0.55) + 'px' });
    paintPhoto(); redraw();
  }

  // ---------- the piece: photo + drawing ----------
  function paintPhoto() { const c = cv('photo'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); if (st.photo) cover(x, st.photo, c.width, c.height, false); c.style.display = st.photo ? 'block' : 'none'; }
  function drawStrokes(x, w, h) { const s = w / 900 * C.brushSize; for (const k of st.strokes) (k.b === 'neon' ? neon : sparkle)(x, k.pts.map(([a, b]) => [a * w, b * h]), k.c, s, C.glowStrength, k.seed); }
  function redraw() { const c = cv('ink'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); drawStrokes(x, c.width, c.height); }
  const ink = cv('ink');
  const toPiece = (sx, sy) => { const r = ink.getBoundingClientRect(); return [(sx - r.left) / r.width, (sy - r.top) / r.height]; };
  const onPiece = (sx, sy) => { const { S, cx, cy } = st.L; return Math.abs(sx - cx) <= S / 2 && Math.abs(sy - cy) <= S / 2; };
  function penDown(sx, sy) { st.pen = { b: st.brush, c: st.colour, seed: Math.random() * 100 | 0, pts: [toPiece(sx, sy)] }; st.strokes.push(st.pen); redraw(); }
  function penMove(sx, sy) { if (!st.pen) return; st.pen.pts.push(toPiece(sx, sy)); redraw(); }
  function penUp() { if (st.pen && st.pen.pts.length < 2) st.pen.pts.push(st.pen.pts[0].map(v => v + 0.002)); st.pen = null; redraw(); }
  ink.addEventListener('pointerdown', e => { if (st.counting) return; try { ink.setPointerCapture(e.pointerId); } catch {} st.mousePen = true; penDown(e.clientX, e.clientY); st.lastActive = performance.now(); });
  ink.addEventListener('pointermove', e => { if (st.mousePen) penMove(e.clientX, e.clientY); });
  ink.addEventListener('pointerup', () => { if (st.mousePen) { st.mousePen = false; penUp(); } });
  root.addEventListener('pointermove', e => { st.mouse = { x: e.clientX, y: e.clientY, open: true }; st.mouseAt = performance.now(); st.lastActive = st.mouseAt; });
  root.addEventListener('pointerleave', () => { st.mouse = null; });

  // ---------- what each item does ----------
  const mark = () => { qa('[data-k="colour"]').forEach(el => el.classList.toggle('chosen', el.dataset.c === st.colour)); qa('[data-k="brush"]').forEach(el => el.classList.toggle('chosen', el.dataset.b === st.brush)); };
  const nudge = el => { el.classList.remove('zm-nudge'); void el.offsetWidth; el.classList.add('zm-nudge'); };
  qa('[data-k="colour"]').forEach(el => hold.add(el, () => { st.colour = el.dataset.c; mark(); }));
  qa('[data-k="brush"]').forEach(el => hold.add(el, () => { st.brush = el.dataset.b; mark(); }));
  hold.add(item('undo'), el => { if (st.strokes.length) { st.strokes.pop(); redraw(); } else nudge(el); }, { repeat: true });
  const cameraReady = () => { const v = deps.video; return !!(v && v.srcObject && v.readyState >= 2 && v.videoWidth); };
  function countdown() {
    if (st.counting || !cameraReady()) return;
    st.counting = true; cv('live').style.display = 'block'; cv('photo').style.display = 'none';
    const cnt = q('.zm-count'), sh = hold.items.find(i => i.el === item('shutter')); let n = 3;
    const step = () => {
      if (st.v == null) { st.counting = false; sh.show = null; return; }                        // closed meanwhile
      if (!n) {
        cnt.textContent = ''; sh.show = null; cv('live').style.display = 'none';
        const f = q('.zm-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
        const shot = document.createElement('canvas'); shot.width = shot.height = 512;
        if (cameraReady()) { cover(shot.getContext('2d'), deps.video, 512, 512, true); st.photo = shot; st.phoneSlot = null; }   // mirrored, like the live view
        st.counting = false; item('retake').classList.toggle('off', !st.photo); layout(); return;
      }
      cnt.textContent = n; cnt.classList.remove('zm-tick'); void cnt.offsetWidth; cnt.classList.add('zm-tick'); sh.show = (4 - n) / 3; n--; setTimeout(step, 1000);
    };
    step();
  }
  hold.add(item('shutter'), countdown);
  hold.add(item('retake'), countdown);
  function emptyPiece() { st.strokes = []; st.photo = null; st.phoneSlot = null; item('retake').classList.add('off'); layout(); }
  hold.add(item('trash'), el => { if (!st.strokes.length && !st.photo) return nudge(el); emptyPiece(); });
  hold.add(item('done'), el => { if (!st.strokes.length && !st.photo) { nudge(el); return; } send(); });
  hold.add(item('close'), () => close());

  // ---------- Done: the piece (photo, drawing or both) goes into its place in the house ----------
  async function send() {
    const v = st.v, size = 512, big = Math.round(size * 1.1);
    const c = document.createElement('canvas'); c.width = c.height = big; const x = c.getContext('2d');
    if (st.photo) cover(x, st.photo, big, big, false); else { x.fillStyle = '#1a0b12'; x.fillRect(0, 0, big, big); }
    drawStrokes(x, big, big);
    const out = document.createElement('canvas'); out.width = out.height = size;
    out.getContext('2d').drawImage(c, (big - size) / 2, (big - size) / 2, size, size, 0, 0, size, size);   // just the piece itself
    const redrawSlot = st.phoneSlot != null ? st.phoneSlot : deps.slotOf(v);
    st.sending = true; root.classList.add('zm-away');
    setTimeout(() => { root.classList.remove('zm-away'); close(); }, 900);
    deps.onSent(v, out, redrawSlot);
  }

  // ---------- open / close ----------
  function open(v, from) {
    st.v = v; st.strokes = []; st.photo = null; st.phoneSlot = null; st.counting = false; st.pen = null; st.handPen = null; st.sending = false;
    st.colour = C.drawColours[0].colour; st.brush = 'neon'; st.lastActive = performance.now();
    const url = deps.phoneUrl(); q('.zm-qr img').src = url ? deps.api.qr(url + (url.includes('?') ? '&' : '?') + 'slot=' + v) : '';
    q('.zm-qr').classList.toggle('unavailable', !url);
    item('retake').classList.add('off'); hold.reset(); mark();
    root.hidden = false; layout();
    root.style.setProperty('--fx', `${from ? from.x - st.L.cx : 0}px`); root.style.setProperty('--fy', `${from ? from.y - st.L.cy : 0}px`);
    root.classList.remove('zm-come'); void root.offsetWidth; root.classList.add('zm-come');
  }
  function close() { if (st.v == null) return; st.v = null; st.counting = false; root.hidden = true; q('.zm-count').textContent = ''; deps.onClose(); }
  // a photo sent from a phone for this place: it lands on the piece (and you can still draw on it)
  function receivePhoto(slot, img) { if (st.v == null || st.sending) return; st.photo = img; st.phoneSlot = slot; item('retake').classList.add('off'); layout(); }

  // ---------- every frame: the live camera, the hand, the rings ----------
  let lastT = performance.now();
  function tick(now) {
    if (st.v == null) return;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const ok = cameraReady();
    q('.zm-lens').classList.toggle('unavailable', !ok); item('shutter').classList.toggle('unavailable', !ok);
    const lc = q('.zm-lens canvas'), lx = lc.getContext('2d');
    if (ok) cover(lx, deps.video, lc.width, lc.height, true); else { lx.fillStyle = '#2a1a20'; lx.fillRect(0, 0, lc.width, lc.height); }
    if (st.counting && ok) { const c = cv('live'); cover(c.getContext('2d'), deps.video, c.width, c.height, true); }
    // the hand draws with a pinch that starts on the piece
    const h = st.hand;
    if (h && h.pinch && !st.counting) {
      if (!st.handPen && st.pinchLatch) { st.pinchLatch = false; if (onPiece(h.x, h.y)) { st.handPen = true; penDown(h.x, h.y); } }
      else if (st.handPen) penMove(h.x, h.y);
    } else if (st.handPen) { st.handPen = false; penUp(); }
    // which pointer chooses: the mouse if it moved lately, else the hand (nothing while a pen is down)
    const ptr = st.pen ? null : (st.mouse && now - st.mouseAt < 1500 ? st.mouse : h ? { x: h.x, y: h.y, open: h.open } : st.mouse);
    if (h) st.lastActive = now;
    hold.update(ptr, now, dt);
    if (C.zoomIdleClose > 0 && now - st.lastActive > C.zoomIdleClose * 1000 && !st.counting) close();   // nobody there for a long time: close (nothing is sent)
  }
  // the hand, from the house: { x, y, open, pinch } in screen pixels, or null
  function hand(h) {
    const was = !!(st.hand && st.hand.pinch);
    st.hand = h ? { ...h } : null;
    if (h && h.pinch && !was) st.pinchLatch = true;          // a pinch just started (kept until the next frame looks at it)
    if (!h || !h.pinch) st.pinchLatch = false;
  }
  addEventListener('resize', () => { if (st.v != null) layout(); });
  addEventListener('keydown', e => { if (st.v != null && e.key === 'Escape') close(); });
  return { open, close, tick, hand, receivePhoto, isOpen: () => st.v != null, place: () => st.v, hold, _state: st };
}
