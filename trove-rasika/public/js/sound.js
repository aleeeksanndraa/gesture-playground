// Rasika's copy: the sound of the house, made live in the browser with the Web Audio API (no audio files).
//
// The background: a slow, warm pad. A soft drone on the base note with a gentle fifth and octave above it
// (sine and triangle tones), through a mellow low-pass filter that drifts very slowly, with a slow volume
// "breathing" and a long, airy reverb (built from generated noise). No melody, no rhythm, no loop: it is
// made continuously, so there is never a seam or a click.
//
// Browsers only allow sound after a real click or key press, so it waits silently until the first one,
// then fades in. Inside the house it turns a little warmer and quieter. M mutes and unmutes (remembered
// on this computer). It pauses while the browser tab is hidden. All the settings are in settings.js.

const NOTES = { C: 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4, F: 5, 'F#': 6, GB: 6, G: 7, 'G#': 8, AB: 8, A: 9, 'A#': 10, BB: 10, B: 11 };
const MUTE_KEY = 'trove-rasika-sound-muted';

export function createSound(C) {
  const vol = () => clamp(C.soundVolume ?? 0.7, 0, 1);
  const bgVol = () => clamp(C.soundBackground ?? 0.5, 0, 1);
  const semis = NOTES[String(C.soundKey || 'D').trim().toUpperCase()] ?? 2;
  const root = 65.41 * Math.pow(2, semis / 12);         // the base note, low (C2 = 65.41 Hz … B2)

  let muted = !!C.soundStartMuted;
  try { const m = localStorage.getItem(MUTE_KEY); if (m != null) muted = m === '1'; } catch {}

  let ctx = null, master = null, padLevel = null, padFilter = null, reverb = null, insideNow = null;
  const glide = (param, value, seconds) => { const t = ctx.currentTime; param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.setTargetAtTime(value, t, Math.max(0.01, seconds / 3)); };

  // ---------- an airy reverb: a long, soft tail of noise that gets darker as it fades ----------
  function makeReverb() {
    const rate = ctx.sampleRate, len = Math.round(rate * 6), ir = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate, darker = 0.55 - 0.45 * Math.min(1, t / 4);      // later in the tail: more mellow
        lp += (Math.random() * 2 - 1 - lp) * darker;
        d[i] = lp * Math.exp(-t / 1.5) * Math.min(1, t / 0.03);              // soft start, long gentle fade
      }
    }
    const conv = ctx.createConvolver(); conv.buffer = ir; return conv;
  }

  // ---------- slow movement: an oscillator far below hearing, moving a value up and down ----------
  function lfo(seconds, depth, target, phase = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 1 / seconds; g.gain.value = depth; o.connect(g).connect(target);
    o.start(ctx.currentTime + phase * seconds); return o;
  }

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // everything ends here: the overall volume, then a gentle safety limiter so nothing can ever clip
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.knee.value = 12; limiter.ratio.value = 6; limiter.attack.value = 0.02; limiter.release.value = 0.6;
    master = ctx.createGain(); master.gain.value = 0;
    master.connect(limiter).connect(ctx.destination);
    reverb = makeReverb();
    const reverbOut = ctx.createGain(); reverbOut.gain.value = 0.55; reverb.connect(reverbOut).connect(master);

    // the pad: voices → breathing → mellow filter → (dry + reverb)
    padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.Q.value = 0.5; padFilter.frequency.value = 1100;
    lfo(47, 220, padFilter.frequency);                                       // a slow, subtle drift in the filter
    const breath = ctx.createGain(); breath.gain.value = 0.78;
    lfo(16, 0.2, breath.gain, 0.75);                                         // breathing: about 16 seconds in and out
    padLevel = ctx.createGain(); padLevel.gain.value = bgVol() * 0.42;
    breath.connect(padFilter).connect(padLevel);
    const dry = ctx.createGain(); dry.gain.value = 0.7; padLevel.connect(dry).connect(master);
    const send = ctx.createGain(); send.gain.value = 0.8; padLevel.connect(send).connect(reverb);

    // the voices: drone, octave, fifth, octave above, each gently swelling on its own slow cycle
    const voices = [
      { ratio: 1, type: 'sine', gain: 0.34, cents: 0, cycle: 29 },          // the drone
      { ratio: 2, type: 'triangle', gain: 0.11, cents: 0, cycle: 37 },      // an octave up, a little warmth
      { ratio: 2, type: 'sine', gain: 0.17, cents: 4, cycle: 23 },          // the same, a hair out of tune: gentle movement
      { ratio: 3, type: 'sine', gain: 0.13, cents: -2, cycle: 41 },         // the fifth above that
      { ratio: 4, type: 'sine', gain: 0.07, cents: 3, cycle: 31 },          // two octaves up
      { ratio: 6, type: 'sine', gain: 0.025, cents: 0, cycle: 53 },         // a faint, airy fifth on top
    ];
    for (const v of voices) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = v.type; o.frequency.value = root * v.ratio; o.detune.value = v.cents;
      g.gain.value = v.gain * 0.75; lfo(v.cycle, v.gain * 0.25, g.gain, Math.random());
      o.connect(g).connect(breath); o.start();
    }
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
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  // the first real click or key press anywhere starts the sound (before that, nothing happens)
  const unlock = () => { start(); if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); };
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });

  // M: mute and unmute everything, with a gentle fade; remembered on this computer
  function setMuted(m) {
    muted = m; try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch {}
    if (ctx) glide(master.gain, target(), 1.2);
  }
  addEventListener('keydown', e => {
    if (e.key.toLowerCase() !== 'm' || e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(e.target?.tagName || '')) return;
    setMuted(!muted);
  });

  // the tab hidden: fade out and pause; visible again: carry on and fade back in
  let hideTimer = 0;
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    clearTimeout(hideTimer);
    if (document.hidden) { glide(master.gain, 0, 0.4); hideTimer = setTimeout(() => { if (document.hidden) ctx.suspend().catch(() => {}); }, 500); }
    else ctx.resume().then(() => glide(master.gain, target(), 1.5)).catch(() => {});
  });

  // inside the house: a little warmer (less high end) and a little quieter, changing over about 2 seconds
  function setInside(inside) {
    if (!ctx || inside === insideNow) return;
    insideNow = inside;
    glide(padFilter.frequency, inside ? 800 : 1100, 2);
    glide(padLevel.gain, bgVol() * 0.42 * (inside ? 0.82 : 1), 2);
  }

  return { setInside, setMuted, isMuted: () => muted, started: () => !!ctx, _ctx: () => ctx };
}

function clamp(v, a, b) { return Math.min(b, Math.max(a, +v || 0)); }
