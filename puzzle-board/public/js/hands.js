// Hand tracking for the board: webcam → MediaPipe HandLandmarker → gestures.
// The tracking and gesture recognition live in ../js/gestures.js at the repository root.
// With the Node server these live at /vendor, /models and /shared. As static files (GitHub Pages)
// they are three folders up, at the root of the repository.
import { online } from './api.js';
const ROOT = online ? new URL('../../../', import.meta.url).href : '/';
const { FilesetResolver, HandLandmarker } = await import(ROOT + 'vendor/tasks-vision/vision_bundle.mjs');
const { HandTracker, G } = await import(online ? ROOT + 'js/gestures.js' : '/shared/gestures.js');

export { G };

// keep(track): optional; a hand it says no to is dropped straight away, before anything else sees it
// (the house uses this to ignore the left hand completely).
export async function startHands(video, onHands, { maxHands = 2, filter = null, keep = null } = {}) {
  const fileset = await FilesetResolver.forVisionTasks(ROOT + 'vendor/tasks-vision/wasm');
  const opts = delegate => ({
    baseOptions: { modelAssetPath: ROOT + 'models/hand_landmarker.task', delegate },
    runningMode: 'VIDEO',
    // Look for more hands than one person has (handFilter.numHands, 4), so people walking past
    // behind the player can't push the player's own hands out of the tracker. HandFilter (below)
    // then keeps only the player's two.
    numHands: filter?.numHands ?? maxHands,
    minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.4, minTrackingConfidence: 0.4,
  });
  let lm, delegate;
  try { lm = await HandLandmarker.createFromOptions(fileset, opts('GPU')); delegate = 'GPU'; }
  catch { lm = await HandLandmarker.createFromOptions(fileset, opts('CPU')); delegate = 'CPU'; }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, facingMode: 'user' }, audio: false,
  });
  video.srcObject = stream;
  await video.play();

  const tracker = new HandTracker();
  const hf = filter ? new HandFilter(filter) : null;
  const stats = { delegate, fps: 0, last: 0, filter: hf };
  const step = () => {
    if (video.readyState >= 2) {
      const now = performance.now();
      const r = lm.detectForVideo(video, now);
      if (stats.last) stats.fps = stats.fps * 0.9 + (1000 / (now - stats.last)) * 0.1;
      stats.last = now;
      let tracks = tracker.update(r.landmarks.map((landmarks, i) => ({ landmarks, hand: (r.handedness || r.handednesses)?.[i]?.[0]?.categoryName })), now);
      if (keep) tracks = tracks.filter(keep);
      onHands(hf ? hf.update(tracks, now, (video.videoWidth || 4) / (video.videoHeight || 3)) : tracks, now);
    }
    schedule();
  };
  const schedule = () => 'requestVideoFrameCallback' in HTMLVideoElement.prototype
    ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step);
  schedule();
  stats.tracker = tracker;   // so a page can set tracker.palmCursor / tracker.tipCursor
  return stats;
}

// One player at a time. Before anything moves, the person registers by holding up one open hand
// for a moment (or both, with startHands: 2 in config.js); after that only their hands are listened to,
// and everybody else in the camera (people walking past or waiting behind) is ignored. Registering with
// one hand keeps a place free for the other hand: it joins as soon as it is raised next to the first.
// A player's hand that drops out of view is picked up again only when a new hand looks like it:
// the same side (left / right), about the same size (people farther back have smaller hands in
// the picture) and within arm's reach of where the player was. When none of the player's hands
// have been seen for `releaseMs`, the lock lets go and the next person can register.
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const sz = t => t.palmSize ?? t.scale;   // HandFilter's tilt-proof palm size when there is one
export class PlayerLock {
  // keep(): while it returns true the lock never lets go (e.g. a piece is open and the player is off scanning
  // the QR code with their phone); the countdown starts again from when it turns false.
  // hands: how many open hands it takes to register (1 or 2). secondHand: false = never pick up a second hand
  // (used when only the right hand is tracked).
  constructor({ holdMs = 1200, releaseMs = 15000, keep = null, hands = 1, secondHand = true } = {}) {
    Object.assign(this, { holdMs, releaseMs, keep, hands, secondHand, player: null, regKey: null, regSince: 0, progress: 0 });
  }
  get locked() { return !!this.player; }
  release() { this.player = null; this.regKey = null; this.progress = 0; }

  // all: the tracker's visible hands. Returns the player's hands (at most two); [] while nobody is registered.
  update(all, now, isOpen) {
    return this.player ? this.#follow(all, now) : this.#register(all, now, isOpen);
  }

