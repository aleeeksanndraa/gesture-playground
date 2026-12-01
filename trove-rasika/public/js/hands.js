// Hand tracking for the board: webcam → MediaPipe HandLandmarker → gestures.
// Gesture recognition: ./gestures.js (Rasika's own copy). Sensitivity: ../settings.js.
import { SETTINGS } from '../settings.js';
// Rasika's copy: always the laptop server; the engine and model are read (unchanged) from the
// repository's shared /vendor and /models folders.
const ROOT = '/';
const { FilesetResolver, HandLandmarker } = await import(ROOT + 'vendor/tasks-vision/vision_bundle.mjs');
const { HandTracker, G } = await import('./gestures.js');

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
  const stats = { delegate, fps: 0, last: 0 };
  const step = () => {
    if (video.readyState >= 2) {
      const now = performance.now();
      const r = lm.detectForVideo(video, now);
      if (stats.last) stats.fps = stats.fps * 0.9 + (1000 / (now - stats.last)) * 0.1;
      stats.last = now;
      const tracks = tracker.update(r.landmarks.slice(0, 2).map(landmarks => ({ landmarks })), now);
      onHands(tracks, now);
    }
    schedule();
  };
  const schedule = () => 'requestVideoFrameCallback' in HTMLVideoElement.prototype
    ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step);
  schedule();
  return stats;
}
