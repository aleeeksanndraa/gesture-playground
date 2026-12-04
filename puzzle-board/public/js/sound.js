// The sound of the house (from Rasika's copy), made live in the browser with the Web Audio API (no audio files).
//
// The background: slow, gentle solo piano that never repeats exactly. A soft felt-piano sound (built from a
// few sine tones per note, warm and rounded, with a soft touch) plays a calm chord progression in one key:
// a low bass note on each chord, a slow broken chord in the left hand and a sparse, wandering melody in the
// right, at a slow walking pace, with a long, airy reverb. Over a few minutes it slowly swells a little and
// settles again, like a quiet piece of background music.
//
// Browsers only allow sound after a real click or key press, so it waits silently until the first one,
// then fades in. Inside the house it turns a little warmer and quieter. M mutes and unmutes (remembered
// on this computer). It pauses while the browser tab is hidden. All the settings are in config.js.
//
// The glass sounds: touching a tile (with the hand or the mouse) sometimes plays one soft glass sound, together with
// its glow, on a note from a calm scale in the same key, so chimes always sound good with the piano.

const NOTES = { C: 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4, F: 5, 'F#': 6, GB: 6, G: 7, 'G#': 8, AB: 8, A: 9, 'A#': 10, BB: 10, B: 11 };
const MUTE_KEY = 'trove-sound-muted';

// The chords, in steps from the key's base note, and their notes: a calm, warm progression
//   I – IV(maj7) – I – V – vi(7) – IV(add9) – I – V(sus4) … then a second, gentler version
const CHORDS = {
  I: [0, [0, 4, 7]], IV7: [5, [0, 4, 7, 11]], V: [7, [0, 4, 7]], vi7: [9, [0, 3, 7, 10]], IV9: [5, [0, 4, 7, 14]],
  Vsus: [7, [0, 5, 7]], iii: [4, [0, 3, 7]], ii7: [2, [0, 3, 7, 10]], IV: [5, [0, 4, 7]],
};
const PROGRESSION = ['I', 'IV7', 'I', 'V', 'vi7', 'IV9', 'I', 'Vsus', 'vi7', 'iii', 'IV7', 'I', 'ii7', 'IV', 'Vsus', 'V'];
const SCALE = [0, 2, 4, 5, 7, 9, 11];           // the major scale, for the melody's in-between notes