  #register(all, now, isOpen) {
    return this.hands === 1 ? this.#registerOne(all, now, isOpen) : this.#registerTwo(all, now, isOpen);
  }

  // One open hand up: the biggest (nearest) open hand wins once it has been held up for holdMs.
  #registerOne(all, now, isOpen) {
    let best = null;
    for (const t of all) if (isOpen(t) && sz(t) && (!best || sz(t) > sz(best))) best = t;
    if (!best) { this.regKey = null; this.progress = 0; return []; }
    const key = String(best.id);
    if (key !== this.regKey) { this.regKey = key; this.regSince = now; }
    this.progress = Math.min(1, (now - this.regSince) / this.holdMs);
    if (this.progress < 1) return [];
    const x = best.wrist.x, y = best.wrist.y, scale = sz(best);
    // the second slot starts empty: the player's other hand (other side, same size, within reach) fills it
    const other = best.hand === 'Left' ? 'Right' : best.hand === 'Right' ? 'Left' : null;
    const slots = [{ id: best.id, hand: best.hand, scale, x, y }];
    if (this.secondHand) slots.push({ id: null, hand: other, scale, x, y });
    this.player = { slots, seen: now };
    this.#centre();
    return [best];
  }

  // Both open hands up, one left and one right, about the same size; the biggest (nearest) pair wins.
  #registerTwo(all, now, isOpen) {
    const open = all.filter(t => isOpen(t) && sz(t));
    let best = null;
    for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
      const a = open[i], b = open[j];
      if (a.hand && a.hand === b.hand) continue;
      const small = Math.min(sz(a), sz(b)), big = Math.max(sz(a), sz(b));
      if (small / big < 0.6) continue;
      if (!best || small > best.small) best = { a, b, small };
    }
    if (!best) { this.regKey = null; this.progress = 0; return []; }
    const key = [best.a.id, best.b.id].sort().join('-');
    if (key !== this.regKey) { this.regKey = key; this.regSince = now; }
    this.progress = Math.min(1, (now - this.regSince) / this.holdMs);
    if (this.progress < 1) return [];
    const slot = t => ({ id: t.id, hand: t.hand, scale: sz(t), x: t.wrist.x, y: t.wrist.y });
    this.player = { slots: [slot(best.a), slot(best.b)], seen: now };
    this.#centre();
    return [best.a, best.b];
  }

  #centre() {
    const s = this.player.slots, n = s.length;
    this.player.cx = s.reduce((a, t) => a + t.x, 0) / n; this.player.cy = s.reduce((a, t) => a + t.y, 0) / n;
    this.player.scale = s.reduce((a, t) => a + t.scale, 0) / n;
  }

  #follow(all, now) {
    const p = this.player, mine = [], taken = new Set();
    // keep the hands we already know, unless the tracker jumped one of them onto someone else's hand
    for (const s of p.slots) {
      const t = s.id != null && all.find(t => t.id === s.id);
      const r = t && sz(t) ? sz(t) / s.scale : 0;
      if (t && r > 0.55 && r < 1.8) { mine.push(t); taken.add(t.id); this.#keep(s, t); }
      else s.id = null;
    }
    // pick a lost hand up again: same side, same size, within reach of the player
    for (const s of p.slots) {
      if (s.id != null) continue;
      const reach = Math.max(0.3, p.scale * 10);
      let best = null, bestD = Infinity;
      for (const t of all) {
        if (taken.has(t.id) || !sz(t)) continue;
        if (s.hand && t.hand && s.hand !== t.hand) continue;
        const r = sz(t) / s.scale, dd = dist(t.wrist, { x: p.cx, y: p.cy });
        if (r < 0.65 || r > 1.6 || dd > reach) continue;
        if (dd < bestD) { best = t; bestD = dd; }
      }
      if (best) { s.id = best.id; mine.push(best); taken.add(best.id); this.#keep(s, best); }
    }
    if (mine.length) { p.seen = now; this.#centre(); }
    else if (this.keep?.()) p.seen = now;   // held open: no countdown
    else if (now - p.seen > this.releaseMs) this.release();
    return mine;
  }

  #keep(s, t) {
    s.x = t.wrist.x; s.y = t.wrist.y;
    s.scale = s.scale * 0.95 + sz(t) * 0.05;   // follows slowly when the player steps closer or back
    if (!s.hand && t.hand) s.hand = t.hand;
  }
}

// Keeps only the user's two hands out of everything the camera sees (settings: CONFIG.handFilter).
//  1. size: a hand smaller than minHandSize (wrist to middle-finger base, part of the picture height)
//     is too far from the camera: someone in the background.
//  2. zone: a hand outside the central active zone is ignored (people at the sides).
//  3. main hand: the biggest hand left (the nearest one).
//  4. second hand: only the other side (left vs right), about the same size and close to the main one.
//  5. lock-on: the chosen hands are followed from frame to frame (same track, or a hand of the same
//     size that reappears close to where it was). While locked, nobody else can take a hand's place;
//     after lockReleaseMs without seeing it the lock lets go and the choice starts fresh.
// `debug` keeps every hand and why it was kept or ignored, for the D view.
export class HandFilter {
  static defaults = { numHands: 4, minHandSize: 0.05, zone: { left: 0.15, right: 0.85, top: 0.02, bottom: 0.98 },
    secondSizeRatio: 0.65, secondMaxDistance: 10, secondLockedMaxDistance: 20, lockReleaseMs: 1000, lockMaxJump: 2.5, lockSizeRatio: 0.6,
    lockedMinSizeRatio: 0.6, lockedZoneMargin: 0.08 };
  constructor(cfg = {}) {
    this.cfg = { ...HandFilter.defaults, ...cfg, zone: { ...HandFilter.defaults.zone, ...(cfg.zone || {}) } };
    this.numHands = this.cfg.numHands;
    this.lock = { main: null, second: null };
    this.debug = { hands: [], zone: this.cfg.zone };
  }
  release() { this.lock.main = this.lock.second = null; }

