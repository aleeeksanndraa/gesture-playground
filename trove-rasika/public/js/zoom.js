// Rasika's copy: the edit-piece menu (the zoomed-in screen for an empty place), and the one selection gesture.
//
// HoldToSelect: hold an open palm (or rest the mouse) on a round item; a thin glowing ring draws once
// round, clockwise from the top; when it closes, the item is chosen (a soft pulse). Leaving cancels
// (the ring unwinds); a pinch or a fist never chooses; after choosing, the hand must leave and come back,
// except for items marked `repeat` (Undo). A mouse click chooses at once. Reusable for every future
// choice (starting the house, stepping in and out, choosing a piece).
//
// The menu follows the Figma design "Edit-piece menu-v2" (a 1280 × 800 frame, scaled evenly to the screen):
//   the big glass stamp piece in the middle · left: "Take a picture" (the live camera and the shutter;
//   after a photo the shutter becomes Retake) and "Upload a photo" (the QR code for this place) ·
//   right: Close, "Draw" (the one gradient brush) and Undo · over the bottom edge of the piece: Done and Trash.
// Drawing: choose Draw first, then drag the mouse on the piece (or pinch on the piece and move the pinched hand).
// Choosing Draw again switches drawing off. The brush settings are in settings.js.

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

// ---------- the gradient brush: a glowing line whose colour flows along its length ----------
const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
function makeRamp(cols) {
  const rgb = cols.map(hexRgb);
  if (rgb.length === 1) rgb.push(rgb[0]);
  return t => {                                    // t runs on forever; the colours go there and back, so there is never a jump
    let u = t % 2; if (u < 0) u += 2; if (u > 1) u = 2 - u;
    const f = u * (rgb.length - 1), i = Math.min(rgb.length - 2, Math.floor(f)), k = f - i;
    return rgb[i].map((v, j) => v + (rgb[i + 1][j] - v) * k);
  };
}
const css = (c, white = 0) => `rgb(${c.map(v => Math.round(v + (255 - v) * white)).join(',')})`;
const canFilter = (() => { try { return 'filter' in document.createElement('canvas').getContext('2d'); } catch { return false; } })();

// One line on three layers (a soft halo, a glow and a bright core), drawn a little at a time: each new bit of
// the line is added to the layers (already blurred), so drawing stays light and fast however long the line gets.
// pts are from 0 to 1 across the piece canvas (w × h); scratch: three canvases of that size to reuse;
// px: canvas pixels per screen pixel, so the line is brushWidth screen pixels wide (the halo spreads wider).
class GradientLine {
  constructor(w, h, B, scratch, px) {
    this.w = w; this.h = h; this.B = B; this.s = px * B.width / 8; this.pts = []; this.along = 0; this.lastCol = null;
    const passes = [
      { lw: 22, blur: 10 * B.glow, alpha: 0.38 * Math.min(1.5, B.glow), white: 0 },   // the soft halo
      { lw: 8, blur: 3 * B.glow, alpha: 0.8, white: 0.1 },                              // the glow
      { lw: 3, blur: 0, alpha: 0.95, white: 0.65 },                                     // the bright core
    ];
    this.layers = passes.map((p, i) => {
      const c = scratch[i], x = c.getContext('2d');
      x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; x.clearRect(0, 0, w, h);
      x.lineCap = x.lineJoin = 'round'; x.lineWidth = p.lw * this.s;
      if (p.blur > 0 && canFilter) x.filter = `blur(${(p.blur * this.s).toFixed(1)}px)`;
      return { p, c, x };
    }).filter(l => l.p.alpha > 0);
  }
  add([a, b]) {
    const P = [a * this.w, b * this.h], last = this.pts[this.pts.length - 1];
    if (last) this.along += Math.hypot(a - last[0] / this.w, b - last[1] / this.h);
    const col = this.B.ramp(this.along / this.B.length);
    for (const { p, x } of this.layers) {
      if (!last) { x.fillStyle = css(col, p.white); x.beginPath(); x.arc(P[0], P[1], p.lw * this.s / 2, 0, 7); x.fill(); continue; }
      const g = x.createLinearGradient(last[0], last[1], P[0], P[1]); g.addColorStop(0, css(this.lastCol, p.white)); g.addColorStop(1, css(col, p.white));
      x.strokeStyle = g; x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(P[0], P[1]); x.stroke();
    }
    this.pts.push(P); this.lastCol = col;
  }
  drawOnto(ctx) {                                   // added on top, so lines that cross each other glow brighter
    for (const { p, c } of this.layers) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = p.alpha; ctx.drawImage(c, 0, 0); ctx.restore(); }
  }
}
function gradientLine(ctx, scratch, pts, w, h, B, px) { if (!pts.length) return; const L = new GradientLine(w, h, B, scratch, px); for (const p of pts) L.add(p); L.drawOnto(ctx); }
// One Euro filter: steadies the pinch point when the hand moves slowly, follows closely when it moves fast
class Steady {
  constructor(minCutoff, beta) { this.minCutoff = minCutoff; this.beta = beta; this.x = null; this.dx = 0; this.t = 0; }
  static a(cut, dt) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  filter(x, t) {
    if (this.x == null) { this.x = x; this.t = t; return x; }
    const dt = Math.max(1e-3, (t - this.t) / 1000); this.t = t;
    this.dx += Steady.a(1.2, dt) * ((x - this.x) / dt - this.dx);
    this.x += Steady.a(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (x - this.x);
    return this.x;
  }
}
// cover-fit an image, a canvas or a video frame into a square canvas (optionally mirrored like a selfie)
function cover(ctx, src, w, h, mirror) {
  const iw = src.videoWidth || src.naturalWidth || src.width, ih = src.videoHeight || src.naturalHeight || src.height;
  if (!iw || !ih) return false;
  const k = Math.max(w / iw, h / ih);
  ctx.save(); if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k); ctx.restore(); return true;
}

