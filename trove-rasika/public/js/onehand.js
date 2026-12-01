// Follow only one hand: the user's right hand (or left, see settings.js: trackedHand).
//
// The camera still looks for up to two hands, so it can't lock onto the wrong one. Every hand it
// finds comes with a label ("Left" / "Right"); only the wanted hand is passed on, the other is
// dropped before anything else sees it. If two wanted hands are in view (two people), the one
// already followed stays followed until it has been gone for `switchHandAfter` seconds.
import { SETTINGS } from '../settings.js';

// hands.js gives MediaPipe the raw (un-mirrored) webcam picture; only the screen shows it mirrored.
// Tested with a real hand on Rasika's laptop camera: with this setup MediaPipe's "Right" label is
// the user's real right hand. swapHandedness flips it for a camera that does it the other way round.
export function realHand(label, swap = SETTINGS.swapHandedness) {
  let h = label === 'Right' ? 'right' : label === 'Left' ? 'left' : null;
  if (h && swap) h = h === 'right' ? 'left' : 'right';
  return h;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class OneHand {
  constructor({
    want = SETTINGS.trackedHand,
    switchMs = SETTINGS.switchHandAfter * 1000,
    hintMs = (SETTINGS.wrongHandHintAfter ?? 1) * 1000,   // the 'use your right hand' message is gone; kept for later
    swap = SETTINGS.swapHandedness,
    maxJump = 0.3,
  } = {}) {
    Object.assign(this, { want, switchMs, hintMs, swap, maxJump });
    this.lockId = null; this.lockSeen = 0; this.lockWrist = null; this.wrongSince = null;
  }

  // detections: [{ landmarks, label }] → only the wanted hand's detections.
  keep(dets) { return dets.filter(d => realHand(d.label, this.swap) === this.want); }

  // After the tracker has matched hands to tracks: the one track to follow (or none).
  pick(tracks, now) {
    const live = tracks.filter(t => !t.lost);
    let t = live.find(q => q.id === this.lockId);
    if (!t) {
      const gone = now - this.lockSeen;
      if (this.lockId == null || gone >= this.switchMs) t = live[0];
      // the same hand, back after a short dropout as a new track, right where it was lost
      else t = live.find(q => this.lockWrist && dist(q.wrist, this.lockWrist) < this.maxJump);
    }
    if (t) { this.lockId = t.id; this.lockSeen = now; this.lockWrist = t.wrist; return [t]; }
    if (this.lockId != null && now - this.lockSeen >= this.switchMs) this.lockId = null;
    const lost = tracks.find(q => q.id === this.lockId);   // briefly lost: passed on as lost
    return lost ? [lost] : [];
  }

  // true once only the other hand has been in view for `wrongHandHintAfter` seconds.
  wrong(dets, now) {
    const onlyOther = dets.length > 0 && !dets.some(d => realHand(d.label, this.swap) === this.want);
    if (!onlyOther) this.wrongSince = null;
    else if (this.wrongSince == null) this.wrongSince = now;
    return this.wrongSince != null && now - this.wrongSince >= this.hintMs;
  }
}
