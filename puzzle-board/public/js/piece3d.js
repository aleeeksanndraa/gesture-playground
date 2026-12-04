// Trove · the glass piece on the phone page, drawn live with the house's own code (js/glass.js): the same stamp
// outline, 3D piece, glass shader and glow. It is lit and set up the way the house's edit-piece screen shows a piece
// (inside the house, zoomed in on it), and a chosen photo sits in it exactly as a photo sits in a piece on the board.
// If the phone has no WebGL, or can't draw it smoothly, it shows a still picture of the same piece instead.
import * as THREE from './three.module.min.js';
import { CONFIG } from './config.js';
import { puzzleGeometry, makeInstanced, glassVert, glassFrag, createPost } from './glass.js';

// the same sizes as the house (js/house.js: P, FACE, FIT_OUT, FIT_IN)
const P = 0.6, FACE = P / 1.05, FIT_OUT = 0.9 * 1.05, FIT_IN = 1 - Math.min(0.5, Math.max(0, CONFIG.insidePieceGap ?? 0));
// where the piece sits in the house: on the back wall at eye height, so the lamp and the fire light it as they do there
const AT = new THREE.Vector3(0.3, 1.5, -2.7);
const FOV = 62;               // the camera inside the house
// how the house frames the edit-piece screen on the big 16:9 screen (js/pieceui.js layout: the front face is 0.6 of
// the screen height, its centre at 0.59 of the height). The phone camera copies that view, so the perspective matches.
const HOUSE_FACE = 0.6, HOUSE_CY = 0.59, HOUSE_ASPECT = 16 / 9;
const SEED = 0.37;            // each piece has its own seed; it sets where its colours start