// The icons, drawn exactly as in the Figma design (a 38 × 38 icon box; Done's is 44 × 44)
const icon = (box, d, sw) => `<svg viewBox="0 0 ${box} ${box}"><path d="${d}" fill="none" stroke="url(#zmIconRim)" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICONS = {
  trash: icon(38, 'M8.7 11.05h20.58M15.03 11.05V8.2h7.92v2.85M11.87 11.05l1.42 19h11.4l1.43-19M16.62 16.6v8.7M21.37 16.6v8.7', 2),
  done: icon(44, 'M9.1 22.87l8.25 8.25L34.77 13.7', 3.64),
  close: icon(38, 'M10.3 10.3l17.42 17.42M27.72 10.3L10.3 27.72', 3.17),
  undo: icon(38, 'M14.2 10.3L7.1 17.43l7.1 7.12M7.9 17.43h15.04a7.92 7.92 0 0 1 0 15.83H18.98', 3),
  retake: '<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.1-5M19 4.5V8h-3.5" fill="none" stroke="url(#zmIconRim)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  brush: '<svg viewBox="-6 -6 71 38"><g filter="url(#zmBrushShadow)"><path d="M0 26.07C.94 14.91 6.36-5.64 20.52 1.46 38.22 10.32 44.12 36.46 59 1.46" fill="none" stroke="url(#zmBrushGrad)" stroke-opacity=".8" stroke-width="10" stroke-linecap="round"/></g></svg>',
};
const DEFS = `<svg width="0" height="0" style="position:absolute"><defs>
  <linearGradient id="zmIconRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc2a0"/><stop offset=".4" stop-color="#ff8fbf"/><stop offset=".8" stop-color="#c7a8ff"/><stop offset="1" stop-color="#a8c0ff"/></linearGradient>
  <linearGradient id="zmBrushGrad" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="#ff9a62"/><stop offset=".4" stop-color="#ff5c9a"/><stop offset=".8" stop-color="#a77bff"/><stop offset="1" stop-color="#6f9bff"/></linearGradient>
  <filter id="zmBrushShadow" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="4" stdDeviation="2" flood-color="#000" flood-opacity=".3"/></filter>
  <linearGradient id="zmRingGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a62"/><stop offset=".4" stop-color="#ff5c9a"/><stop offset=".75" stop-color="#a77bff"/><stop offset="1" stop-color="#6f9bff"/></linearGradient>
  <filter id="zmRingGlow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs></svg>`;

