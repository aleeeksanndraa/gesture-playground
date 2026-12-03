// Hand tracking for the board: webcam → MediaPipe HandLandmarker → gestures.
// Gesture recognition: ./gestures.js (Rasika's own copy). Sensitivity: ../settings.js.
import { SETTINGS } from '../settings.js';
// Rasika's copy: always the laptop server; the engine and model are read (unchanged) from the
// repository's shared /vendor and /models folders.
const ROOT = '/';
const { FilesetResolver, HandLandmarker } = await import(ROOT + 'vendor/tasks-vision/vision_bundle.mjs');
const { HandTracker, G, classify } = await import('./gestures.js');
const { OneHand, realHand } = await import('./onehand.js');

export { G };

export async function startHands(video, onHands) {
  const fileset = await FilesetResolver.forVisionTasks(ROOT + 'vendor/tasks-vision/wasm');
  const opts = delegate => ({
    baseOptions: { modelAssetPath: ROOT + 'models/hand_landmarker.task', delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: SETTINGS.handTracking.findHand, minHandPresenceConfidence: SETTINGS.handTracking.keepHand, minTrackingConfidence: SETTINGS.handTracking.followHand,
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
  const one = new OneHand();   // only the right hand (settings.js: trackedHand)
  const stats = { delegate, fps: 0, last: 0, seeing: 'no hand', wrongHand: false };
  const step = () => {
    if (video.readyState >= 2) {
      const now = performance.now();
      const r = lm.detectForVideo(video, now);
      if (stats.last) stats.fps = stats.fps * 0.9 + (1000 / (now - stats.last)) * 0.1;
      stats.last = now;
      // every hand found, with its left/right label; the other hand never reaches the tracker
      const dets = r.landmarks.slice(0, 2).map((landmarks, i) => ({ landmarks, label: r.handedness?.[i]?.[0]?.categoryName }));
      const tracks = one.pick(tracker.update(one.keep(dets), now), now);
      stats.seeing = dets.map(d => (realHand(d.label, one.swap) || '?') + ' hand').join(' + ') || 'no hand';
      stats.wrongHand = one.wrong(dets, now);
      // Rasika: how many open hands the camera sees (both hands, left or right), for "hold up both hands to begin"
      stats.openHands = dets.filter(d => classify(d.landmarks).g === G.OPEN).length; stats.openAt = now;
      onHands(tracks, now, stats);
    }
    schedule();
  };
  const schedule = () => 'requestVideoFrameCallback' in HTMLVideoElement.prototype
    ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step);
  schedule();
  return stats;
}