// preserve: keep the last frame readable (only used once, to make img/piece-still.webp from this code)
export function createPiece3D(canvas, { body = 0.747, tilt = 0, still = 'img/piece-still.webp', preserve = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: preserve });
  } catch { return stillPiece(canvas, still, body, tilt); }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
  // the page colour behind the piece (css/phone.css: the background gradient, at the top and bottom of the piece)
  const hex = c => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
  const post = createPost(THREE, renderer, { clear: true, bgTop: hex(0x5c2c33), bgBottom: hex(0x834d50) });
  post.comp.uniforms.uBloom.value = 0.8;                        // the house's glow inside

  // one piece, set up like a settled piece inside the house, turned slightly (the Figma's tilt)
  const H = makeInstanced(puzzleGeometry(FACE, 0.035), 1);
  H.g.instanceCount = 1;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt);
  AT.toArray(H.off, 0); AT.toArray(H.home, 0);
  H.quat.set([q.x, q.y, q.z, q.w]); H.hq.set([q.x, q.y, q.z, q.w]);
  H.seed[0] = SEED;

  // the photo: one picture, read the way the house reads a photo from its atlas
  const photoCanvas = document.createElement('canvas'); photoCanvas.width = photoCanvas.height = 4;
  const photoTex = new THREE.CanvasTexture(photoCanvas);
  photoTex.colorSpace = THREE.SRGBColorSpace; photoTex.generateMipmaps = true; photoTex.minFilter = THREE.LinearMipmapLinearFilter;
  const blank = new THREE.CanvasTexture(document.createElement('canvas'));

  // the uniforms exactly as the house has them in the edit-piece screen (inside, zoomed in on this piece)
  const uniforms = {
    uTime: { value: 0 }, uTurn: { value: 0 }, uAtlas: { value: photoTex }, uPer: { value: 1 }, uSize: { value: FACE },
    uLight: { value: new THREE.Vector3(0, 1.6, 0) }, uHearth: { value: new THREE.Vector3(0, 0.45, -2.35) }, uMirror: { value: 0 }, uInside: { value: 1 },
    uHover: { value: -1 }, uHoverGlow: { value: 0 }, uGlowId: { value: -1 }, uFadeId: { value: -1 }, uFadeGlow: { value: 0 },
    uFocusId: { value: 0 }, uFocusFade: { value: 1 }, uFocusTex: { value: blank }, uFocusHas: { value: 0 }, uFocusFlip: { value: new THREE.Vector2() },
    uFocusPure: { value: 0 },   // a chosen photo shows as the house shows an opened one: its own colours, under glass
    uBlur: { value: 0 }, uPhoto: { value: 0.97 }, uSolid: { value: 0.85 }, uFade: { value: 1 }, uLift: { value: 0 }, uScatter: { value: 0 }, uFlick: { value: 1 }, uGather: { value: 1 },
    uCalmLand: { value: 1 }, uSettle: { value: 1 }, uFitOut: { value: FIT_OUT }, uFitIn: { value: FIT_IN },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: glassVert, fragmentShader: glassFrag, uniforms,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const mesh = new THREE.Mesh(H.g, mat); mesh.frustumCulled = false; scene.add(mesh);

  // the camera stands where the house's camera stands for the edit-piece screen: head-on, a little above the piece
  // (it sits below the middle of the big screen), at the house's distance. The canvas shows the part of that view
  // around the piece, sized so the square body is `body` of the canvas wide.
  const tanH = Math.tan(THREE.MathUtils.degToRad(FOV) / 2);
  const d = FACE * FIT_IN / (2 * tanH * HOUSE_FACE), up = (HOUSE_CY - 0.5) * 2 * d * tanH;
  camera.position.set(AT.x, AT.y + up, AT.z + d); camera.lookAt(AT.x, AT.y + up, AT.z);

  let w = 0, h = 0;
  function size() {
    const r = canvas.getBoundingClientRect(), cw = Math.max(1, Math.round(r.width)), ch = Math.max(1, Math.round(r.height));
    if (cw === w && ch === h) return;
    w = cw; h = ch; renderer.setSize(w, h, false); post.resize(w, h);
    const Hv = (body / 1.05) * w / HOUSE_FACE, Wv = Hv * HOUSE_ASPECT;    // the house's screen, at the canvas's scale
    camera.aspect = Wv / Hv;
    camera.setViewOffset(Wv, Hv, Wv / 2 - w / 2, HOUSE_CY * Hv - h / 2, w, h);
  }
  addEventListener('resize', size);

  // the slow shimmer and firelight, as in the house; ~30 frames a second is plenty for it and saves battery.
  // If the first frames come out slow, it stops moving and keeps the last frame (still the real piece).
  const t0 = performance.now(); let raf = 0, last = 0, frames = 0, slowFrames = 0, frozen = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 31) return;
    const dt = now - last; last = now;
    const t = (now - t0) / 1000;
    size();
    uniforms.uTime.value = t;
    uniforms.uFlick.value = 1 + 0.035 * Math.sin(t * 2.3) + 0.025 * Math.sin(t * 3.7 + 1) + 0.015 * Math.sin(t * 5.1 + 2);   // the house's firelight
    post.render(scene, camera, t);
    if (++frames > 5 && frames < 70 && dt > 80) slowFrames++;
    if (frames === 70 && slowFrames > 20) { frozen = true; cancelAnimationFrame(raf); console.info('piece: slow phone, showing a still frame'); }
  }
  raf = requestAnimationFrame(frame);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());   // three.js rebuilds it when the phone gives the context back

  return {
    live: true,
    get frozen() { return frozen; },
    // photo: a square canvas covering 1.1 × the face (as the house's opened photo does, so the tabs show it too), or null for the empty piece
    setPhoto(photo) {
      if (photo) {
        if (photoCanvas.width !== photo.width) { photoCanvas.width = photo.width; photoCanvas.height = photo.height; photoTex.dispose(); }
        photoCanvas.getContext('2d').drawImage(photo, 0, 0);
        photoTex.needsUpdate = true;
      }
      H.cell[0] = photo ? 0 : -1; H.g.attributes.aCell.needsUpdate = true;
      // painted on the piece the way the house shows an opened photo (glass.js, uFocusPure): the picture in its own
      // colours under a pane of glass (lit bevel, reflection, streaks of light), so it sits in the piece, not on top of it
      uniforms.uFocusTex.value = photo ? photoTex : blank; uniforms.uFocusHas.value = photo ? 1 : 0;
      uniforms.uFocusPure.value = photo ? 1 : 0; post.comp.uniforms.uPure.value = photo ? 1 : 0;
      if (frozen) { size(); post.render(scene, camera, uniforms.uTime.value); }
    },
  };
}

// No WebGL: a still picture of the same piece, rendered from this code (img/piece-still.webp), with a chosen photo
// laid into its face the way the house crops it.
function stillPiece(canvas, src, body, tilt) {
  const img = new Image(); img.src = src;
  const x = canvas.getContext('2d'), S = canvas.width = canvas.height = 900;
  let photo = null;
  const draw = () => {
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S);
    if (img.complete && img.naturalWidth) x.drawImage(img, 0, 0, S, S);
    if (!photo) return;
    const f = S * body / 1.05;   // the flat front face, where the photo shows
    x.translate(S / 2, S / 2); x.rotate(-tilt); x.globalAlpha = 0.95; x.drawImage(photo, -f / 2, -f / 2, f, f); x.globalAlpha = 1;
  };
  img.onload = draw;
  return { live: false, frozen: true, setPhoto(p) { photo = p; draw(); } };
}