// Where everything sits in the Figma frame (1280 × 800), in Figma pixels: x, y (top left), size
const FIG = {
  W: 1280, H: 800,
  piece: { x: 349.8, y: 78.8, w: 589.4, h: 589.4 },                       // the stamp outline, tabs included
  cam: { x: 108, y: 92, w: 199, h: 332, label: 26.5 },                    // "Take a picture" box (label: middle of the text, from the box top)
  lens: { x: 144, y: 145, s: 128 }, shutter: { x: 163, y: 301, s: 90 },
  qr: { x: 108, y: 456.3, w: 199.1, h: 212.7, label: 27.5 },              // "Upload a photo" box
  qrCode: { x: 143, y: 510, w: 129, h: 130 },
  draw: { x: 973, y: 252, w: 199, h: 221, label: 37 },                    // "Draw" box
  brush: { x: 1017, y: 319, s: 112 },
  close: { x: 1010, y: 97, s: 118.5 }, undo: { x: 1014, y: 516, s: 117 },
  done: { x: 492, y: 596, s: 117.4 }, trash: { x: 683, y: 594, s: 117.4 },
};

// deps: { CONFIG, outline(body) → [[x,y]…] (y up), api, phoneUrl(), video, slotOf(v) → the slot already in place v or null,
//         onSent(v, canvas, redrawSlot), onClose() }
export function createZoom(deps) {
  const C = deps.CONFIG;
  const set = { hold: C.holdTime, grace: C.holdGrace, leave: C.holdLeave, hitPadding: C.holdHitPadding, ringGap: C.holdRingGap, repeat: C.undoRepeat };
  const brush = { ramp: makeRamp(C.brushColours || ['#ff9a62', '#ff5c9a', '#a77bff', '#6f9bff']), length: Math.max(0.05, C.brushColourLength ?? 0.6), width: C.brushWidth ?? 10, glow: Math.max(0, C.brushGlow ?? 1) };
  const root = document.createElement('div'); root.id = 'zoom'; root.hidden = true;
  root.innerHTML = `${DEFS}
    <svg class="zm-piece" aria-hidden="true"></svg>
    <canvas class="zm-on" data-c="photo"></canvas><canvas class="zm-on" data-c="live"></canvas><canvas class="zm-on zm-ink" data-c="ink"></canvas>
    <div class="zm-count"></div>
    <div class="zm-glass zm-box" data-b="cam"><span class="zm-label">Take a picture</span></div>
    <div class="zm-glass zm-box" data-b="qr"><span class="zm-label">Upload a photo</span></div>
    <div class="zm-glass zm-box" data-b="draw"><span class="zm-label">Draw</span></div>
    <div class="zm-glass zm-lens"><canvas width="320" height="320"></canvas></div>
    <button class="zm-glass zm-item zm-thin zm-shutter" data-k="shutter" aria-label="Take a picture"><span class="zm-orb"></span></button>
    <button class="zm-glass zm-item zm-thin off" data-k="retake" aria-label="Retake">${ICONS.retake}</button>
    <div class="zm-qr"><img alt="QR code for this place"></div>
    <button class="zm-glass zm-item zm-brush" data-k="brush" aria-label="Draw" aria-pressed="false">${ICONS.brush}</button>
    <button class="zm-glass zm-item zm-strong" data-k="undo" aria-label="Undo">${ICONS.undo}</button>
    <button class="zm-glass zm-item zm-strong" data-k="trash" aria-label="Empty the piece">${ICONS.trash}</button>
    <button class="zm-glass zm-item zm-strong zm-done" data-k="done" aria-label="Done">${ICONS.done}</button>
    <button class="zm-glass zm-item" data-k="close" aria-label="Close">${ICONS.close}</button>
    <svg class="zm-rings"></svg>
    <div class="zm-flash"></div>`;
  document.body.appendChild(root);
  const q = s => root.querySelector(s);
  const cv = name => q(`canvas[data-c="${name}"]`);
  const item = k => q(`[data-k="${k}"]`);
  const hold = new HoldToSelect(q('.zm-rings'), set);

  const st = { v: null, drawOn: false, strokes: [], photo: null, phoneSlot: null, counting: false, pen: null, mouse: null, mouseAt: 0, hand: null, handPen: null, lastActive: 0, L: null };
  const mk = () => document.createElement('canvas');
  const done = mk(), liveLayers = [mk(), mk(), mk()], workLayers = [mk(), mk(), mk()];   // finished lines; the line being drawn; spare layers

  // the stamp outline in "body" units, measured once, so the Figma outline box can be fitted exactly
  const unit = deps.outline(1);
  const ext = { x0: Math.min(...unit.map(p => p[0])), x1: Math.max(...unit.map(p => p[0])), y0: Math.min(...unit.map(p => -p[1])), y1: Math.max(...unit.map(p => -p[1])) };

  // ---------- layout: the Figma frame, scaled evenly to fit the screen and centred ----------
  function layout() {
    const W = innerWidth, H = innerHeight, k = Math.min(W / FIG.W, H / FIG.H), ox = (W - FIG.W * k) / 2, oy = (H - FIG.H * k) / 2;
    const X = v => ox + v * k, Y = v => oy + v * k;
    root.style.setProperty('--k', k);
    const box = (b, f) => { const el = q(`[data-b="${b}"]`); Object.assign(el.style, { left: X(f.x) + 'px', top: Y(f.y) + 'px', width: f.w * k + 'px', height: f.h * k + 'px' }); el.style.setProperty('--ly', f.label * k + 'px'); };
    const round = (el, f) => Object.assign(el.style, { left: X(f.x + f.s / 2) + 'px', top: Y(f.y + f.s / 2) + 'px', width: f.s * k + 'px', height: f.s * k + 'px' });
    box('cam', FIG.cam); box('qr', FIG.qr); box('draw', FIG.draw);
    round(q('.zm-lens'), FIG.lens); round(item('shutter'), FIG.shutter); round(item('retake'), FIG.shutter);   // Retake takes the shutter's place after a photo
    round(item('brush'), FIG.brush); round(item('close'), FIG.close); round(item('undo'), FIG.undo); round(item('done'), FIG.done); round(item('trash'), FIG.trash);
    Object.assign(q('.zm-qr').style, { left: X(FIG.qrCode.x) + 'px', top: Y(FIG.qrCode.y) + 'px', width: FIG.qrCode.w * k + 'px', height: FIG.qrCode.h * k + 'px' });
    // the big glass piece: the stamp outline fitted to its Figma box
    const fp = FIG.piece, S = fp.w * k / (ext.x1 - ext.x0);                       // S = the size of the square body, without the tabs
    const cx = X(fp.x) - ext.x0 * S, cy = Y(fp.y) - ext.y0 * S;                   // the body's centre on screen
    st.L = { S, cx, cy };
    const path = (body, ox2, oy2) => deps.outline(body).map((p, i) => (i ? 'L' : 'M') + (ox2 + p[0]).toFixed(1) + ' ' + (oy2 - p[1]).toFixed(1)).join('') + 'Z';
    const svg = q('.zm-piece'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.transformOrigin = `${cx}px ${cy}px`;   // it comes towards you from its place in the wall
    const main = path(S, cx, cy);
    svg.innerHTML = `<defs><linearGradient id="zmRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9a62"/><stop offset=".4" stop-color="#ff5c9a"/><stop offset=".8" stop-color="#a77bff"/><stop offset="1" stop-color="#6f9bff"/></linearGradient>
      <linearGradient id="zmGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd9ea" stop-opacity=".1"/><stop offset=".5" stop-color="#ff8cbc" stop-opacity=".1"/><stop offset="1" stop-color="#9a6bff" stop-opacity=".1"/></linearGradient>
      <clipPath id="zmInside"><path d="${main}"/></clipPath>
      <filter id="zmGlowRim" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${(3 * k).toFixed(2)}"/></filter></defs>
      <path d="${main}" fill="rgba(30,13,20,0.7)"/><path d="${main}" fill="url(#zmGlass)"/>
      <path d="${main}" fill="none" stroke="url(#zmRim)" stroke-width="${(14 * k).toFixed(1)}" stroke-opacity=".2" clip-path="url(#zmInside)" filter="url(#zmGlowRim)"/>
      <path d="${main}" fill="none" stroke="url(#zmRim)" stroke-width="${(3 * k).toFixed(2)}"/>`;
    q('.zm-rings').setAttribute('viewBox', `0 0 ${W} ${H}`);
    const s2 = S * Math.max(ext.x1 - ext.x0, ext.y1 - ext.y0) * 1.04, px = Math.round(s2 * Math.min(2, devicePixelRatio));
    for (const name of ['photo', 'live', 'ink']) {
      const c = cv(name);
      Object.assign(c.style, { left: (cx - s2 / 2) + 'px', top: (cy - s2 / 2) + 'px', width: s2 + 'px', height: s2 + 'px', clipPath: `path('${path(S * 0.985, s2 / 2, s2 / 2)}')` });
      c.width = c.height = px;
    }
    for (const c of [done, ...liveLayers, ...workLayers]) c.width = c.height = px;
    st.s2 = s2;
    if (st.pen) { st.pen.live = new GradientLine(px, px, brush, liveLayers, px / s2); for (const p of st.pen.pts) st.pen.live.add(p); }
    Object.assign(q('.zm-count').style, { left: (cx - S / 2) + 'px', top: (cy - S / 2) + 'px', width: S + 'px', height: S + 'px', fontSize: (S * 0.55) + 'px' });
    paintPhoto(); redrawAll();
  }

  // ---------- the piece: photo + drawing ----------
  function paintPhoto() { const c = cv('photo'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); if (st.photo) cover(x, st.photo, c.width, c.height, false); c.style.display = st.photo ? 'block' : 'none'; }
  function drawStrokes(x, w, h, lay) { for (const k of st.strokes) gradientLine(x, lay, k.pts, w, h, brush, w / st.s2); }
  function redrawAll() {                                                     // after undo, trash or a new size: draw every finished line again
    const x = done.getContext('2d'); x.clearRect(0, 0, done.width, done.height);
    for (const k of st.strokes) if (k !== st.pen) gradientLine(x, workLayers, k.pts, done.width, done.height, brush, done.width / st.s2);
    redraw();
  }
  let paintSoon = false;
  function redraw() {                                                        // at most once per screen frame, however fast the points come
    if (paintSoon) return; paintSoon = true;
    requestAnimationFrame(() => { paintSoon = false; paintInk(); });
  }
  function paintInk() {                                                      // the finished lines plus the line being drawn now
    const c = cv('ink'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(done, 0, 0);
    if (st.pen) st.pen.live.drawOnto(x);
  }
  const ink = cv('ink');
  const toPiece = (sx, sy) => { const r = ink.getBoundingClientRect(); return [(sx - r.left) / r.width, (sy - r.top) / r.height]; };
  const onPiece = (sx, sy) => { const { S, cx, cy } = st.L; return Math.abs(sx - cx) <= S / 2 && Math.abs(sy - cy) <= S / 2; };
  // is (sx, sy) on one of the round buttons (Done and Trash sit over the piece's bottom edge)?
  const onItem = (sx, sy) => hold.items.some(it => hold.enabled(it) && (g => Math.hypot(sx - g.x, sy - g.y) <= g.r)(hold.geom(it)));
  function penDown(sx, sy) {
    const p = toPiece(sx, sy);
    st.pen = { pts: [p], len: 0, live: new GradientLine(done.width, done.height, brush, liveLayers, done.width / st.s2) }; st.pen.live.add(p);
    st.strokes.push(st.pen); redraw();
  }
  function penMove(sx, sy) {
    if (!st.pen) return;
    const p = toPiece(sx, sy), l = st.pen.pts[st.pen.pts.length - 1], r = ink.getBoundingClientRect();
    if (Math.hypot((p[0] - l[0]) * r.width, (p[1] - l[1]) * r.height) < 1.5) return;   // ignore tiny wiggles
    st.pen.len += Math.hypot(p[0] - l[0], p[1] - l[1]);
    st.pen.pts.push(p); st.pen.live.add(p); redraw();
  }
  // the colour the line has reached right now (the colour of the dot on the hand cursor)
  const penColour = () => css(brush.ramp((st.pen ? st.pen.live ? st.pen.live.along : st.pen.len : 0) / brush.length), 0.15);
  function penUp() {
    if (!st.pen) return;
    const x = done.getContext('2d'), pen = st.pen; st.pen = null;
    pen.live.drawOnto(x); delete pen.live; redraw();   // the finished line joins the others
  }
  ink.addEventListener('pointerdown', e => { if (st.counting || !st.drawOn) return; try { ink.setPointerCapture(e.pointerId); } catch {} st.mousePen = true; penDown(e.clientX, e.clientY); st.lastActive = performance.now(); });
  ink.addEventListener('pointermove', e => { if (st.mousePen) penMove(e.clientX, e.clientY); });
  const mouseUp = () => { if (st.mousePen) { st.mousePen = false; penUp(); } };
  ink.addEventListener('pointerup', mouseUp); ink.addEventListener('pointercancel', mouseUp);
  root.addEventListener('pointermove', e => { st.mouse = { x: e.clientX, y: e.clientY, open: true }; st.mouseAt = performance.now(); st.lastActive = st.mouseAt; });
  root.addEventListener('pointerleave', () => { st.mouse = null; });

  // ---------- what each item does ----------
  const mark = () => { item('brush').classList.toggle('chosen', st.drawOn); item('brush').setAttribute('aria-pressed', st.drawOn); root.classList.toggle('zm-drawing', st.drawOn); };
  const nudge = el => { el.classList.remove('zm-nudge'); void el.offsetWidth; el.classList.add('zm-nudge'); };
  hold.add(item('brush'), () => { st.drawOn = !st.drawOn; if (!st.drawOn) { st.mousePen = false; penUp(); st.handPen = false; } mark(); });
  hold.add(item('undo'), el => { if (st.pen) penUp(); if (st.strokes.length) { st.strokes.pop(); redrawAll(); } else nudge(el); }, { repeat: true });
  const cameraReady = () => { const v = deps.video; return !!(v && v.srcObject && v.readyState >= 2 && v.videoWidth); };
  const showRetake = () => { item('retake').classList.toggle('off', !st.photo); item('shutter').classList.toggle('off', !!st.photo); };
  function countdown() {
    if (st.counting || !cameraReady()) return;
    st.counting = true; cv('live').style.display = 'block'; cv('photo').style.display = 'none';
    const cnt = q('.zm-count'), btn = st.photo ? item('retake') : item('shutter'), sh = hold.items.find(i => i.el === btn); let n = 3;
    const step = () => {
      if (st.v == null) { st.counting = false; sh.show = null; return; }                        // closed meanwhile
      if (!n) {
        cnt.textContent = ''; sh.show = null; cv('live').style.display = 'none';
        const f = q('.zm-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
        const shot = document.createElement('canvas'); shot.width = shot.height = 512;
        if (cameraReady()) { cover(shot.getContext('2d'), deps.video, 512, 512, true); st.photo = shot; st.phoneSlot = null; }   // mirrored, like the live view
        st.counting = false; showRetake(); paintPhoto(); return;
      }
      cnt.textContent = n; cnt.classList.remove('zm-tick'); void cnt.offsetWidth; cnt.classList.add('zm-tick'); sh.show = (4 - n) / 3; n--; setTimeout(step, 1000);
    };
    step();
  }
  hold.add(item('shutter'), countdown);
  hold.add(item('retake'), countdown);
  function emptyPiece() { st.pen = null; st.mousePen = false; st.handPen = false; st.strokes = []; st.photo = null; st.phoneSlot = null; showRetake(); paintPhoto(); redrawAll(); }
  hold.add(item('trash'), el => { if (!st.strokes.length && !st.photo) return nudge(el); emptyPiece(); });
  hold.add(item('done'), el => { if (!st.strokes.length && !st.photo) { nudge(el); return; } send(); });
  hold.add(item('close'), () => close());

  // ---------- Done: the piece (photo, drawing or both) goes into its place in the house ----------
  async function send() {
    if (st.pen) penUp();
    const v = st.v, size = 512, big = Math.round(size * 1.1);
    const c = document.createElement('canvas'); c.width = c.height = big; const x = c.getContext('2d');
    if (st.photo) cover(x, st.photo, big, big, false); else { x.fillStyle = '#1a0b12'; x.fillRect(0, 0, big, big); }
    const lay = [0, 1, 2].map(() => { const l = mk(); l.width = l.height = big; return l; });
    drawStrokes(x, big, big, lay);
    const out = document.createElement('canvas'); out.width = out.height = size;
    out.getContext('2d').drawImage(c, (big - size) / 2, (big - size) / 2, size, size, 0, 0, size, size);   // just the piece itself
    const redrawSlot = st.phoneSlot != null ? st.phoneSlot : deps.slotOf(v);
    st.sending = true; root.classList.add('zm-away');
    setTimeout(() => { root.classList.remove('zm-away'); close(); }, 900);
    deps.onSent(v, out, redrawSlot);
  }

  // ---------- open / close ----------
  function open(v, from) {
    st.v = v; st.strokes = []; st.photo = null; st.phoneSlot = null; st.counting = false; st.pen = null; st.mousePen = false; st.handPen = null; st.sending = false;
    st.drawOn = false; st.lastActive = performance.now();
    const url = deps.phoneUrl(); q('.zm-qr img').src = url ? deps.api.qr(url + (url.includes('?') ? '&' : '?') + 'slot=' + v) : '';
    q('.zm-qr').classList.toggle('unavailable', !url);
    showRetake(); hold.reset(); mark();
    root.hidden = false; layout();
    root.style.setProperty('--fx', `${from ? from.x - st.L.cx : 0}px`); root.style.setProperty('--fy', `${from ? from.y - st.L.cy : 0}px`);
    root.classList.remove('zm-come'); void root.offsetWidth; root.classList.add('zm-come');
  }
  function close() { if (st.v == null) return; st.v = null; st.counting = false; st.pen = null; st.mousePen = false; st.handPen = null; root.hidden = true; q('.zm-count').textContent = ''; deps.onClose(); }
  // a photo sent from a phone for this place: it lands on the piece (and you can still draw on it)
  function receivePhoto(slot, img) { if (st.v == null || st.sending) return; st.photo = img; st.phoneSlot = slot; showRetake(); paintPhoto(); }

  // ---------- every frame: the live camera, the hand, the rings ----------
  let lastT = performance.now();
  function tick(now) {
    if (st.v == null) return;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const ok = cameraReady();
    q('.zm-lens').classList.toggle('unavailable', !ok); item('shutter').classList.toggle('unavailable', !ok); item('retake').classList.toggle('unavailable', !ok);
    const lc = q('.zm-lens canvas'), lx = lc.getContext('2d');
    if (ok) cover(lx, deps.video, lc.width, lc.height, true); else { lx.fillStyle = '#14080e'; lx.fillRect(0, 0, lc.width, lc.height); }
    if (st.counting && ok) { const c = cv('live'); cover(c.getContext('2d'), deps.video, c.width, c.height, true); }
    // The hand draws (only once Draw is chosen): pinch the thumb and index finger together ON the piece to start,
    // move the pinched hand to draw, open the fingers to stop. While pinching, the pen moves with the whole hand
    // (fixed to the palm, which holds much stiller than the fingertips), steadied, and pulled along on a short
    // string, so small shakes never reach the line (see hand() below). A pinch that starts off the piece (or on a
    // button) does nothing. A split-second flicker in the pinch, or the camera losing the hand for a moment,
    // doesn't break the line.
    const h = st.hand, tip = st.tip;
    if (st.handPen) {
      const held = h && st.holding;
      const brief = h ? now - st.lastPinch <= (C.drawReleaseDelay ?? 0.25) * 1000 : now - st.handGoneAt <= (C.drawHandLost ?? 0.4) * 1000;
      if (!st.drawOn || st.counting || !(held || brief)) { st.handPen = false; penUp(); }
      else if (held) {
        const R = string(), dx = tip.x - st.penAt.x, dy = tip.y - st.penAt.y, d = Math.hypot(dx, dy);
        if (d > R) { st.penAt.x += dx * (1 - R / d); st.penAt.y += dy * (1 - R / d); }
        const k = 1 - Math.pow(1 - (0.6 - smooth() * 0.35), dt * 60);         // and the corners rounded off, so curves stay round
        st.penInk.x += (st.penAt.x - st.penInk.x) * k; st.penInk.y += (st.penAt.y - st.penInk.y) * k;
        penMove(st.penInk.x, st.penInk.y);
      }
    } else if (h && h.pinch && tip && st.drawOn && !st.counting && st.pinchLatch && h.pinchFor >= (C.drawPinchDelay ?? 0.1)) {
      st.pinchLatch = false;                                                  // the pinch has been held long enough to count
      const r = st.raw || tip;                                                // where the fingers really are now (not the steadied, trailing dot)
      if (onPiece(r.x, r.y) && !onItem(r.x, r.y)) { snapTo(r); st.handPen = true; st.penAt = { ...r }; st.penInk = { ...r }; penDown(r.x, r.y); }
    }
    // which pointer chooses: the mouse if it moved lately, else the hand (nothing while a line is being drawn).
    // With Draw chosen the hand points with its fingertips (where the cursor dot is), otherwise with the palm.
    const handPtr = h && (st.drawOn && tip ? { x: tip.x, y: tip.y, open: h.open } : { x: h.x, y: h.y, open: h.open });
    const ptr = st.pen ? null : (st.mouse && now - st.mouseAt < 1500 ? st.mouse : handPtr || st.mouse);
    if (h) st.lastActive = now;
    hold.update(ptr, now, dt);
    if (C.zoomIdleClose > 0 && now - st.lastActive > C.zoomIdleClose * 1000 && !st.counting) close();   // nobody there for a long time: close (nothing is sent)
  }
  // How smooth the hand's line is: drawSmoothing from 0 (follows every wobble) to 10 (very smooth).
  const smooth = () => Math.min(10, Math.max(0, C.drawSmoothing ?? 10)) / 10;
  const string = () => smooth() * 22;                                          // the "string" the pen is pulled along on, in pixels
  // the hand, from the house, in screen pixels, or null:
  // { x, y (the palm, already steadied), open, pinch, pinchFor (seconds the pinch has lasted),
  //   pinchGap (how far apart the thumb and index tips are, for the size of the hand), tips: { x, y } (between those tips) }
  let steady = null, lastRaw = null, odd = 0;
  function hand(h) {
    const now = performance.now(), was = !!(st.hand && st.hand.pinch);
    if (!h) { if (st.hand) st.handGoneAt = now; st.hand = null; st.pinchLatch = false; return; }
    if (!st.hand && now - (st.handGoneAt || 0) > 500) { steady = null; lastRaw = null; }   // a hand (back) after a while: start afresh
    // still pinching? A real pinch, or (once a line is going) the fingers still nearly together even if the
    // camera briefly calls the hand something else: lines no longer stop at odd moments
    const release = C.gestureSensitivity?.pinchRelease ?? 0.45;
    st.holding = !!h.pinch || (st.handPen && h.pinchGap != null && h.pinchGap < release * 1.15);
    if (st.holding) st.lastPinch = now;
    // where the hand points: between the fingertips; while pinching, fixed to the palm from the moment the pinch began
    if (!st.holding && !st.handPen) st.anchor = null;
    const tips = h.tips || h;
    if (st.holding && !st.anchor) st.anchor = { dx: tips.x - h.x, dy: tips.y - h.y };
    const raw = st.anchor ? { x: h.x + st.anchor.dx, y: h.y + st.anchor.dy } : tips;
    // a single wild frame (the camera mis-reading the hand) is ignored, so the cursor doesn't jump
    const ref = lastRaw;
    if (ref && Math.hypot(raw.x - ref.x, raw.y - ref.y) > (C.drawJumpLimit ?? 90) && odd < 2) { odd++; st.hand = { ...h }; return; }
    odd = 0; lastRaw = raw; st.raw = raw;
    if (!steady) { const cut = 3.5 - smooth() * 3.1, beta = 0.006 - smooth() * 0.0045; steady = [new Steady(cut, beta), new Steady(cut, beta)]; }
    st.tip = { x: steady[0].filter(raw.x, now), y: steady[1].filter(raw.y, now) };   // steady when slow, close behind when fast
    st.hand = { ...h };
    if (h.pinch && !was) st.pinchLatch = true;          // a pinch just started (kept until it has lasted long enough)
    if (!h.pinch) st.pinchLatch = false;
  }
  // start the steadying afresh from p (a line begins exactly where the fingers are)
  function snapTo(p) { if (steady) { steady[0].x = p.x; steady[1].x = p.y; steady[0].dx = steady[1].dx = 0; } st.tip = { ...p }; }
  // the hand cursor while Draw is chosen: a small dot (glowing in the line's colour at the end of the line while drawing), else null
  function drawCursor() {
    if (st.v == null || !st.drawOn || !st.hand || !st.tip) return null;
    const at = st.handPen && st.penInk ? st.penInk : st.tip;
    return { x: at.x, y: at.y, pinching: !!(st.holding || st.handPen), colour: penColour() };
  }
  addEventListener('resize', () => { if (st.v != null) layout(); });
  addEventListener('keydown', e => { if (st.v != null && e.key === 'Escape') close(); });
  return { open, close, tick, hand, receivePhoto, drawCursor, isOpen: () => st.v != null, place: () => st.v, hold, _state: st };
}