export function createSound(C) {
  const vol = () => clamp(C.soundVolume ?? 0.7, 0, 1);
  const musicVol = () => clamp(C.soundBackground ?? 0.5, 0, 1);
  const key = NOTES[String(C.soundKey || 'C').trim().toUpperCase()] ?? 0;
  const beat = () => 60 / clamp(C.soundTempo ?? 64, 30, 120);   // seconds per beat

  let muted = !!C.soundStartMuted;
  try { const m = localStorage.getItem(MUTE_KEY); if (m != null) muted = m === '1'; } catch {}

  let ctx = null, master = null, music = null, tone = null, reverb = null, chimes = null, insideNow = null, timer = 0;
  const glide = (param, value, seconds) => { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.setTargetAtTime(value, t, Math.max(0.01, seconds / 3)); };

  // ---------- an airy reverb: a long, soft tail of noise that gets darker as it fades ----------
  function makeReverb() {
    const rate = ctx.sampleRate, len = Math.round(rate * 5), ir = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate, darker = 0.6 - 0.45 * Math.min(1, t / 3.5);      // later in the tail: more mellow
        lp += (Math.random() * 2 - 1 - lp) * darker;
        d[i] = lp * Math.exp(-t / 1.2) * Math.min(1, t / 0.02);              // soft start, long gentle fade
      }
    }
    const conv = ctx.createConvolver(); conv.buffer = ir; return conv;
  }

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // everything ends here: the overall volume, then a gentle safety limiter so nothing can ever clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.knee.value = 12; limiter.ratio.value = 8; limiter.attack.value = 0.003; limiter.release.value = 0.5;
    // and a soft ceiling just under full scale: even with every volume at full, it can't clip
    const ceiling = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1; curve[i] = 0.95 * Math.tanh(x / 0.95); }
    ceiling.curve = curve; ceiling.oversample = '2x';
    master = ctx.createGain(); master.gain.value = 0;
    master.connect(limiter).connect(ceiling).connect(ctx.destination);
    reverb = makeReverb();
    const reverbOut = ctx.createGain(); reverbOut.gain.value = 0.5; reverb.connect(reverbOut).connect(master);
    // the piano: all notes → a warm tone filter (softer inside) → the music volume → (dry + reverb)
    tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.4; tone.frequency.value = 5200;
    music = ctx.createGain(); music.gain.value = musicVol() * 1.5;
    tone.connect(music);
    const dry = ctx.createGain(); dry.gain.value = 0.75; music.connect(dry).connect(master);
    const send = ctx.createGain(); send.gain.value = 0.55; music.connect(send).connect(reverb);
    // the glass chimes: their own volume (a little quieter inside) → (dry + the same airy reverb)
    chimes = ctx.createGain(); chimes.gain.value = chimeVol() * chimeOut();
    const cDry = ctx.createGain(); cDry.gain.value = 1; chimes.connect(cDry).connect(master);
    const cSend = ctx.createGain(); cSend.gain.value = 0.22;   // only a little reverb: a long tail makes glass sound like a bell chimes.connect(cSend).connect(reverb);
  }

  // ---------- one soft felt-piano note ----------
  // midi: the note (60 = middle C); vel: how hard (0–1); len: seconds before the key is let go
  function piano(t, midi, vel, len) {
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.2;
    const bright = Math.min(7000, 500 + f * 2.2 + vel * 1600);                // softer touch = darker
    lp.frequency.setValueAtTime(bright, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(260, f * 1.8), t + 2.2);   // the tone mellows as it rings
    out.connect(lp).connect(tone);
    const ring = clamp(7 - Math.log2(f / 65) * 1.2, 1.8, 7);                   // low notes ring longer than high ones
    const parts = [[1, 1, 0], [1, 0.5, 1.6], [2, 0.38, 0], [3, 0.16, 0], [4, 0.08, 0], [5, 0.035, 0], [6, 0.018, 0]];
    const end = t + len + 1.6;
    for (const [n, a, cents] of parts) {
      const fn = f * n * Math.sqrt(1 + 0.00035 * n * n);                      // piano strings are slightly out of tune with themselves
      if (fn > 9000) break;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = fn; o.detune.value = cents;                         // two strings for the base tone: a gentle shimmer
      const peak = a * vel * 0.22, tau = ring / (1 + 0.7 * (n - 1));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.007 + (1 - vel) * 0.006);    // a soft felt touch, no click
      g.gain.setTargetAtTime(peak * 0.35, t + 0.01, tau * 0.12);              // the quick first fall…
      g.gain.setTargetAtTime(0, t + 0.01 + tau * 0.25, tau * 0.45);           // …then the long, soft ring
      o.connect(g).connect(out); o.start(t); o.stop(end);
    }
    out.gain.setValueAtTime(1, t);
    out.gain.setTargetAtTime(0, t + len, 0.35);                               // the damper: a soft release
  }

  // ---------- the music: a gentle, never-repeating piece, written a little ahead of time ----------
  let nextBeat = 0, beatNo = 0, melody = 72, arcStart = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const near = (pc, around, lo, hi) => {                                      // the note of this pitch (steps from the key) closest to `around`
    let best = null; for (let m = lo; m <= hi; m++) if (((m - key) % 12 + 12) % 12 === ((pc % 12) + 12) % 12 && (best == null || Math.abs(m - around) < Math.abs(best - around))) best = m; return best;
  };
  function writeBeat(t, b) {
    const per = 8, chordName = PROGRESSION[Math.floor(b / per) % PROGRESSION.length], [deg, tones] = CHORDS[chordName], inChord = b % per;
    // a slow swell over about 2½ minutes: a little fuller and louder, then quiet and spacious again
    const arc = 0.5 - 0.5 * Math.cos(2 * Math.PI * (t - arcStart) / 150), dyn = 0.7 + 0.3 * arc;
    const B = beat(), human = () => rnd(-0.02, 0.025);
    const chordPcs = tones.map(x => (deg + x) % 12);
    if (inChord === 0) {                                                      // the bass note, held through the chord
      const bass = near(deg, 41, 36, 47);
      piano(t + Math.max(0, human()), bass, 0.5 * dyn, B * 7.5);
      if (Math.random() < 0.5 + arc * 0.3) piano(t + 0.03, bass + 12, 0.28 * dyn, B * 7);
    }
    // the left hand: a slow broken chord in the middle
    const lh = [[1, 1], [2, 2], [3, 1], [5, 2], [6, 1]].find(([at]) => at === inChord);
    if (lh && Math.random() < 0.55 + 0.35 * arc) {
      const pc = chordPcs[lh[1] % chordPcs.length];
      piano(t + Math.max(0, human()), near(pc, 55, 48, 62), rnd(0.25, 0.36) * dyn, B * rnd(3, 5));
    }
    // the right hand: a sparse melody that wanders gently, mostly on the chord's notes
    const chance = (inChord === 0 ? 0.65 : inChord % 2 === 0 ? 0.4 : 0.18) * (0.55 + 0.6 * arc);
    if (Math.random() < chance) {
      const pcs = Math.random() < 0.7 ? chordPcs : SCALE;
      const options = [];
      for (const pc of pcs) for (const m of [near(pc, melody - 5, 62, 79), near(pc, melody, 62, 79), near(pc, melody + 5, 62, 79)]) if (m != null && !options.includes(m)) options.push(m);
      options.sort((a, c) => Math.abs(a - melody) - Math.abs(c - melody));
      const m = pick(options.slice(0, 3));                                    // small steps feel calm
      melody = m;
      const when = t + Math.max(0, human()) + (Math.random() < 0.15 ? B / 2 : 0);
      piano(when, m, rnd(0.32, 0.5) * dyn, B * rnd(1.5, 3.5));
      if (inChord === 0 && Math.random() < 0.3) { const low = near(chordPcs[1], m - 4, 55, m - 3); if (low != null) piano(when + 0.02, low, 0.25 * dyn, B * 3); }   // now and then a soft note below
    }
  }
  function scheduler() {
    if (!ctx || ctx.state !== 'running' || muted) return;
    const ahead = ctx.currentTime + 1.2;
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.1;       // after a pause: carry on from now, nothing piles up
    while (nextBeat < ahead) { writeBeat(nextBeat, beatNo); beatNo++; nextBeat += beat(); }
  }

  // ---------- the glass chimes: a soft tap on a small piece of glass, when a tile is touched ----------
  const chimeVol = () => clamp(C.chimeVolume ?? 0.5, 0, 1);
  const chimeOut = () => clamp(C.chimeOutside ?? 1, 0, 3);   // outside the house the clinks are this much louder (inside: 0.75)
  const midiOf = (name, fallback) => {                                      // 'G4' → 67
    const m = /^([A-G])([#b]?)(-?\d)$/i.exec(String(name || '').trim()); if (!m) return fallback;
    return 12 * (+m[3] + 1) + NOTES[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  // the notes chimes can play: the scale, in the music's key, between the lowest and highest note
  const chimeNotes = (() => {
    const scale = (Array.isArray(C.chimeScale) && C.chimeScale.length ? C.chimeScale : [0, 2, 4, 7, 9]).map(x => ((x % 12) + 12) % 12);
    const lo = midiOf(C.chimeLowest, 67), hi = Math.max(lo, midiOf(C.chimeHighest, 86)), out = [];
    for (let m = lo; m <= hi; m++) if (scale.includes(((m - key) % 12 + 12) % 12)) out.push(m);
    return out.length ? out : [72];
  })();
  const ringing = [], recent = [], recentNotes = [], lastByTile = new Map();
  let lastChime = 0;
  // A few different soft glass sounds, picked at random for each touch:
  //   tink — a small glass tapped lightly · wine — the rim of a wine glass, almost a pure tone, a little longer
  //   beads — two glass beads touching, a tiny double click · bowl — a small glass bowl, lower and rounder
  // ratios: the glass's tones (not in tune with each other, that's what makes it glass and not a bell),
  // amps: how loud each is, lives: how long each rings (the higher ones fade faster)
  const VOICES = [
    { name: 'tink', weight: 0.35, ratios: [1, 2.32, 4.25, 6.63], amps: [1, 0.45, 0.2, 0.08], lives: [1, 0.45, 0.25, 0.15], ring: 1, tap: 0.09, octave: 0, soft: 1 },
    { name: 'wine', weight: 0.25, ratios: [1, 2.74], amps: [1, 0.14], lives: [1, 0.3], ring: 2.2, tap: 0.025, octave: 0, soft: 0.8 },
    { name: 'beads', weight: 0.2, ratios: [1, 2.9, 5.2], amps: [1, 0.35, 0.12], lives: [1, 0.4, 0.2], ring: 0.35, tap: 0.14, octave: 12, soft: 1.1, twice: true },
    { name: 'bowl', weight: 0.2, ratios: [1, 2.71, 5.15], amps: [1, 0.3, 0.1], lives: [1, 0.4, 0.2], ring: 1.8, tap: 0.04, octave: -12, soft: 0.7 },
  ];
  let vary = (a, b) => a + Math.random() * (b - a);
  let tap = null;
  function glass(t, midi, level, voice, rnd = Math.random) {
    vary = (a, b) => a + rnd() * (b - a);
    // every sound is a little different, like real glass: a slightly different ring, brightness and tone
    const f = 440 * Math.pow(2, (midi - 69) / 12), ring = clamp(C.chimeRing ?? 0.35, 0.08, 2) * voice.ring * vary(0.8, 1.25);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4; lp.frequency.value = clamp(C.chimeSoftness ?? 5000, 1500, 12000) * voice.soft * vary(0.85, 1.15);
    lp.connect(chimes);
    if (!tap) {                                                               // a few milliseconds of soft noise: the touch
      const n = Math.round(ctx.sampleRate * 0.02); tap = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = tap.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0025)) * Math.min(1, i / 24);
    }
    const hits = voice.twice ? [[0, 1], [vary(0.025, 0.05), vary(0.4, 0.65)]] : [[0, 1]];   // beads touch twice
    for (const [dt, k] of hits) {
      const at = t + dt, src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), tg = ctx.createGain();
      src.buffer = tap; bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * vary(1.8, 2.6)); bp.Q.value = 1.2; tg.gain.value = level * k * voice.tap * vary(0.7, 1.3);
      src.connect(bp).connect(tg).connect(lp); src.start(at);
      voice.ratios.forEach((ratio, j) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f * ratio * (j === 0 ? 1 : vary(0.985, 1.015));
        const peak = voice.amps[j] * level * k * 0.14 * (j === 0 ? 1 : vary(0.7, 1.3)), tau = ring * voice.lives[j] / 4;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(peak, at + 0.002);                   // a quick but soft touch
        g.gain.setTargetAtTime(0, at + 0.002, tau);
        o.connect(g).connect(lp); o.start(at); o.stop(at + ring * voice.lives[j] + 0.2);
      });
    }
    ringing.push(t + ring * 0.6);
  }
  // Every piece has its own soft glass clink: its own note in the scale, its own kind of glass and its own
  // little ring and brightness, chosen once from the piece's number, so the same piece always sounds the same
  // and moving across the house plays the pieces one by one, each with its own sound.
  const seeded = seed => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const pieceSound = new Map();
  function soundOf(id) {
    if (pieceSound.has(id)) return pieceSound.get(id);
    const r = seeded(id * 7919 + 13), n = chimeNotes.length;
    let w = r() * VOICES.reduce((a, v) => a + v.weight, 0), voice = VOICES[0];
    for (const v of VOICES) { w -= v.weight; if (w <= 0) { voice = v; break; } }
    let midi = chimeNotes[Math.floor(r() * n)] + voice.octave;
    if (midi > chimeNotes[n - 1] + 2 || midi < chimeNotes[0] - 12) midi -= voice.octave;     // never too high or too low
    const own = { midi, voice, seed: Math.floor(r() * 1e9), level: 0.75 + r() * 0.25 };
    pieceSound.set(id, own); return own;
  }
  // a piece was touched (id, its height 0 … 1, its side): play its own clink
  function touch(id, height, side) {
    if (!ctx || muted || document.hidden || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (lastByTile.get(id) ?? -9) < 0.5) return;                      // the hand flickering on a piece's edge: once is enough
    lastByTile.set(id, now);
    if (Math.random() > clamp(C.chimeChance ?? 1, 0, 1)) return;
    while (ringing.length && ringing[0] < now) ringing.shift();
    if (ringing.length >= Math.max(1, C.chimeMaxAtOnce ?? 6)) return;        // never too many at once
    const t = Math.max(now + 0.005, lastChime + clamp(C.chimeGap ?? 0.08, 0, 2));
    if (t - now > 0.3) return;                                              // a very fast sweep: skip rather than pile up
    while (recent.length && recent[0] < now - 1) recent.shift();
    recent.push(now);
    const busy = recent.length >= 5 ? 0.55 : recent.length >= 3 ? 0.75 : 1;  // a quick sweep plays softer
    const own = soundOf(id);
    lastChime = t;
    glass(t, own.midi, busy * own.level, own.voice, seeded(own.seed));     // the piece's own sound, the same every time
  }

  // the level the master should be at right now
  const target = () => (muted || document.hidden ? 0 : vol());

  function start() {
    if (ctx) return;
    try { build(); } catch { ctx = null; return; }                            // no Web Audio here: stay silent
    insideNow = null;
    const t = ctx.currentTime;
    master.gain.setValueAtTime(0, t);
    master.gain.linearRampToValueAtTime(target(), t + Math.max(0.1, C.soundFadeIn ?? 4));   // the gentle fade-in
    nextBeat = t + 0.3; beatNo = 0; arcStart = t;
    timer = setInterval(scheduler, 250); scheduler();
    if (ctx.state === 'suspended') ctx.resume().then(scheduler).catch(() => {});
  }
  // the first real click or key press anywhere starts the sound (before that, nothing happens)
  const unlock = () => { start(); if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); };
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });

  // M: mute and unmute everything, with a gentle fade; remembered on this computer, and every other tab
  // with the house open in this browser follows along (otherwise a second tab would keep playing)
  function apply(m) { muted = m; if (ctx) { glide(master.gain, target(), 1.2); if (!m) scheduler(); } }
  function setMuted(m) { apply(m); try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch {} }
  addEventListener('storage', e => { if (e.key === MUTE_KEY && e.newValue != null) apply(e.newValue === '1'); });
  addEventListener('keydown', e => {
    const isM = e.code === 'KeyM' || (e.key || '').toLowerCase() === 'm';   // the M key on any keyboard layout
    if (!isM || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(e.target?.tagName || '')) return;
    setMuted(!muted);
  });

  // the tab hidden: fade out and pause; visible again: carry on and fade back in
  let hideTimer = 0;
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    clearTimeout(hideTimer);
    if (document.hidden) { glide(master.gain, 0, 0.4); hideTimer = setTimeout(() => { if (document.hidden) ctx.suspend().catch(() => {}); }, 500); }
    else ctx.resume().then(() => { glide(master.gain, target(), 1.5); scheduler(); }).catch(() => {});
  });

  // inside the house: a little warmer (less high end) and a little quieter, changing over about 2 seconds
  function setInside(inside) {
    if (!ctx || inside === insideNow) return;
    insideNow = inside;
    glide(tone.frequency, inside ? 2600 : 5200, 2);
    glide(music.gain, musicVol() * 1.5 * (inside ? 0.82 : 1), 2);
    glide(chimes.gain, chimeVol() * (inside ? 0.75 : chimeOut()), 2);
  }

  // for testing: write the music for the next `seconds` straight away (used to render it offline)
  function writeAhead(seconds) { const end = ctx.currentTime + seconds; while (nextBeat < end) { writeBeat(nextBeat, beatNo); beatNo++; nextBeat += beat(); } }

  return { setInside, setMuted, touch, isMuted: () => muted, started: () => !!ctx, _ctx: () => ctx, _master: () => master, _writeAhead: writeAhead, _glass: (t, m, l, v = 0) => glass(t, m, l, VOICES[v]), _notes: () => chimeNotes };
}

function clamp(v, a, b) { return Math.min(b, Math.max(a, +v || 0)); }