  update(tracks, now, aspect = 4 / 3) {
    const c = this.cfg, z = c.zone, L = this.lock;
    // distances in picture heights: x is stretched by the aspect ratio so a hand measures the same whichever way it's turned
    const gap = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
    const ratio = (a, b) => Math.min(a, b) / Math.max(a, b);
    // hand size that doesn't shrink when the hand tilts or turns (which it does as you reach to the side):
    // measured in 3D (MediaPipe's z is depth, on the same scale as x), and the longer of the palm's
    // length (wrist → middle knuckle) and its width (index → little-finger knuckle, scaled to a length)
    const d3 = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y, ((a.z || 0) - (b.z || 0)) * aspect);
    const palm = lm => Math.max(d3(lm[0], lm[9]), d3(lm[5], lm[17]) * 1.3);
    const hands = tracks.filter(t => !t.lost && t.landmarks).map(t => {
      const lm = t.landmarks, size = palm(lm);
      t.palmSize = size;   // PlayerLock compares hands with this too
      return { t, x: (lm[0].x + lm[9].x) / 2, y: (lm[0].y + lm[9].y) / 2, size, side: t.hand, status: '' };
    });
    // a hand that is already locked on is kept more easily than a new one is taken: it may get a bit
    // smaller (lockedMinSizeRatio) and stray a bit outside the zone (lockedZoneMargin) before it is dropped
    const lockedIds = new Set([L.main?.id, L.second?.id].filter(v => v != null));
    for (const h of hands) {
      const sx = 1 - h.x, kept = lockedIds.has(h.t.id), m = kept ? c.lockedZoneMargin : 0;   // sx: as seen on screen (the camera picture is mirrored)
      if (h.size < c.minHandSize * (kept ? c.lockedMinSizeRatio : 1)) h.status = 'too small';
      else if (sx < z.left - m || sx > z.right + m || h.y < z.top - m || h.y > z.bottom + m) h.status = 'outside zone';
    }
    const ok = hands.filter(h => !h.status);

    // locks not seen for a while let go; a second hand left on its own becomes the main one
    for (const k of ['main', 'second']) if (L[k] && now - L[k].seen > c.lockReleaseMs) L[k] = null;
    if (!L.main && L.second) { L.main = L.second; L.second = null; }

    // the same hand as before: the same track, or one of about the same size close to where it was
    const follow = (slot, pool) => pool.find(h => h.t.id === slot.id)
      || pool.filter(h => (!slot.side || !h.side || h.side === slot.side) && ratio(h.size, slot.size) >= c.lockSizeRatio && gap(h, slot) <= c.lockMaxJump * slot.size)
              .sort((a, b) => gap(a, slot) - gap(b, slot))[0] || null;

    let main = L.main ? follow(L.main, ok) : [...ok].sort((a, b) => b.size - a.size)[0] || null;
    const ref = main || L.main;   // where the main hand is (or was a moment ago)
    const why = h => {   // why a hand can't be the second hand
      if (ref.side && h.side && h.side === ref.side) return 'same side';
      if (ratio(h.size, ref.size) < c.secondSizeRatio) return 'size differs';
      if (gap(h, ref) > c.secondMaxDistance * ref.size) return 'too far';
      return '';
    };
    let second = null;
    if (ref) {
      const rest = ok.filter(h => h !== main);
      if (L.second) {
        // a second hand already locked on may move a full arm span away (pulling two fists apart, say):
        // secondLockedMaxDistance, not the tighter secondMaxDistance used to pick a new one
        second = follow(L.second, rest);
        if (second && (ratio(second.size, ref.size) < c.secondSizeRatio || gap(second, ref) > c.secondLockedMaxDistance * ref.size)) second = null;
      } else {
        second = rest.filter(h => !why(h)).sort((a, b) => gap(a, ref) - gap(b, ref))[0] || null;
      }
      for (const h of rest) if (h !== second) h.status = L.second && !second ? 'not the locked hand' : why(h) || 'not the locked hand';
    } else for (const h of ok) h.status = 'not the locked hand';
    if (L.main && !main) for (const h of ok) if (h !== second && !h.status) h.status = 'not the locked hand';

    const slot = h => ({ id: h.t.id, x: h.x, y: h.y, size: h.size, side: h.side || (L.main && L.main.id === h.t.id ? L.main.side : null), seen: now });
    if (main) { main.status = 'main'; L.main = slot(main); }
    if (second) { second.status = 'second'; L.second = slot(second); }
    this.debug = { hands, zone: z, locked: !!(L.main || L.second) };
    return [main, second].filter(Boolean).map(h => h.t);
  }
}
