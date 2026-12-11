// Trove: the house board. A house made of frosted glass cubes, each one lit from inside by a
// piece of home. The light is iridescent and shifts as you turn the house. Spread your hands to
// step in through the door: inside, every pane is a shimmering piece of light.
import * as THREE from './three.module.min.js';
import { CONFIG } from './config.js';
import { createSound } from './sound.js';   // soft background piano and a glass clink per piece (from Rasika's copy, no audio files)
import { api } from './api.js';
import { TOPICS, topicOf } from './topics.js';
import { createPieceUI } from './pieceui.js';
import { createDoor } from './door.js';   // the glowing door in the front wall, with its hand icon and words
// the glass piece itself (its stamp outline, 3D shape, glass shader and glow) lives in js/glass.js, shared with the phone page
import { STAMP, stampOutline, puzzleGeometry, makeInstanced, glassVert, glassFrag, createPost } from './glass.js';   // the piece screen for an empty place (title, draw, camera, undo, trash, QR)

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------- renderer + post (bloom) ----------
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setClearColor(0x000000, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 400);
const handCanvas = $('#hands'), hctx = handCanvas.getContext('2d');
// the glow (bloom), the colour finish and the vignette: js/glass.js, shared with the phone page
// edgeSmoothing (config.js): 'fast' smooths the glass edges in one cheap step at the end, 'best' uses the costly multisampling
const best = CONFIG.edgeSmoothing === 'best';
const post = createPost(THREE, renderer, { samples: best ? 4 : 0, fxaa: !best }), compMat = post.comp;
let handDpr = 1;   // how sharp the hand-cursor layer is (set in resize)
function resize() {
  // how sharp the 3D picture is drawn: up to 1.5 × the screen's own pixels, but never more than CONFIG.maxRenderPixels
  // in total, so huge screens (4K, big monitors) don't make the graphics card draw millions of extra pixels
  const maxPx = (CONFIG.maxRenderPixels ?? 3) * 1e6;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5, Math.sqrt(maxPx / (innerWidth * innerHeight))));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  // the layer the hand cursor is drawn on covers the whole screen: on huge Retina screens (a 5K iMac) it would be
  // ~15 million pixels, so it stays at most ~4 million (never below the screen's own size: the cursor stays crisp)
  handDpr = Math.min(devicePixelRatio, Math.max(1, Math.sqrt(4e6 / (innerWidth * innerHeight))));
  handCanvas.width = Math.round(innerWidth * handDpr); handCanvas.height = Math.round(innerHeight * handDpr); drawHands.dirty = true;
  post.resize(innerWidth, innerHeight);
}
addEventListener('resize', resize); resize();
const renderFrame = t => post.render(scene, camera, t);

// ---------- the room: dark floor that reflects the house, and coloured light spilling out ----------
scene.background = new THREE.Color(0.012, 0.007, 0.01);
const world = new THREE.Group(); scene.add(world);
function radialTexture(stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [p, col] of stops) g.addColorStop(p, col);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
const softTex = radialTexture([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);

// ---------- the house: an abstract, unfinished house of small translucent puzzle pieces ----------
// The walls, gables and roof are a loose puzzle. Low down it is almost assembled; higher up pieces
// come loose, tilt away and some drift around the house on their own, so it never quite closes.
const P = 0.6;                                // one puzzle piece
const W = 7.2, D = 5.4, HW = 3.6, R = 2.4;    // width (x), depth (z), wall height, roof rise
const HOUSE_H = HW + R;
const slots = [];
{
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const add = (pos, normal, prio) => {
    const up = Math.abs(normal.y) > 0.9 ? v3(0, 0, -1) : v3(0, 1, 0);
    const n = normal.clone().normalize(), right = up.clone().cross(n).normalize(), u = n.clone().cross(right);
    slots.push({ home: pos, n, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, u, n)), prio });
  };
  const cols = Math.round(W / P), deep = Math.round(D / P), rows = Math.round(HW / P);
  for (const side of [1, -1]) {                                   // front (door) and back, with gables
    for (let c = 0; c < cols; c++) for (let r = 0; ; r++) {
      const x = -W / 2 + P / 2 + c * P, y = P / 2 + r * P;
      if (y > HOUSE_H) break;
      if (y > HW && Math.abs(x) + P * 0.3 > (W / 2) * (1 - (y - HW) / R)) continue;
      if (side === 1 && Math.abs(x) < P && y < 2.3) continue;     // the door
      add(v3(x * side, y, side * D / 2), v3(0, 0, side), (y > HW ? 3000 : 0) + Math.abs(y - 1.7) * 13 + Math.abs(x) * 2 + (side === 1 ? 0 : 3));
    }
  }
  for (const side of [1, -1]) for (let c = 0; c < deep; c++) for (let r = 0; r < rows; r++) {   // side walls
    const z = -D / 2 + P / 2 + c * P, y = P / 2 + r * P;
    add(v3(side * W / 2, y, z), v3(side, 0, 0), Math.abs(y - 1.7) * 13 + Math.abs(z) * 2 + (side === 1 ? 1 : 2));
  }
  const L = Math.hypot(W / 2, R), along = Math.round(L / P);
  for (const side of [1, -1]) {                                   // roof slopes
    const s = v3(-side * W / 2, R, 0).normalize(), n = v3(side * R, W / 2, 0).normalize();
    for (let c = 0; c < deep; c++) for (let r = 0; r < along; r++) {
      const u = P / 2 + r * P, z = -D / 2 + P / 2 + c * P;
      add(v3(side * W / 2, HW, z).addScaledVector(s, u).addScaledVector(n, 0.03), n, 4000 + r * 40 + Math.abs(z) * 10);
    }
  }
  // the floor: the same glass puzzle pieces as the walls (they light up, clink and open the same way). Added last, with
  // the highest priority numbers, so every wall and roof place keeps its number (pieces are stored by place number)
  // and new photos still fill the walls first.
  for (let c = 0; c < cols; c++) for (let r = 0; r < deep; r++) {
    const x = -W / 2 + P / 2 + c * P, z = -D / 2 + P / 2 + r * P;
    add(v3(x, 0.03, z), v3(0, 1, 0), 20000 + Math.abs(x) * 2 + Math.abs(z) * 2);
  }
  // how loose each piece is: mostly by height, with noise, so the edge of the puzzle is ragged
  slots.forEach((s, i) => {
    const h = s.home.y / HOUSE_H, k = hash(i * 3.1 + 7);
    s.loose = clamp((h - 0.62) * 1.4 + (k - 0.5) * 0.6 + (hash(i * 1.7) < 0.05 ? 0.6 : 0), 0, 1);   // the top frays, the outline still reads as a house
    s.seed = hash(i * 1.37);
  });
  // the loosest pieces leave the house completely (a few vanish, leaving gaps)
  for (let i = slots.length - 1; i >= 0; i--) if (slots[i].loose > 0.93 && hash(i * 9.1) < 0.45) slots.splice(i, 1);
  for (const [i, s] of slots.entries()) {
    const j = new THREE.Euler((hash(i * 2.2) - 0.5) * 0.12, (hash(i * 4.4) - 0.5) * 0.12, (hash(i * 6.6) - 0.5) * 0.16);
    let pos = s.home.clone().addScaledVector(s.n, (hash(i * 8.8) - 0.5) * 0.06), q = s.q.clone().multiply(new THREE.Quaternion().setFromEuler(j));
    if (s.loose > 0.78) {                                         // floating free around the house
      const out = 0.5 + hash(i * 5.5) * 2.0;
      pos.addScaledVector(s.n, out).add(new THREE.Vector3((hash(i * 7.3) - 0.5) * 1.6, -0.4 + hash(i * 3.9) * 1.2, (hash(i * 2.9) - 0.5) * 1.6));
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(i * 1.1) - 0.5) * 2.2, (hash(i * 1.9) - 0.5) * 2.2, (hash(i * 2.3) - 0.5) * 2.2)));
    } else if (s.loose > 0.32) {                                  // coming loose: pulled out a little and tilted
      const k = (s.loose - 0.32) / 0.4;
      pos.addScaledVector(s.n, k * k * 0.6).y += k * 0.15;
      q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(i * 1.1) - 0.5) * k * 0.9, (hash(i * 1.9) - 0.5) * k * 0.9, (hash(i * 2.3) - 0.5) * k * 0.6)));
    }
    s.pos = pos; s.rot = q; s.prio += s.loose * 900;
  }
  slots.sort((a, b) => a.prio - b.prio);
}
const N = slots.length;
const sound = createSound(CONFIG);   // starts on the first click or key press; M mutes and unmutes

// The piece is built at full size: front face + bevel = P, one grid step, so neighbours touch edge to edge.
// Outside it is shown at its old size (FIT_OUT, the usual gap); inside at FIT_IN (config.js: insidePieceGap).
const FACE = P / 1.05, FIT_OUT = 0.9 * 1.05, FIT_IN = 1 - clamp(CONFIG.insidePieceGap ?? 0, 0, 0.5);
const pieceGeo = puzzleGeometry(FACE, 0.035);
const H = makeInstanced(pieceGeo, N);
H.g.instanceCount = N;
slots.forEach((s, i) => {
  s.pos.toArray(H.off, i * 3); H.quat.set([s.rot.x, s.rot.y, s.rot.z, s.rot.w], i * 4);
  // where the piece sits once you are inside: exactly on the grid, flat in the wall (no tilt, not pulled out)
  const q = s.q.clone(); if (q.dot(s.rot) < 0) q.set(-q.x, -q.y, -q.z, -q.w);   // same hemisphere, so it turns the short way
  s.home.toArray(H.home, i * 3); H.hq.set([q.x, q.y, q.z, q.w], i * 4);
  H.seed[i] = s.seed; H.loose[i] = s.loose;
});

// Photo atlas: each piece shows its photo as soft light (the glass is frosted).
const ATLAS = 4096, CELL = 128, PER = ATLAS / CELL;   // 1024 pieces, sharp enough to read from inside
const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = atlasCanvas.height = ATLAS;
const actx = atlasCanvas.getContext('2d'); actx.fillStyle = '#000'; actx.fillRect(0, 0, ATLAS, ATLAS);
const atlasTex = new THREE.CanvasTexture(atlasCanvas);
atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.generateMipmaps = true; atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
// a sharper atlas for the floating cards inside (the latest pieces only)
const CELL2 = 128, PER2 = 2048 / CELL2;
const cardCanvas = document.createElement('canvas'); cardCanvas.width = cardCanvas.height = 2048;
const cctx = cardCanvas.getContext('2d');
const cardTex = new THREE.CanvasTexture(cardCanvas);
cardTex.colorSpace = THREE.SRGBColorSpace; cardTex.minFilter = THREE.LinearMipmapLinearFilter; cardTex.anisotropy = 4;
// the piece you are adding to (zoomed in): its photo and drawing, sharp, painted right onto the 3D piece.
// The piece screen (js/pieceui.js) hands over its canvas, which covers 1.1 × the piece's body (tabs included).
const focusTex = new THREE.CanvasTexture(document.createElement('canvas'));
focusTex.colorSpace = THREE.SRGBColorSpace; focusTex.minFilter = THREE.LinearFilter; focusTex.generateMipmaps = false;
function setFocusTexture(c) {
  if (!c) { uniforms.uFocusHas.value = 0; return; }
  if (focusTex.image !== c) { focusTex.image = c; focusTex.dispose(); }
  focusTex.needsUpdate = true; uniforms.uFocusHas.value = 1;
}
// a photo piece opened inside the house: no card on top, the camera zooms onto the piece itself and the piece shows
// its photo (and drawing) exactly as it is, sharp and without the glass effects (uFocusPure)
const photoView = { open: false, pure: 0, canvas: document.createElement('canvas') };
const focusOpen = () => photoView.open || !$('#focus').hidden;   // a photo is open (on the piece, or as the card)

const uniforms = {
  uTime: { value: 0 }, uTurn: { value: 0 }, uAtlas: { value: atlasTex }, uPer: { value: PER }, uSize: { value: FACE },
  uLight: { value: new THREE.Vector3(0, 1.6, 0) }, uHearth: { value: new THREE.Vector3(0, 0.45, -2.35) }, uMirror: { value: 0 }, uInside: { value: 0 }, uHover: { value: -1 }, uHoverGlow: { value: 0 }, uGlowId: { value: -1 }, uFadeId: { value: -1 }, uFadeGlow: { value: 0 }, uFocusId: { value: -1 }, uFocusFade: { value: 0 }, uFocusTex: { value: focusTex }, uFocusHas: { value: 0 }, uFocusPure: { value: 0 }, uFocusFlip: { value: new THREE.Vector2() },
  uBlur: { value: 1.6 }, uPhoto: { value: 0.55 }, uSolid: { value: 0 }, uFade: { value: 1 }, uLift: { value: 0.6 }, uScatter: { value: 1 }, uFlick: { value: 1 }, uGather: { value: 0 },
  uCalmLand: { value: CONFIG.calmLanding === false ? 0 : 1 },   // the calm start screen (config.js: calmLanding)
  uSettle: { value: 0 }, uFitOut: { value: FIT_OUT }, uFitIn: { value: FIT_IN },   // 0 outside .. 1 inside: pieces settle into place and hold still
};
const glassMat = new THREE.ShaderMaterial({ vertexShader: glassVert, fragmentShader: glassFrag, uniforms,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
const house = new THREE.Mesh(H.g, glassMat); house.frustumCulled = false; house.renderOrder = 3; world.add(house);
const mirrorMat = glassMat.clone(); mirrorMat.uniforms = { ...uniforms, uMirror: { value: 1 }, uReflect: { value: CONFIG.floorReflection ?? 1 }, uReflectIn: { value: CONFIG.floorReflectionInside ?? CONFIG.floorReflection ?? 1 } };
const mirror = new THREE.Mesh(H.g, mirrorMat); mirror.frustumCulled = false; mirror.renderOrder = 1; world.add(mirror);

// The room: warm haze, not black. A soft glow behind the house, a glossy floor that fades into it.
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#2a1620'); g.addColorStop(0.45, '#5a2f38'); g.addColorStop(0.62, '#7a4544'); g.addColorStop(1, '#2a161c');
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
}
// Inside the house the floor is a real floor: the floor's puzzle pieces (see the slots) over a surface of the same rosy
// tone as the walls, lit by a soft pool of lamplight, with almost no reflection (CONFIG.floorReflectionInside).
const floorMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: uniforms.uTime, uTurn: uniforms.uTurn, uInside: uniforms.uInside, uFlick: { value: 1 }, uLightK: { value: CONFIG.floorLight ?? 1 },
    uHalf: { value: new THREE.Vector2(W / 2, D / 2) }, uP: { value: P } },
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uTime, uTurn, uInside, uFlick, uP, uLightK; uniform vec2 uHalf; varying vec3 vW;
  void main(){
    float r = length(vW.xz), a = atan(vW.z, vW.x + 1e-4);
    float rays = pow(clamp(0.5 + 0.5*sin(a*11.0 + sin(a*5.0)*1.5 + uTurn*0.6 + uTime*0.05), 0.0, 1.0), 5.0) * 0.7 + pow(clamp(0.5 + 0.5*sin(a*6.0 - 1.3 - uTime*0.04), 0.0, 1.0), 9.0) * 0.8;
    float fall = exp(-max(r - 2.5, 0.0) * 0.28);
    vec3 c1 = vec3(1.0, 0.6, 0.35), c2 = vec3(1.0, 0.45, 0.6), c3 = vec3(0.7, 0.6, 1.0);
    vec3 tint = mix(mix(c1, c2, 0.5 + 0.5*sin(a*2.0 + uTurn)), c3, 0.35 + 0.35*sin(a*3.0 - 0.7));
    vec3 col = tint * tint * (rays * fall * 0.38 + exp(-r * 0.3) * 0.45) * (1.0 - uInside * 0.9) * uFlick * uLightK;
    float fade = smoothstep(22.0, 7.0, r);
    vec3 base = vec3(0.16, 0.09, 0.1);
    vec4 room = vec4(base * fade + col * fade, 0.78 * fade * (1.0 - uInside * 0.7));
    // inside the house, within the walls: the surface under the floor's glass pieces, the walls' rosy tone
    float inHouse = smoothstep(0.0, 0.15, uHalf.x - abs(vW.x)) * smoothstep(0.0, 0.15, uHalf.y - abs(vW.z));
    vec3 fl = vec3(0.13, 0.055, 0.068);
    fl += vec3(0.12, 0.05, 0.05) * exp(-dot(vW.xz, vW.xz) * 0.09) * uFlick;   // the lamp's warm pool in the middle of the room
    float k = uInside * inHouse;
    gl_FragColor = vec4(mix(room.rgb, fl, k), mix(room.a, 0.97, k));
  }` });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat);
floor.rotation.x = -Math.PI / 2; floor.renderOrder = 2; world.add(floor);
const glow = (color, sx, sy, pos, order) => {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  m.scale.set(sx, sy, 1); m.position.copy(pos); m.renderOrder = order; world.add(m); return m;
};
const haloBack = glow(new THREE.Color(0.22, 0.11, 0.09), 22, 16, new THREE.Vector3(0, 3, 0), 0);   // light around the house
const lampGlow = glow(new THREE.Color(0.32, 0.14, 0.06), 6, 6, new THREE.Vector3(0, 1.6, 0), 4);   // the cozy lamp inside
const hearthGlow = glow(new THREE.Color(0.2, 0.08, 0.015), 3.5, 3, new THREE.Vector3(0, 0.45, -2.35), 4);   // the fireplace, seen from inside
const roofGlow = glow(new THREE.Color(0.14, 0.05, 0.12), 9, 6, new THREE.Vector3(0, 5, 0), 4);
// the glowing door that fills the gap in the front wall (js/door.js; its settings are the door ones in config.js)
const doorFx = createDoor({ world, CONFIG, P, face: FACE, fitOut: FIT_OUT, fitIn: FIT_IN, glowTex: softTex, z: D / 2 });

// Floating dust of light, slow and few.
const DUST = 320, dPos = new Float32Array(DUST * 3), dSeed = new Float32Array(DUST);
for (let i = 0; i < DUST; i++) { dPos[i * 3] = (Math.random() - 0.5) * 18; dPos[i * 3 + 1] = Math.random() * 10; dPos[i * 3 + 2] = (Math.random() - 0.5) * 16; dSeed[i] = Math.random(); }
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3)); dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dSeed, 1));
const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: uniforms.uTime, uScale: { value: 1 } },
  vertexShader: `attribute float aSeed; uniform float uTime, uScale; varying float vA, vS;
    void main(){ vec3 p = position; p.y = mod(p.y + uTime * (0.08 + aSeed * 0.12), 10.0); p.x += sin(uTime*0.3 + aSeed*30.0)*0.4;
      vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; vS = aSeed;
      vA = (0.55 + 0.2*sin(uTime*0.6 + aSeed*40.0)) * smoothstep(0.0, 1.5, p.y) * smoothstep(10.0, 7.0, p.y);
      gl_PointSize = min((4.0 + aSeed * 8.0) * uScale / -mv.z, 7.0); vA *= smoothstep(2.0, 5.0, -mv.z); }`,
  fragmentShader: `varying float vA, vS; void main(){ float r = length(gl_PointCoord-0.5); if (r > 0.5) discard;
    vec3 c = mix(vec3(1.0,0.75,0.5), vec3(1.0,0.6,0.8), vS); gl_FragColor = vec4(c * smoothstep(0.5,0.0,r) * vA * 0.55, 1.0); }` });
const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; dust.renderOrder = 6; world.add(dust);

// Falling-star trails behind pieces that are flying in (the same path as in the shader, sampled back in time).
const flyers = [], TRAIL = 48, MAXT = 8;
const tPos = new Float32Array(MAXT * TRAIL * 3), tA = new Float32Array(MAXT * TRAIL);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3).setUsage(THREE.DynamicDrawUsage));
trailGeo.setAttribute('aA', new THREE.BufferAttribute(tA, 1).setUsage(THREE.DynamicDrawUsage));
const trailMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 1 } },
  vertexShader: `attribute float aA; uniform float uScale; varying float vA;
    void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vA = aA;
      gl_PointSize = clamp((2.0 + aA * 10.0) * uScale / -mv.z, 1.0, 26.0); }`,
  fragmentShader: `varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (r > 0.5 || vA <= 0.0) discard;
    vec3 c = mix(vec3(1.0, 0.55, 0.75), vec3(1.0, 0.92, 0.8), vA); gl_FragColor = vec4(c * smoothstep(0.5, 0.0, r) * vA, 1.0); }` });
const trail = new THREE.Points(trailGeo, trailMat); trail.frustumCulled = false; trail.renderOrder = 7; world.add(trail);
function flyPos(v, age, out) {
  const fl = clamp(age / 2.6, 0, 1), ff = (1 - fl) ** 2.4, e = 0.24 * uniforms.uScatter.value;
  const i = v * 3, k = uniforms.uSettle.value, o = [0, 1, 2].map(j => lerp(H.off[i + j], H.home[i + j], k));
  return out.set(o[0] + o[0] * e + H.fly[i] * ff + H.disp[i] * uniforms.uScatter.value,
    o[1] + (o[1] - 2.2) * e + H.fly[i + 1] * ff + uniforms.uLift.value + H.disp[i + 1] * uniforms.uScatter.value,
    o[2] + o[2] * e + H.fly[i + 2] * ff + H.disp[i + 2] * uniforms.uScatter.value);
}
function updateTrails(t) {
  for (let k = flyers.length - 1; k >= 0; k--) if (t - flyers[k].born > 3.2) flyers.splice(k, 1);
  tA.fill(0);
  const live = flyers.filter(f => t - f.born > -0.2).slice(0, MAXT);
  live.forEach((f, j) => {
    for (let k = 0; k < TRAIL; k++) {
      const age = t - f.born - k * 0.03, n = j * TRAIL + k;
      if (age < 0 || age > 2.6) continue;
      flyPos(f.v, age, _tp).toArray(tPos, n * 3);
      tA[n] = (1 - k / TRAIL) ** 1.6 * (1 - clamp((age - 2.2) / 0.4, 0, 1)) * (k === 0 ? 1.4 : 0.8);
    }
  });
  trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.aA.needsUpdate = true;
  trail.visible = live.length > 0;
}
const _tp = new THREE.Vector3();

// Threads: when the house comes apart, thin coloured threads tie together the pieces whose photos
// share a topic (people, animals, food, places ...). Each thread follows its two pieces as they drift.
const SEG = 8, MAXC = 2000;
const TV = MAXC * SEG * 2;
const thr = { oa: new Float32Array(TV * 3), ob: new Float32Array(TV * 3), da: new Float32Array(TV * 3), db: new Float32Array(TV * 3),
  sl: new Float32Array(TV * 4), t: new Float32Array(TV), col: new Float32Array(TV * 3), base: new Float32Array(TV), pairs: [] };
const thrGeo = new THREE.BufferGeometry();
thrGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TV * 3), 3));
thrGeo.setAttribute('aOffA', new THREE.BufferAttribute(thr.oa, 3)); thrGeo.setAttribute('aOffB', new THREE.BufferAttribute(thr.ob, 3));
thrGeo.setAttribute('aDispA', new THREE.BufferAttribute(thr.da, 3).setUsage(THREE.DynamicDrawUsage));
thrGeo.setAttribute('aDispB', new THREE.BufferAttribute(thr.db, 3).setUsage(THREE.DynamicDrawUsage));
thrGeo.setAttribute('aSL', new THREE.BufferAttribute(thr.sl, 4)); thrGeo.setAttribute('aT', new THREE.BufferAttribute(thr.t, 1));
thrGeo.setAttribute('aCol', new THREE.BufferAttribute(thr.col, 3)); thrGeo.setAttribute('aBase', new THREE.BufferAttribute(thr.base, 1));
thrGeo.setDrawRange(0, 0);
const centerGLSL = `
uniform float uTime, uScatter, uLift;
vec3 pieceCenter(vec3 o, float seed, float loose, vec3 disp, out float br, out float pf){
  float k = loose * loose;
  vec3 bob = vec3(sin(uTime * 0.5 + seed * 40.0), sin(uTime * 0.7 + seed * 23.0), cos(uTime * 0.45 + seed * 31.0)) * (0.015 + k * 0.16);
  float wave = 0.5 + 0.5 * sin(uTime * 0.42 - o.y * 0.45 + seed * 1.2);
  float wave2 = 0.5 + 0.5 * sin(uTime * 0.17 + o.x * 0.25 + seed * 0.6);
  br = (pow(clamp(wave, 0.0, 1.0), 4.0) * (0.3 + loose) + pow(clamp(wave2, 0.0, 1.0), 8.0) * 0.6) * uScatter * 0.35;
  vec3 push = disp * uScatter; pf = length(push);
  vec3 outDir = normalize(o - vec3(0.0, 2.2, 0.0) + 1e-3);
  vec3 home = o + (o - vec3(0.0, 2.2, 0.0)) * 0.24 * uScatter;
  vec3 wander = vec3(sin(uTime * 0.08 + seed * 17.0), sin(uTime * 0.07 + seed * 29.0) * 0.6, cos(uTime * 0.075 + seed * 11.0)) * 0.14 * uScatter;
  vec3 p = home + wander + bob + (outDir + vec3(0.0, 0.45 + seed * 0.8, 0.0)) * br + push;
  p.y += uLift; return p;
}`;
const thrMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: uniforms.uTime, uScatter: uniforms.uScatter, uLift: uniforms.uLift, uShow: { value: 1 } },
  vertexShader: centerGLSL + `
  attribute vec3 aOffA, aOffB, aDispA, aDispB, aCol; attribute vec4 aSL; attribute float aT, aBase;
  uniform float uShow; varying vec3 vCol; varying float vA, vT, vS;
  void main(){
    float brA, pfA, brB, pfB;
    vec3 a = pieceCenter(aOffA, aSL.x, aSL.y, aDispA, brA, pfA), b = pieceCenter(aOffB, aSL.z, aSL.w, aDispB, brB, pfB);
    vec3 p = mix(a, b, aT);
    float len = length(b - a), arc = sin(3.14159 * aT);
    p.y -= arc * len * 0.12;                                                     // a thread sags a little
    p += vec3(sin(uTime * 0.6 + aSL.x * 20.0), 0.0, cos(uTime * 0.5 + aSL.z * 20.0)) * arc * 0.08;
    float apart = clamp((brA + brB) * 1.2 + (pfA + pfB) * 1.4, 0.0, 1.0);        // brighter as the pieces come apart
    vA = (aBase + (1.0 - aBase) * apart) * uScatter * uShow * (0.55 + 0.45 * arc);
    vCol = aCol; vT = aT; vS = aSL.x + aSL.z;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`,
  fragmentShader: `uniform float uTime; varying vec3 vCol; varying float vA, vT, vS;
  void main(){
    float ends = smoothstep(0.0, 0.25, vT) * smoothstep(1.0, 0.75, vT);                     // fades out towards the pieces
    float glow = 0.55 + 0.45 * sin(vT * 14.0 - uTime * 1.6 + vS * 30.0);                     // a soft light travelling along it
    gl_FragColor = vec4(vCol * vA * ends * glow * 0.45, 1.0); }` });
const threads = new THREE.LineSegments(thrGeo, thrMat); threads.frustumCulled = false; threads.renderOrder = 6; world.add(threads);
let threadsDirty = 0.001;
const best0 = b => b * 0.013;
function buildThreads() {
  const by = new Map();
  for (const p of pieces.values()) {
    if (!p.topic || !topicOf(p.topic)) continue;
    const v = voxelOf(p.slot); if (H.cell[v] < 0) continue;
    if (!by.has(p.topic)) by.set(p.topic, []);
    by.get(p.topic).push(v);
  }
  const seen = new Set(), pairs = [];
  for (const [topic, vs] of by) {
    for (const a of vs) {
      const near = vs.filter(b => b !== a).map(b => [b, (H.off[a * 3] - H.off[b * 3]) ** 2 + (H.off[a * 3 + 1] - H.off[b * 3 + 1]) ** 2 + (H.off[a * 3 + 2] - H.off[b * 3 + 2]) ** 2])
        .filter(x => x[1] < 18).sort((x, y) => x[1] - y[1]).slice(0, 2);
      for (const [b] of near) { const k = a < b ? a + ':' + b : b + ':' + a; if (!seen.has(k)) { seen.add(k); pairs.push([a, b, topic]); } }
    }
  }
  // every piece is also tied to its nearest neighbour by a faint thread you only see when they fly apart
  for (let a = 0; a < N && pairs.length < MAXC; a++) {
    let best = -1, bd = 1e9;
    for (let b = 0; b < N; b++) {
      if (b === a) continue;
      const d = (H.off[a * 3] - H.off[b * 3]) ** 2 + (H.off[a * 3 + 1] - H.off[b * 3 + 1]) ** 2 + (H.off[a * 3 + 2] - H.off[b * 3 + 2]) ** 2;
      if (d < bd && d > 0.2) { bd = d; best = b; }
    }
    const k = a < best ? a + ':' + best : best + ':' + a;
    if (best >= 0 && bd < 4 && !seen.has(k)) { seen.add(k); pairs.push([a, best, null]); }
  }
  pairs.length = Math.min(pairs.length, MAXC);
  const c = new THREE.Color();
  pairs.forEach(([a, b, topic], j) => {
    if (topic) c.set(topicOf(topic).color).convertSRGBToLinear(); else c.setHSL((0.9 + hash(a * 0.37 + best0(b)) * 0.55) % 1, 0.85, 0.62);   // every thread its own soft hue
    const base = topic ? 0.12 : 0.0;
    for (let s = 0; s < SEG; s++) for (let e = 0; e < 2; e++) {
      const n = (j * SEG + s) * 2 + e;
      thr.oa.set(H.off.subarray(a * 3, a * 3 + 3), n * 3); thr.ob.set(H.off.subarray(b * 3, b * 3 + 3), n * 3);
      thr.sl.set([H.seed[a], H.loose[a], H.seed[b], H.loose[b]], n * 4);
      thr.t[n] = (s + e) / SEG; c.toArray(thr.col, n * 3); thr.base[n] = base;
    }
  });
  thr.pairs = pairs;
  for (const name of ['aOffA', 'aOffB', 'aSL', 'aT', 'aCol', 'aBase']) thrGeo.attributes[name].needsUpdate = true;
  thrGeo.setDrawRange(0, pairs.length * SEG * 2);
  updateThreadDisp();
}
function updateThreadDisp() {
  const D = H.disp;
  thr.pairs.forEach(([a, b], j) => {
    for (let k = 0; k < SEG * 2; k++) {
      const n = j * SEG * 2 + k;
      thr.da[n * 3] = D[a * 3]; thr.da[n * 3 + 1] = D[a * 3 + 1]; thr.da[n * 3 + 2] = D[a * 3 + 2];
      thr.db[n * 3] = D[b * 3]; thr.db[n * 3 + 1] = D[b * 3 + 1]; thr.db[n * 3 + 2] = D[b * 3 + 2];
    }
  });
  thrGeo.attributes.aDispA.needsUpdate = thrGeo.attributes.aDispB.needsUpdate = true;
}

// Inside: the newest pieces float around you as bigger glowing puzzle pieces with clear photos.
const MAXF = 40, CARD = 0.72;
const F = makeInstanced(puzzleGeometry(CARD, 0.03), MAXF);
F.g.instanceCount = 0;
for (let i = 0; i < MAXF; i++) F.seed[i] = hash(i * 7.7);
const cardMat = glassMat.clone();
cardMat.uniforms = { ...uniforms, uAtlas: { value: cardTex }, uPer: { value: PER2 }, uSize: { value: CARD }, uBlur: { value: 0.3 },
  uPhoto: { value: 0.9 }, uSolid: { value: 1 }, uScatter: { value: 0 }, uHover: { value: -1 }, uFade: { value: 0 } };
const cards = new THREE.Mesh(F.g, cardMat); cards.frustumCulled = false; cards.renderOrder = 5; world.add(cards);

// ---------- pieces ----------
const pieces = new Map();   // slot -> { id, slot, t, demo, img }
const voxelOf = slot => slot % N;
function drawCell(ctx, c, per, size, img) {
  const x = (c % per) * size, y = Math.floor(c / per) * size;
  const iw = img.width || img.videoWidth, ih = img.height || img.videoHeight, k = Math.max(size / iw, size / ih);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, size, size); ctx.clip();
  ctx.drawImage(img, x + (size - iw * k) / 2, y + (size - ih * k) / 2, iw * k, ih * k);
  ctx.restore();
}
function drawToAtlas(slot, img) {
  const c = slot % (PER * PER);
  drawCell(actx, c, PER, CELL, img); atlasTex.needsUpdate = true;
  return c;
}
let cardNext = 0;
const cardOwner = new Array(MAXF).fill(null);
function addPiece(info, img, born) {
  if (pieces.has(info.slot)) return;
  const cell = drawToAtlas(info.slot, img);
  pieces.set(info.slot, { ...info, img, cell });
  const v = voxelOf(info.slot);
  H.cell[v] = cell; H.birth[v] = born;
  if (born > 0) {   // from somewhere above and to the side, a different way every time
    const a = Math.random() * Math.PI * 2, up = 0.5 + Math.random() * 0.7, d = 13 + Math.random() * 6;
    H.fly.set([Math.cos(a) * d, up * d, Math.sin(a) * d], v * 3); flyers.push({ v, born });
  } else H.fly.fill(0, v * 3, v * 3 + 3);
  H.g.attributes.aCell.needsUpdate = true; H.g.attributes.aBirth.needsUpdate = true; H.g.attributes.aFly.needsUpdate = true;
  // the newest pieces float inside; the oldest card makes room
  const k = cardNext++ % MAXF;
  if (cardOwner[k] != null) delete pieces.get(cardOwner[k]).card;
  cardOwner[k] = info.slot;
  drawCell(cctx, k, PER2, CELL2, img); cardTex.needsUpdate = true;
  F.cell[k] = k; F.birth[k] = born; F.g.instanceCount = Math.max(F.g.instanceCount, k + 1);
  F.g.attributes.aCell.needsUpdate = true; F.g.attributes.aBirth.needsUpdate = true;
  pieces.get(info.slot).card = k;
  $('#count').textContent = pieces.size;
  if (info.topic) threadsDirty = Math.max(threadsDirty, born > 0 ? born + 2.7 : 0.001);
}
function loadImage(url) { return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
async function loadAll() {
  let list = [];
  try { list = await api.list(); } catch { return; }
  const last = new Map(); for (const p of list) last.set(p.slot, p);   // a drawn-over piece replaces the photo
  const todo = [...last.values()].filter(p => !pieces.has(p.slot));
  let next = 0;
  const worker = async () => { while (next < todo.length) { const p = todo[next++]; try { addPiece(p, await loadImage(p.url), -100); } catch {} } };
  await Promise.all(Array.from({ length: 6 }, worker));
}
async function onNewPiece(info) {
  try {
    const img = await loadImage(info.url);
    if (info.redraw && pieces.has(info.slot)) { if (pieces.get(info.slot).img !== img) updatePiece(info.slot, img); return; }
    // a piece made on the piece screen is already in its place (onSent): no shooting star, just keep the server's details
    if (pieces.has(info.slot) && pieces.get(info.slot).local) { const p = pieces.get(info.slot); Object.assign(p, info, { img: p.img, cell: p.cell, local: false }); return; }
    addPiece(info, img, clock() + 0.3);   // from a phone: it flies in like a shooting star
    if (spot.v != null && voxelOf(info.slot) === spot.v) zoom.receivePhoto(info.slot, img);   // the phone's photo lands on the open edit-piece menu
    setCaption('A new memory is flying in', 4000);
  } catch {}
}

// ---------- view: outside orbit ⇄ inside through the door ----------
// pull / pullT: how far the two-fist move has got (0..1). Outside it brings the camera up to the
// house, inside it backs the camera off towards the door, before you actually step in or out.
// outside, the camera faces the door; a hand (or the mouse) away from the middle of the screen leans it up to
// PAN_YAW radians left / right and PAN_PITCH up / down around the front view (PAN_PITCH0)
const PAN_YAW = 0.2, PAN_PITCH = 0.09, PAN_PITCH0 = 0.12;
const setPan = pts => {
  if (!pts.length) { view.pan.x = view.pan.y = 0; return; }
  const x = pts.reduce((a, p) => a + p.x, 0) / pts.length, y = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  view.pan.x = clamp((x - 0.5) * 2, -1, 1); view.pan.y = clamp((0.5 - y) * 2, -1, 1);
};
const view = { pan: { x: 0, y: 0 }, fz: 0, fzT: 0, out: 0, outT: 0, fzAt: new THREE.Vector3(), fzN: new THREE.Vector3(0, 0, 1), fzUp: new THREE.Vector3(0, 1, 0), fzRect: null, ipitch: 0, yaw: 0, pitch: 0.12, inside: 0, insideT: 0, zoom: 1, vyaw: 0, turnHue: 0, pull: 0, pullT: 0 };
const clock0 = performance.now(), clock = () => (performance.now() - clock0) / 1000;
const center = new THREE.Vector3(0, HOUSE_H * 0.5, 0);
const _fzUp = new THREE.Vector3(), _fzRight = new THREE.Vector3(), _fzDest = new THREE.Vector3(), _fzLook = new THREE.Vector3();
function frameCamera(dt) {
  view.inside += (view.insideT - view.inside) * (1 - Math.exp(-dt * 1.8));
  view.pull += (view.pullT - view.pull) * (1 - Math.exp(-dt * 7));
  if (view.inside > 0.98 && view.zoom !== 1) view.zoom = 1;   // a zoom carried in from outside is done once you're in
  const e = view.inside, ease = e * e * (3 - 2 * e), pl = view.pull * view.pull * (3 - 2 * view.pull);
  const half = Math.tan(THREE.MathUtils.degToRad(40 / 2));
  const dist = Math.max((HOUSE_H * 0.5 + 1.5) / half, (Math.hypot(W, D) * 0.5 + 2.5) / (half * camera.aspect)) * 1.5 * view.zoom * (1 - 0.5 * pl * (1 - ease));   // fists pulling apart: closer to the house
  const dir = new THREE.Vector3(Math.sin(view.yaw) * Math.cos(view.pitch), Math.sin(view.pitch), Math.cos(view.yaw) * Math.cos(view.pitch));
  const eye = new THREE.Vector3(0, 1.5, 0);
  const outPos = center.clone().addScaledVector(dir, dist);
  const inPos = eye.clone().addScaledVector(dir, 0.15 + 1.2 * pl * ease);   // fists coming together: back off towards the door
  camera.position.lerpVectors(outPos, inPos, ease);
  camera.position.y = Math.max(0.25, camera.position.y);
  const ip = view.ipitch, lookDir = new THREE.Vector3(-Math.sin(view.yaw) * Math.cos(ip), Math.sin(ip), -Math.cos(view.yaw) * Math.cos(ip));
  const look = center.clone().lerp(eye.clone().addScaledVector(lookDir, 5), ease);
  // a chosen piece: the camera glides up to it before its photo (or QR code) opens, and back after
  view.fz += (view.fzT - view.fz) * (1 - Math.exp(-dt * 3));
  // out: two fists coming together while you're at a piece pull the camera back from it bit by bit
  view.out += (view.outT - view.out) * (1 - Math.exp(-dt * 7));
  const fo = view.fz * (1 - view.out), fe = fo * fo * (3 - 2 * fo) * ease;
  const card = !$('#focus').hidden ? $('#focus') : null;   // the photo fades as you pull away
  if (card) { const o = view.out > 0.005 ? String(clamp(1 - view.out * 1.6, 0, 1)) : ''; if (card.style.opacity !== o) card.style.opacity = o; }
  { // the opened photo on the piece: plain while you look at it, back to glass as you pull away or close it
    const goal = photoView.open && view.fz > 0.9 ? clamp(1 - view.out * 1.6, 0, 1) : 0;
    photoView.pure += (goal - photoView.pure) * (1 - Math.exp(-dt * 6));
    uniforms.uFocusPure.value = photoView.pure; compMat.uniforms.uPure.value = photoView.pure;
    if (!photoView.open && photoView.pure < 0.01 && focusTex.image === photoView.canvas) { photoView.pure = 0; setFocusTexture(null); focusTex.image = null; }
  }
  if (fe > 1e-3) {
    // the camera faces the piece head-on (along its normal) and sits at the distance and offset that put
    // the piece's body on view.fzRect (centre cx, cy and size S in px); without one, mid-screen
    const R = view.fzRect || { cx: innerWidth / 2, cy: innerHeight / 2, S: innerHeight * 0.55 };
    const tanH = Math.tan(THREE.MathUtils.degToRad(lerp(40, 62, ease) + 14 * pl * ease) / 2);
    const d = FACE * lerp(FIT_OUT, FIT_IN, uniforms.uSettle.value) * innerHeight / (2 * tanH * R.S), wpp = 2 * d * tanH / innerHeight;   // distance; world units per pixel there
    const n = view.fzN, up = _fzUp.copy(view.fzUp);   // the top of the screen once the camera faces the piece (aimZoom)
    const right = _fzRight.copy(n).negate().cross(up);   // the camera looks along -n
    const dest = _fzDest.copy(view.fzAt).addScaledVector(n, d).addScaledVector(right, -(R.cx - innerWidth / 2) * wpp).addScaledVector(up, (R.cy - innerHeight / 2) * wpp);
    camera.position.lerp(dest, fe); look.lerp(_fzLook.copy(dest).sub(n), fe);
  }
  uniforms.uFocusFade.value = fe; uniforms.uFocusId.value = view.fzV ?? -1;   // the other pieces fade away as you zoom in
  // the camera's roll follows the piece's top as it zooms in (needed for a floor piece, which it looks straight down on)
  camera.up.set(0, 1, 0); if (fe > 1e-3) camera.up.lerp(view.fzUp, fe).normalize();
  camera.lookAt(look);
  camera.fov = lerp(40, 62, ease) + 14 * pl * ease; camera.updateProjectionMatrix();
  uniforms.uInside.value = ease;
  const v = $('#view'), ins = e > 0.5;
  if (v.classList.contains('inside') !== ins) v.classList.toggle('inside', ins);
  return ease;
}

// ---------- frame ----------
const ray = new THREE.Raycaster();
// ---------- push: the mouse or an open hand stirs the pieces; they drift back ----------
// every piece has its own little body: brushed past, it gets a kick along your motion,
// flies on with momentum, tumbles, and a soft spring pulls it home
H.g.attributes.aDisp.setUsage(THREE.DynamicDrawUsage);
const vel = new Float32Array(N * 3), scr = new Float32Array(N * 2), near = new Float32Array(N), _v = new THREE.Vector3(), _n = new THREE.Vector3();
let lastPush = null, simActive = false;
function projectPieces() {
  const lift = uniforms.uLift.value, cd = camera.position.distanceTo(_n.set(0, HOUSE_H * 0.5, 0));
  const g = uniforms.uGather.value, t = uniforms.uTime.value;
  for (let i = 0; i < N; i++) {
    _v.set(H.off[i * 3], H.off[i * 3 + 1] + lift, H.off[i * 3 + 2]);
    near[i] = g < 1 ? 1 : clamp(1 - (_v.distanceTo(camera.position) - (cd - 3.5)) / 7 * 0.8, 0.2, 1);   // the side facing you catches most of the wind
    _v.set(H.off[i * 3] * 1.24 + H.disp[i * 3], (H.off[i * 3 + 1] - 2.2) * 1.24 + 2.2 + H.disp[i * 3 + 1] + lift, H.off[i * 3 + 2] * 1.24 + H.disp[i * 3 + 2]);
    if (g < 1) {   // the start: where the loose piece floats (same as the shader)
      const sd = H.seed[i]; let gi = clamp(g * 1.7 - sd * 0.7, 0, 1); gi = gi * gi * (3 - 2 * gi);
      if (gi < 1) {
        _n.set(Math.sin(sd * 91.7 + 1.3), Math.sin(sd * 47.3 + 4.1) * 0.6, Math.cos(sd * 63.1 + 2.7)).normalize();
        const r = 6 + ((sd * 13.7) % 1) * 10;
        const fx = _n.x * r + Math.sin(t * 0.11 + sd * 21) * 0.9 + H.disp[i * 3];
        const fy = 2.4 + _n.y * r + Math.sin(t * 0.09 + sd * 33) * 0.9 + H.disp[i * 3 + 1] + lift;
        const fz = _n.z * r + Math.cos(t * 0.1 + sd * 15) * 0.9 + H.disp[i * 3 + 2];
        _v.set(fx + (_v.x - fx) * gi, fy + (_v.y - fy) * gi, fz + (_v.z - fz) * gi);
      }
    }
    _v.project(camera);
    scr[i * 2] = (_v.x * 0.5 + 0.5) * innerWidth; scr[i * 2 + 1] = (0.5 - _v.y * 0.5) * innerHeight;
  }
}
// (x0,y0)->(x1,y1): the path in screen pixels since the last event
function pushAt(x0, y0, x1, y1) {
  if (view.inside > 0.5) return;
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 0.5) return;
  const R = Math.max(80, innerHeight * 0.12);                     // a wide gust around your hand
  const dist = camera.position.length(), px2w = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / innerHeight;
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const fwd = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2).negate();
  const speed = Math.min(len, 160) * px2w * 4.5;   // a fast sweep throws them far
  const ux = dx / len, uy = dy / len;
  for (let i = 0; i < N; i++) {
    const px = scr[i * 2] - x0, py = scr[i * 2 + 1] - y0;
    const t = Math.max(0, Math.min(1, (px * ux + py * uy) / len));
    const ex = px - ux * t * len, ey = py - uy * t * len, d = Math.hypot(ex, ey);
    if (d > R) continue;
    const f = (1 - d / R) ** 2 * near[i], sd = H.seed[i], side = (ex * -uy + ey * ux) < 0 ? -1 : 1;
    // mostly along your motion, a little sideways away from the path, a little up and in depth
    const a = speed * f * (0.55 + sd * 0.9), sideK = speed * f * 0.35 * (0.5 + sd);
    const sx = ux * a - uy * side * sideK, sy = uy * a + ux * side * sideK;   // screen y points down
    _v.copy(right).multiplyScalar(sx).addScaledVector(up, -sy)
      .addScaledVector(up, a * 0.2).addScaledVector(fwd, (sd - 0.5) * a * 0.6);
    // every piece goes its own way, like leaves: a random scatter and a lift off the wall it sits on
    _n.set(H.off[i * 3], H.off[i * 3 + 1] - 2.2, H.off[i * 3 + 2]).normalize();
    _v.addScaledVector(_n, a * 0.5).add(_n.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(a * 1.4));
    vel[i * 3] += _v.x; vel[i * 3 + 1] += _v.y; vel[i * 3 + 2] += _v.z;
  }
  simActive = true;
}
function stepPieces(dt) {
  if (!simActive) return;
  const k = 0.75, damp = Math.exp(-dt * 1.15), D = H.disp, MAX = 4.5;   // loose spring: they sail far, then float back in ~5 s
  let energy = 0;
  for (let i = 0; i < N * 3; i += 3) {
    for (let j = i; j < i + 3; j++) { vel[j] = (vel[j] - D[j] * k * dt) * damp; D[j] += vel[j] * dt; }
    // never so far that a piece leaves the screen or passes the camera: it stays in view and comes back
    const m = Math.hypot(D[i], D[i + 1], D[i + 2]);
    if (m > MAX) { const f = MAX / m; D[i] *= f; D[i + 1] *= f; D[i + 2] *= f; vel[i] *= 0.6; vel[i + 1] *= 0.6; vel[i + 2] *= 0.6; }
    energy += Math.abs(vel[i]) + Math.abs(vel[i + 1]) + Math.abs(vel[i + 2]) + m;
  }
  if (energy < 1e-3 * N) { D.fill(0); vel.fill(0); simActive = false; }
  H.g.attributes.aDisp.needsUpdate = true;
}
let hover = null, lastFrame = performance.now(), lastYaw = view.yaw;
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
  const t = clock(); uniforms.uTime.value = t;
  if (!dragging) { view.yaw += view.vyaw * dt; view.vyaw *= Math.exp(-dt * 2.5); }
  if (view.inside < 0.5 && view.yawGoal == null) {   // outside: the camera always faces the door, and leans only a little towards your hand
    const home = Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2, k = 1 - Math.exp(-dt * 2.2);
    view.yaw += (home - PAN_YAW * view.pan.x - view.yaw) * k;   // the view moves the same way as the hand
    view.pitch += (PAN_PITCH0 - PAN_PITCH * view.pan.y - view.pitch) * k;
    view.vyaw = 0;
  }
  if (view.yawGoal != null) {   // stepping in: swing round to the door first, then go through it
    view.yaw += (view.yawGoal - view.yaw) * (1 - Math.exp(-dt * 3.2)); view.vyaw = 0;
    view.pitch += (0.06 - view.pitch) * (1 - Math.exp(-dt * 3));
    if (view.insideT < 0.5 || view.inside > 0.97) view.yawGoal = null;
  }
  // the start: the pieces gather into the house, or drift apart again when nobody has been here for a while
  intro.g = clamp(intro.g + (intro.on ? -dt / 2.4 : dt / 3.4), 0, 1);
  uniforms.uGather.value = intro.g;
  thrMat.uniforms.uShow.value = clamp((intro.g - 0.85) / 0.15, 0, 1);
  if (!intro.on && view.insideT < 0.5 && spot.v == null && !focusOpen() && now - intro.seen > IDLE) scatterHouse();
  // turning the house moves the light: the hue follows how far it has turned
  view.turnHue += (view.yaw - lastYaw) * 0.35 + (view.pitch - (frame.lp ?? view.pitch)) * 0.25; lastYaw = view.yaw; frame.lp = view.pitch;
  uniforms.uTurn.value = view.turnHue;
  steerS.x += (edgeSteer.x - steerS.x) * (1 - Math.exp(-dt * 6)); steerS.y += (edgeSteer.y - steerS.y) * (1 - Math.exp(-dt * 6));   // eases in and out, no jerk
  if (view.insideT > 0.5 && (Math.abs(steerS.x) > 1e-3 || Math.abs(steerS.y) > 1e-3)) turn(steerS.x * LOOK_X * dt, steerS.y * LOOK_Y * dt);
  if (!tracks.length) { edgeSteer.x = edgeSteer.y = 0; if (pointerSource !== 'mouse') view.pan.x = view.pan.y = 0; }
  doorLabel();
  const ease = frameCamera(dt);
  sound.setInside(view.inside > 0.5);   // the sound is a little warmer and quieter inside
  dustMat.uniforms.uScale.value = innerHeight * renderer.getPixelRatio() / 900 * 18;
  // floating cards drift slowly around you inside
  uniforms.uLift.value = (0.55 + Math.sin(t * 0.6) * 0.12) * (1 - ease);   // the house hovers above the floor
  lampGlow.position.y = 1.6 + uniforms.uLift.value; roofGlow.position.y = 5 + uniforms.uLift.value;
  // firelight flicker, shared by the pieces, the lamp and the floor
  const flick = 1 + 0.035 * Math.sin(t * 2.3) + 0.025 * Math.sin(t * 3.7 + 1) + 0.015 * Math.sin(t * 5.1 + 2);
  uniforms.uFlick.value = flick; floorMat.uniforms.uFlick.value = flick;
  floor.renderOrder = view.inside > 0.5 ? 0 : 2;   // inside, the surface goes down first, under the floor's glass pieces (and the faint reflection); outside it softens the reflection
  lampGlow.scale.setScalar(6);
  // inside, the walls hold still and their photos come into focus
  cards.visible = false;
  uniforms.uScatter.value = 1 - ease;
  uniforms.uSettle.value = ease;   // inside: every piece settles into its place and holds still
  doorFx.setHover(doorHovered());
  doorFx.update(t, { scatter: uniforms.uScatter.value, settle: ease, lift: uniforms.uLift.value, inside: ease, gather: intro.g, turn: view.turnHue, focus: uniforms.uFocusFade.value }, camera);
  uniforms.uBlur.value = lerp(0.9, 0.0, ease); uniforms.uPhoto.value = lerp(0.72, 0.97, ease); uniforms.uSolid.value = ease * 0.85;
  lampGlow.material.opacity = roofGlow.material.opacity = 1 - ease;
  hearthGlow.material.opacity = ease * flick * (0.9 + 0.1 * Math.sin(t * 4.3));
  dustMat.uniforms.uScale.value *= (1 - ease * 0.6) * (1 - photoView.pure);   // no floating dust in front of an opened photo
  compMat.uniforms.uBloom.value = lerp(1.1, 0.8, ease);
  const wasActive = simActive;
  stepPieces(dt);
  if (threadsDirty && t > threadsDirty) { threadsDirty = 0; buildThreads(); }
  else if (wasActive && thr.pairs.length) updateThreadDisp();
  threads.visible = ease < 0.98;
  trailMat.uniforms.uScale.value = innerHeight * renderer.getPixelRatio() / 900 * 16;
  uniforms.uCalmLand.value = CONFIG.calmLanding === false ? 0 : 1;
  trailMat.visible = !(intro.on && CONFIG.calmLanding !== false);   // no falling-star sparkle trails on the start screen
  updateTrails(t);
  zoom.tick(now);
  if (view.insideT < 0.5) view.ipitch *= Math.exp(-dt * 3);   // outside, the gaze levels again   // magnetic pull back into the house
  if (!intro.on) updateHover(); else { setHover(null); landingTouch(); }   // clinks on the start screen too
  placePick();
  renderFrame(t);
  drawHands(now);
  if (!$('#debug').hidden) $('#debug').textContent = `${pieces.size} pieces · ${N} puzzle spots · ${renderer.info.render.calls} draws`;
  requestAnimationFrame(frame);
}

// ---------- picking ----------
// where slot i sits right now: its loose outside spot, sliding to its exact place in the wall as you step in
function slotPose(i, pos, quat) {
  const s = slots[i], k = uniforms.uSettle.value;
  if (pos) pos.copy(s.pos).lerp(s.home, k);
  if (quat) quat.copy(s.rot).slerp(s.q, k);
}
let pointerNdc = null, pointerSource = 'mouse', dwell = { key: null, t: 0 };
const pickBoxes = new THREE.InstancedMesh(new THREE.BoxGeometry(P * 0.95, P * 0.95, 0.08), new THREE.MeshBasicMaterial(), N);
let pickLift = null, pickSettle = null;
function placePickBoxes() {
  const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), lift = uniforms.uLift.value;
  const e = 0.24 * uniforms.uScatter.value, c = new THREE.Vector3(0, 2.2, 0);   // follow the house as it opens up outside
  const sp = new THREE.Vector3(), sq = new THREE.Quaternion();
  slots.forEach((s, i) => { slotPose(i, sp, sq); pickBoxes.setMatrixAt(i, m.compose(sp.clone().sub(c).multiplyScalar(1 + e).add(c).setY((sp.y - 2.2) * (1 + e) + 2.2 + lift), sq, one)); });
  pickBoxes.instanceMatrix.needsUpdate = true; pickBoxes.computeBoundingSphere(); pickLift = lift; pickSettle = uniforms.uSettle.value;
}
const pickCards = new THREE.InstancedMesh(new THREE.BoxGeometry(CARD, CARD, 0.05), new THREE.MeshBasicMaterial(), MAXF);
const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pieceGeo.userData.outline.map(p => new THREE.Vector3(p.x * 1.12, p.y * 1.12, 0.04))),
  new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, dashSize: 0.035, gapSize: 0.025 }));
outline.computeLineDistances();
outline.visible = false; outline.renderOrder = 9; world.add(outline);
let pointerMoved = true;
// every piece has its own soft glass clink (sound.js), played when the hand or the mouse reaches it
function clinkFor(h) {
  const v = h.voxel != null ? h.voxel : h.slot != null ? voxelOf(h.slot) : null;
  const home = v != null && slots[v] && slots[v].home;
  if (home) sound.touch(v, home.y / HOUSE_H, Math.atan2(home.z, home.x));
}
// on the start screen the pieces float loose and nothing glows, but passing over a piece still plays its clink
const landing = { piece: -1, at: null };
function landingTouch() {
  let p = null;
  if (pointerSource === 'hand' && pointerNdc) p = { x: (pointerNdc.x * 0.5 + 0.5) * innerWidth, y: (0.5 - pointerNdc.y * 0.5) * innerHeight };
  else if (pointerSource === 'mouse' && lastPush) p = lastPush;
  if (!p) { landing.piece = -1; landing.at = null; return; }
  if (landing.at && Math.hypot(p.x - landing.at.x, p.y - landing.at.y) < 2) return;   // resting: nothing new
  landing.at = { x: p.x, y: p.y };
  projectPieces();
  const Rr = Math.max(14, innerHeight * 0.022);                                 // about the size of a floating piece on screen
  let best = -1, bd = Rr;
  for (let i = 0; i < N; i++) { const d = Math.hypot(scr[i * 2] - p.x, scr[i * 2 + 1] - p.y); if (d < bd) { bd = d; best = i; } }
  if (best >= 0 && best !== landing.piece) clinkFor({ voxel: best });
  landing.piece = best;
}
// hands: every open hand plays the clink of the piece it reaches, on the start screen and outside the house, like the
// mouse does (inside, the hand is the pointer, so the hover above plays it). Once per piece as the hand passes, not
// again while it rests there; sound.js keeps the limits (how many at once, the smallest gap between clinks).
const handPiece = new Map();
function handTouch(list) {   // list: [{ id, x, y }] in screen pixels, one per open hand
  if (!list.length) { handPiece.clear(); return; }
  projectPieces();
  const Rr = Math.max(14, innerHeight * 0.022), seen = new Set();   // about the size of a piece on screen
  for (const h of list) {
    seen.add(h.id);
    let best = -1, bd = Rr;
    for (let i = 0; i < N; i++) { const d = Math.hypot(scr[i * 2] - h.x, scr[i * 2 + 1] - h.y); if (d < bd) { bd = d; best = i; } }
    if (best >= 0 && best !== handPiece.get(h.id)) clinkFor({ voxel: best });
    handPiece.set(h.id, best);
  }
  for (const id of [...handPiece.keys()]) if (!seen.has(id)) handPiece.delete(id);
}
function updateHover() {
  if (!pointerNdc) { setHover(null); return; }
  // a resting pointer keeps its piece, so the highlight doesn't jump while the house moves
  if (!pointerMoved && view.inside < 0.5) { if (hover) setHover(hover); return; }
  pointerMoved = false;
  ray.setFromCamera(pointerNdc, camera);
  if (cards.visible) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), lift = uniforms.uLift.value;
    for (let i = 0; i < F.g.instanceCount; i++) {
      const p = new THREE.Vector3(F.off[i * 3], F.off[i * 3 + 1] + lift, F.off[i * 3 + 2]);
      q.fromArray(F.quat, i * 4);
      pickCards.setMatrixAt(i, m.compose(p, q, new THREE.Vector3(1, 1, 1)));
    }
    pickCards.count = F.g.instanceCount; pickCards.instanceMatrix.needsUpdate = true; pickCards.computeBoundingSphere();
    const hc = ray.intersectObject(pickCards)[0];
    if (hc) { const slot = [...pieces.values()].find(p => p.card === hc.instanceId)?.slot; if (slot != null) { setHover({ slot, card: hc.instanceId }); return; } }
  }
  if (pickLift === null || Math.abs(pickLift - uniforms.uLift.value) > 0.03 || Math.abs(pickSettle - uniforms.uSettle.value) > 0.01) placePickBoxes();
  const hits = ray.intersectObject(pickBoxes);
  // from inside, skip the cube you are standing next to; take the first one in front
  const h = hits[0];
  if (!h) { setHover(null); return; }
  const v = h.instanceId, slot = [...pieces.keys()].find(s => voxelOf(s) === v);
  if (slot == null && view.inside > 0.5) { setHover(null); return; }   // inside, empty places can't be chosen
  setHover({ voxel: v, slot: slot ?? null });
}
function setHover(h) {
  const key = h ? (h.card != null ? 'c' + h.card : 'v' + h.voxel) : null;
  if (key !== (hover && hover.key)) { hover = h ? { ...h, key } : null; dwell = { key, t: performance.now() }; if (hover && spot.v == null) clinkFor(hover); }   // the piece's glass clink
  uniforms.uHover.value = spot.v != null ? spot.v : hover && hover.voxel != null ? hover.voxel : -1;
  cardMat.uniforms.uHover.value = hover && hover.card != null ? hover.card : -1;
  if (!hover && spot.v == null) { outline.visible = false; $('#qrbox').classList.remove('call'); setCaption(''); return; }
  if (spot.v != null || photoView.open) { setCaption(''); return; }   // nothing written over an opened piece
  if (hover.voxel != null && view.inside > 0.5) { outline.visible = true; slotPose(hover.voxel, outline.position, outline.quaternion); outline.position.y += uniforms.uLift.value; } else outline.visible = false;
  const p = hover.slot != null ? pieces.get(hover.slot) : null;
  if (p) setCaption(`Piece ${p.slot + 1} · ${p.demo ? 'test photo' : timeAgo(p.t)}`);
  else setCaption('An empty spot · scan the code to light it up');
  $('#qrbox').classList.toggle('call', !p);
}
function timeAgo(t) {
  if (!t) return 'added by a visitor';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'added just now' : m < 60 ? `added ${m} min ago` : m < 1440 ? `added ${Math.round(m / 60)} h ago` : `added ${Math.round(m / 1440)} days ago`;
}
let captionHold = 0, captionTimer = 0;
function setCaption(s, holdMs = 0) {
  if (holdMs) { captionHold = 1; clearTimeout(captionTimer); captionTimer = setTimeout(() => { captionHold = 0; setCaption(''); }, holdMs); }
  else if (captionHold) return;
  const el = $('#caption'); if (el.textContent !== s) el.textContent = s;
}
// The opened photo is cut to the piece's shape: the stamp outline of its flat face (js/glass.js), turned the way the
// piece faces the camera (uFocusFlip: seen from inside, a piece's tabs and notches can run mirrored).
function focusMask() {
  const B = FACE * 1.1, [fx, fy] = uniforms.uFocusFlip.value.toArray();
  const d = stampOutline(FACE).map((q, i) => `${i ? 'L' : 'M'}${(fx ? -q.x : q.x).toFixed(4)} ${(fy ? q.y : -q.y).toFixed(4)}`).join('') + 'Z';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-B / 2} ${-B / 2} ${B} ${B}"><path d="${d}" fill="#fff"/></svg>`;
  $('.focus-mask').style.setProperty('--mask', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
// onPiece (inside, after the camera zoomed onto it): the photo is painted onto the 3D piece, no card. Otherwise
// (outside the house, and while drawing) it opens as the card in the middle of the screen.
function openFocus(p, onPiece = false) {
  const img = p.img, iw = img.width || img.videoWidth, ih = img.height || img.videoHeight;
  if (onPiece) {
    // the canvas covers 1.1 × the piece's face, as on the phone, so the tabs show the photo too
    const c = photoView.canvas, S = c.width = c.height = 1024, x = c.getContext('2d'), k = Math.max(S / iw, S / ih);
    x.imageSmoothingQuality = 'high'; x.drawImage(img, (S - iw * k) / 2, (S - ih * k) / 2, iw * k, ih * k);
    setFocusTexture(c); photoView.open = true; setCaption('');
    clearTimeout(openFocus.t); openFocus.t = setTimeout(closeFocus, 6000);
    return;
  }
  const c = $('#focus canvas'), x = c.getContext('2d'), k = Math.max(512 / iw, 512 / ih);
  x.clearRect(0, 0, 512, 512); x.drawImage(img, (512 - iw * k) / 2, (512 - ih * k) / 2, iw * k, ih * k);
  $('#focusText').textContent = `Piece ${p.slot + 1}`;
  focusMask();
  $('#focus').hidden = false;
  clearTimeout(openFocus.t); openFocus.t = setTimeout(closeFocus, 6000);
}
// Drawing on a piece that just arrived in the place you chose: point your right index finger (or drag the mouse)
// to draw over the photo, hold a hand on Done to send the drawn piece back into the house.
const ink = { on: false, piece: null, last: null, strokes: 0, hue: 0 };
const inkCanvas = $('#focusInk'), inkCtx = inkCanvas.getContext('2d');
function startDrawing(p) {
  openFocus(p); clearTimeout(openFocus.t); openFocus.t = setTimeout(closeFocus, 120000);
  ink.on = true; ink.piece = p; ink.last = null; ink.strokes = 0;
  inkCtx.clearRect(0, 0, 512, 512); inkCanvas.hidden = false;
  $('#focus').classList.add('drawing');
  $('#focusText').textContent = 'Draw on it · point your right index finger, or drag the mouse';
}
function inkAt(cx, cy, down) {   // screen pixels
  const r = inkCanvas.getBoundingClientRect(), x = (cx - r.left) / r.width * 512, y = (cy - r.top) / r.height * 512;
  if (!down || x < -20 || y < -20 || x > 532 || y > 532) { ink.last = null; return; }
  ink.hue = (ink.hue + 1.5) % 360;
  if (ink.last) {
    inkCtx.strokeStyle = `hsl(${ink.hue}, 95%, 72%)`; inkCtx.lineWidth = 9; inkCtx.lineCap = inkCtx.lineJoin = 'round';
    inkCtx.shadowColor = `hsl(${ink.hue}, 100%, 70%)`; inkCtx.shadowBlur = 12;
    inkCtx.beginPath(); inkCtx.moveTo(ink.last.x, ink.last.y); inkCtx.lineTo(x, y); inkCtx.stroke();
    ink.strokes++;
  }
  ink.last = { x, y };
}
async function finishDrawing() {
  const p = ink.piece; ink.on = false; $('#focus').classList.remove('drawing');
  if (p && ink.strokes > 3) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d'); x.drawImage($('#focus canvas'), 0, 0); x.drawImage(inkCanvas, 0, 0);
    updatePiece(p.slot, c);   // show it right away
    try { await api.upload(c.toDataURL('image/jpeg', 0.86), { topic: p.topic, slot: p.slot, redraw: true }); setCaption('Your drawing is in the house', 4000); }
    catch { setCaption('Could not save the drawing', 4000); }
  }
  inkCanvas.hidden = true; closeFocus();
}
// a piece got a new picture (a drawing on it): repaint its cell
function updatePiece(slot, img) {
  const p = pieces.get(slot); if (!p) return;
  p.img = img; drawToAtlas(slot, img);
  if (p.card != null) { drawCell(cctx, p.card, PER2, CELL2, img); cardTex.needsUpdate = true; }
  H.birth[voxelOf(slot)] = clock() - 2.6; H.g.attributes.aBirth.needsUpdate = true;   // a soft flash, no flight
}
{
  let down = false;
  inkCanvas.addEventListener('pointerdown', e => { if (!ink.on) return; down = true; inkCanvas.setPointerCapture(e.pointerId); inkAt(e.clientX, e.clientY, true); e.stopPropagation(); });
  inkCanvas.addEventListener('pointermove', e => { if (ink.on && down) inkAt(e.clientX, e.clientY, true); });
  inkCanvas.addEventListener('pointerup', () => { down = false; ink.last = null; });
  inkCanvas.addEventListener('click', e => e.stopPropagation());
}
// Inside, choose an empty place: a QR code appears just for it. The photo sent from it lands right there.
const spot = { v: null, timer: 0, closing: 0 };
{ // the same stamp outline as the pieces in the house, big, around the QR (SVG: y points down)
  const d = stampOutline(80).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)} ${(-p.y).toFixed(2)}`).join('');
  $('#spotPath').setAttribute('d', d + 'Z');
}
// Inside: choosing a piece (a fist held on it, or a click). The camera zooms up to it, head-on, while the
// rest of the house fades to 0.1: a piece with a photo then shows the photo (mid-screen), an empty place
// opens the piece screen around it. Closing either one zooms back out (closeFocus / closeSpot).
function choosePiece(v) { aimZoom(v); view.fzT = 1; openPiece(v, 800); }
// point the camera's zoom at piece v (where it is, which way it faces, where it goes on screen); view.fzT then
// says how far in the camera goes (0 = not at all, 1 = right up to the piece)
function aimZoom(v) {
  const slot = [...pieces.keys()].find(s => voxelOf(s) === v);
  const slq = new THREE.Quaternion(); slotPose(v, view.fzAt, slq); view.fzAt.y += uniforms.uLift.value; view.fzV = v;
  view.fzN.set(0, 0, 1).applyQuaternion(slq);   // the piece's face, turned towards the room
  if (view.fzN.dot(_fzDest.set(0, 1.5, 0).sub(view.fzAt)) < 0) view.fzN.negate();
  view.fzRect = slot == null ? zoom.frame() : null;   // an empty place: frame the piece where the piece screen wants it
  { // which way is up on screen once the camera faces the piece, and which way the piece's own x and y then run
    // (for the painted photo / drawing)
    const n = view.fzN, ax = new THREE.Vector3(1, 0, 0).applyQuaternion(slq), ay = new THREE.Vector3(0, 1, 0).applyQuaternion(slq);
    const up = view.fzUp;
    if (Math.abs(n.y) > 0.7) {
      // lying flat (the floor): the camera looks straight down on it, so world-up says nothing. The piece's own edge
      // that points furthest away from you goes to the top, so the camera just tips down (no spin) and the piece sits square
      const fwd = camera.getWorldDirection(new THREE.Vector3()).setY(0);
      if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
      let best = ay, bd = -Infinity;
      for (const c of [ax, ay, ax.clone().negate(), ay.clone().negate()]) { const dd = c.dot(fwd); if (dd > bd) { bd = dd; best = c; } }
      up.copy(best).addScaledVector(n, -best.dot(n)).normalize();
    } else up.set(0, 1, 0).addScaledVector(n, -n.y).normalize();
    const right = n.clone().negate().cross(up);
    uniforms.uFocusFlip.value.set(ax.dot(right) < 0 ? 1 : 0, ay.dot(up) < 0 ? 1 : 0);
  }
}
// open piece v once the camera has (nearly) arrived: its photo, or the piece screen for an empty place
function openPiece(v, delay) {
  setTimeout(() => {
    if (view.insideT < 0.5) { view.fzT = 0; return; }
    const slot = [...pieces.keys()].find(s => voxelOf(s) === v);
    if (slot != null) openFocus(pieces.get(slot), true); else openSpot(v);
  }, delay);
}
// Zooming into an empty place opens the piece screen (js/pieceui.js) around the real 3D piece: draw on it,
// take a photo with the webcam, or scan the QR code for this place. spot.v is the place while it is open.
const zoom = createPieceUI({
  CONFIG, api, video: $('#cam'),
  outline: body => stampOutline(body).map(p => [p.x, p.y]),
  phoneUrl: () => phoneUrl,
  slotOf: v => { for (const s of pieces.keys()) if (voxelOf(s) === v) return s; return null; },
  onSent: async (v, c, redrawSlot) => {
    if (redrawSlot != null) updatePiece(redrawSlot, c);   // already in the house: show the new picture right away
    else if (!pieces.has(v)) {   // made here: it goes straight into its place (no flight) with a soft glow as it settles, while the camera zooms back out
      addPiece({ slot: v, t: Date.now(), local: true }, c, 0);
      H.birth[voxelOf(v)] = clock() - 2.6; H.g.attributes.aBirth.needsUpdate = true;
    }
    try { await api.upload(c.toDataURL('image/jpeg', 0.86), { slot: redrawSlot != null ? redrawSlot : v, redraw: redrawSlot != null }); setCaption('Your piece is in the house', 4000); }
    catch { setCaption('Could not send the piece', 4000); }
  },
  onClose: () => { spot.v = null; outline.visible = false; view.fzT = 0; setHover(hover); },   // back out from the piece
  onTexture: setFocusTexture,   // the photo / drawing, painted onto the 3D piece
});
// An empty place, zoomed in: the piece screen opens around the real piece. Its Close button, two fists
// together or Esc finish (a drawing or webcam photo is sent into the house first).
function openSpot(v) {
  spot.v = v; uniforms.uHover.value = v; outline.visible = false; setCaption('');
  zoom.open(v);
}
function closeSpot() { if (zoom.isOpen()) zoom.close(); else { spot.v = null; view.fzT = 0; setHover(hover); } }
$('#spot').addEventListener('click', closeSpot);
function closeFocus() {
  view.fzT = 0;   // back out from the piece
  photoView.open = false;   // the piece turns back to glass as the camera backs off (the frame loop)
  if (ink.on) { ink.on = false; $('#focus').classList.remove('drawing'); }
  inkCanvas.hidden = true; $('#focus').hidden = true; $('#focus').style.opacity = ''; }
$('#focus').addEventListener('click', () => { if (!ink.on) closeFocus(); });

// ---------- mouse ----------
let dragging = false, drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; dragging = true; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  pointerSource = 'mouse'; intro.seen = performance.now(); mouseAt = { x: e.clientX, y: e.clientY };
  if (view.insideT < 0.5) setPan([{ x: e.clientX / innerWidth, y: e.clientY / innerHeight }]);
  if (intro.on) {   // the start: the loose pieces can already be blown around
    if (lastPush) { projectPieces(); pushAt(lastPush.x, lastPush.y, e.clientX, e.clientY); }
    lastPush = { x: e.clientX, y: e.clientY };
    return;
  }
  pointerNdc = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); pointerMoved = true;
  if (!drag) {
    if (lastPush) { projectPieces(); pushAt(lastPush.x, lastPush.y, e.clientX, e.clientY); }
    lastPush = { x: e.clientX, y: e.clientY };
    return;
  }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (view.insideT > 0.5) { turn(dx / innerWidth * 4, dy / innerHeight * 2.2); view.vyaw = -dx / innerWidth * 4 * 30; }   // outside the camera stays at the door
});
canvas.addEventListener('pointerup', () => {
  if (drag && drag.moved < 6 && photoView.open) closeFocus();   // a photo opened on its piece: a click steps back out
  else if (drag && drag.moved < 6 && spot.v != null && !zoom.isOpen()) closeSpot();   // zoomed in on an empty place: a click steps back out
  else if (drag && drag.moved < 6 && hover) {
    if (view.insideT > 0.5 && hover.voxel != null && !focusOpen()) choosePiece(hover.voxel);
    else if (hover.slot != null) openFocus(pieces.get(hover.slot));
  }
  drag = null; dragging = false;
});
canvas.addEventListener('pointerleave', () => { pointerNdc = null; mouseAt = null; lastPush = null; if (pointerSource === 'mouse') setPan([]); });
canvas.addEventListener('wheel', e => { e.preventDefault();
  if (view.insideT > 0.5) view.ipitch = clamp(view.ipitch - e.deltaY * 0.0022, -0.85, 1.1);   // scroll to look up and down
  else { view.zoom = clamp(view.zoom * Math.exp(e.deltaY * 0.0012), 0.5, 1.8); if (view.zoom < 0.55 && e.deltaY < 0) { view.insideT = 1; view.zoom = 1; } }
}, { passive: false });
canvas.addEventListener('dblclick', () => { if (!intro.on) view.insideT > 0.5 ? (view.insideT = 0) : stepIn(); });
function turn(dyaw, dpitch) {
  view.yaw -= dyaw;
  if (view.inside > 0.5) view.ipitch = clamp(view.ipitch - dpitch * 0.9, -0.85, 1.1);   // inside: look up and down
  else view.pitch = clamp(view.pitch + dpitch, -0.05, 0.9);
}
document.documentElement.classList.toggle('hide-cursor', CONFIG.hideCursorInFullscreen !== false);   // no mouse pointer in full screen (css/house.css)
// fullscreen: the browser only allows it after a click or key, so the first one anywhere hides Chrome's bars
// (F toggles it later). Installed as an app (Chrome menu → Cast, save and share → Install page as app) it opens without bars.
let autoFull = true;
function goFull() {
  if (!autoFull) return; autoFull = false;
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}
addEventListener('pointerdown', goFull, { capture: true });
const shiftEnter = e => e.key === 'Enter' && e.shiftKey;
const isReset = e => (e.code === 'KeyR' || (e.key || '').toLowerCase() === 'r') && !e.metaKey && !e.ctrlKey && !e.altKey;
addEventListener('keydown', e => { if (e.key.toLowerCase() !== 'f' && !shiftEnter(e)) goFull(); }, { capture: true });
// R: start over for the next person, without reloading the page (so full screen stays on); anywhere, also with a piece open
addEventListener('keydown', e => {
  if (!isReset(e) || e.repeat || /input|textarea/i.test(e.target?.tagName || '')) return;
  e.preventDefault(); e.stopImmediatePropagation(); resetHouse();
}, { capture: true });
// Shift+Enter: full screen on / off (anywhere, also with a piece open)
addEventListener('keydown', e => {
  if (!shiftEnter(e)) return;
  e.preventDefault(); autoFull = false;
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}, { capture: true });
addEventListener('keydown', e => {
  if (zoom.isOpen()) return;   // the edit-piece menu handles its own keys (Esc closes it)
  const k = e.key.toLowerCase();
  if (k === 'f') { autoFull = false; document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
  else if (k === 'i' || k === ' ') { e.preventDefault(); if (intro.on) beginHouse(); else view.insideT > 0.5 ? (view.insideT = 0) : stepIn(); }
  else if (k === 'b') intro.on ? beginHouse() : scatterHouse();
  else if (k === 'd') $('#debug').hidden = !$('#debug').hidden;
  else if (k === 'c') $('#cambubble').hidden = !$('#cambubble').hidden;
  else if (k === 'x') addDemoPieces(e.shiftKey ? 300 : 60);
  else if (k === 'escape') { closeFocus(); closeSpot(); }
});

// ---------- hands ----------
// outside the camera faces the door and leans a little towards your hands; inside an open hand looks around.
// ✊✊ two fists: apart to move up to the house and step in, together to back off and step out.
// ☝️ point: the cube under your finger lights up; hold on a piece to open it.
let tracks = [], prev = new Map(), active = null, hint = '', stepStart = null, lock = null, handStats = null;
const M = 0.1;
const toScreen = t => ({ x: clamp(((1 - t.x) - M) / (1 - 2 * M), 0, 1), y: clamp((t.y - M) / (1 - 2 * M), 0, 1) });
async function initHands() {
  if (!CONFIG.gestures) return;
  try {
    const { startHands, G, PlayerLock } = await import('./hands.js');
    // while a piece is open (the piece screen with its QR code, or a photo) the player is never let go, so there is
    // time to scan the code and send a photo from the phone; the 15 s start again once it closes
    lock = new PlayerLock({ hands: rightOnly ? 1 : CONFIG.startHands ?? 1, secondHand: !rightOnly, releaseMs: (CONFIG.playerReleaseSeconds ?? 15) * 1000, keep: () => zoom.isOpen() || spot.v != null || focusOpen() });
    handStats = await startHands($('#cam'), (tr, now) => onHands(tr, now, G), { filter: CONFIG.handFilter, keep: rightOnly ? t => handSide(t.hand) !== 'left' : null });   // only the player's hands (see HandFilter); the left one is dropped first when trackHands is 'right'
    $('#cambubble').hidden = false;
  } catch (err) { console.warn('Hand tracking off:', err); }
}
// Hand moves
//  outside  · open hand sweeps through the house: the pieces blow away and drift back
//           · fist: nothing (the camera stays at the door)
//           · two fists, pull them apart: the camera moves up to the house, then goes in through the door
//  inside   · one hand (the left one when there are two) moves the view: open hand or fist, just move it
//           · the other open hand is a cursor on the walls; close it on a photo to step into that memory
//           · two fists apart, then bring them together: the camera backs off, then you step out (from a photo first)
let fistMiss = 0, pull = null, aimId = null;
// opening a piece: close your fist on it and keep it closed for CLICK_HOLD ms. Closing both fists
// (the zoom-out move) never counts, and neither does a fist still closed from that move.
const CLICK_HOLD = 1000; let clickHold = null;
const handOpen = new Map();   // per hand: was it open last frame? (a click is open → fist)
const _rayN = new THREE.Vector2();
function voxelAt(c) {   // the piece under a hand (screen 0..1)
  ray.setFromCamera(_rayN.set(c.x * 2 - 1, -(c.y * 2 - 1)), camera);
  if (pickLift === null || Math.abs(pickLift - uniforms.uLift.value) > 0.03 || Math.abs(pickSettle - uniforms.uSettle.value) > 0.01) placePickBoxes();
  const h = ray.intersectObject(pickBoxes)[0];
  return h && filledVoxel(h.instanceId) ? h.instanceId : null;   // only pieces with a photo can be chosen; empty glass is just glass
}
const filledVoxel = v => { for (const s of pieces.keys()) if (voxelOf(s) === v) return true; return false; };
// inside: the hand is a joystick. Out of the middle (LOOK_DEAD, part of the screen) the camera keeps
// panning that way, faster the further out the hand is, up to LOOK_X / LOOK_Y radians per second.
// stepping inside: no panning for LOOK_SETTLE ms, then only once a hand has moved LOOK_MOVE (part of the screen)
const LOOK_SETTLE = 2000, LOOK_MOVE = 0.06;
const lookGate = { until: 0, needMove: false, ref: new Map(), wasInside: false };
const LOOK_DEAD = 0.07, LOOK_X = 1.5, LOOK_Y = 0.8, LOOK_CURVE = 1.6;
const lookRate = o => { const a = Math.abs(o) - LOOK_DEAD; return a <= 0 ? 0 : Math.sign(o) * Math.min(1, a / (0.5 - LOOK_DEAD)) ** LOOK_CURVE; };
const PULL_SPAN = 0.28;   // how far (part of the screen) the fists travel apart / together to step in / out
const edgeSteer = { x: 0, y: 0 }, steerS = { x: 0, y: 0 };
// The start screen: the pieces float loose until someone holds an open hand on the circle.
const IDLE = 90000;
const intro = { on: true, g: 0, el: $('#begin'), ring: $('#beginRing'), since: 0, over: false, seen: performance.now() };
// the words and the size of the start screen (from config.js)
if (CONFIG.landingTitle) $('#tagline').textContent = CONFIG.landingTitle;
if (CONFIG.landingHint) $('#beginHint').textContent = CONFIG.landingHint;
if (CONFIG.counterLabel) $('#countLabel').textContent = CONFIG.counterLabel;   // the label under the number, top right
intro.el.style.setProperty('--ls', CONFIG.landingSize ?? 1);
// the start circle's tint (from config.js)
if (CONFIG.landingCircleColour) intro.el.style.setProperty('--begin-fill', CONFIG.landingCircleColour);
// the one shared look of every hand icon and its glass circle (config.js handIcon → the --icon-… values in css/house.css)
{
  const h = CONFIG.handIcon || {}, root = document.documentElement.style;
  const set = (k, v) => { if (v != null) root.setProperty(k, v); };
  set('--icon-size', h.size); set('--icon-glyph', h.colour); set('--icon-glyph-alpha', h.opacity); set('--icon-rim', h.rim);
  set('--icon-rim-w', h.rimWidth != null ? h.rimWidth + 'px' : null); set('--icon-blur', h.blur != null ? h.blur + 'px' : null);
  set('--icon-shine', h.shine); set('--icon-shadow', h.shadow);
  set('--icon-line', h.lineWidth); set('--icon-halo', h.halo); set('--icon-iris', h.iridescence); set('--icon-backing', h.backing);
}
function beginHouse() {
  if (!intro.on) return;
  intro.on = false; intro.seen = performance.now(); view.pitch = PAN_PITCH0;
  intro.el.classList.add('go'); intro.ring.style.setProperty('--p', 1);
  document.body.classList.remove('intro');
  setTimeout(() => { if (!intro.on) intro.el.hidden = true; }, 1500);
}
function scatterHouse() {
  lock?.release();   // back to the start: the next person registers their hands
  intro.on = true; closeFocus(); closeSpot(); view.insideT = 0; view.yawGoal = null; resetGrip();
  intro.el.hidden = false; intro.el.classList.remove('go', 'over'); intro.ring.style.setProperty('--p', 0);
  document.body.classList.add('intro');
}
// R: everything back to how the page starts, for the next person: any open piece, photo, QR or drawing closes
// (nothing is sent), half-done holds and pulls are dropped, the camera goes back out, the start screen shows
function resetHouse() {
  if (zoom.isOpen()) zoom.close();
  clickHold = null; pick.hold = 0; pick.key = null; pull = null; aimId = null; handOpen.clear();
  edgeSteer.x = edgeSteer.y = 0; door.armed = false;
  view.pullT = view.outT = 0; view.zoom = 1; view.ipitch = 0; view.yaw = 0; view.pitch = PAN_PITCH0; view.vyaw = 0; view.pan.x = view.pan.y = 0;
  scatterHouse();
}
intro.ring.addEventListener('click', beginHouse);
function dwellBegin(c, open, now) {
  const r = intro.ring.getBoundingClientRect(), pad = 30;
  const over = !!c && c.x * innerWidth > r.left - pad && c.x * innerWidth < r.right + pad && c.y * innerHeight > r.top - pad && c.y * innerHeight < r.bottom + pad;
  if (over && open && !intro.over) intro.since = now;
  intro.over = over && open;
  intro.el.classList.toggle('over', over);
  const p = intro.over ? clamp((now - intro.since) / 1400, 0, 1) : 0;
  intro.ring.style.setProperty('--p', p);
  if (p >= 1) beginHouse();
}
// Stepping in swings the house round to its door and goes through it.
function stepIn() { view.yawGoal = Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2; view.insideT = 1; view.ipitch = 0; }
// The glowing door: bring an open palm onto it, then make a fist there and hold it (CONFIG.doorHoldSeconds) to step in.
// It works both ways: inside the house the same move on the door steps you out.
// A fist that comes onto the door without the open palm first does nothing, so a fist passing by can't open it.
// Opening the hand again cancels the hold (the palm still counts, so you can just close it again); moving off the door
// for longer than doorLeaveSeconds cancels everything.
const grip = { armed: false, since: 0, lastFist: 0, left: 0, cool: 0, p: 0 };
const palmOut = { ready: false, since: 0 };   // an opened piece: the open palm that brings you out of it (see onHands)
// the door glows while the mouse or a hand is over it: mouseAt = where the mouse is (null when it is off the page),
// doorHandAt = the last time a hand was over the door
let mouseAt = null, doorHandAt = 0;
function doorHovered() {
  const r = doorFx.rect, pad = CONFIG.doorHitPadding ?? 40;
  if (!r) return false;
  if (performance.now() - doorHandAt < 150) return true;
  if (!mouseAt || pointerSource !== 'mouse') return false;
  return mouseAt.x > r.left - pad && mouseAt.x < r.right + pad && mouseAt.y > r.top - pad && mouseAt.y < r.bottom + pad;
}
function resetGrip() { grip.armed = false; grip.since = 0; grip.p = 0; doorFx.setGrip(false, 0); }
// t: the hand, c: its palm on screen (0..1), returns true while that hand belongs to the door (it doesn't stir pieces)
function doorGrip(t, c, now, isOpen, isFist) {
  const r = doorFx.rect, pad = CONFIG.doorHitPadding ?? 40;
  if (!r || now < grip.cool) { if (grip.armed) resetGrip(); return false; }
  const x = c.x * innerWidth, y = c.y * innerHeight;
  const over = x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
  // a fist hold already under way keeps counting even if the hand drifts off the door (doorKeepHoldOffDoor); it only
  // stops when the fist opens or the hand is lost
  const holding = grip.armed && grip.since > 0 && CONFIG.doorKeepHoldOffDoor !== false;
  if (over || holding) { grip.left = now; doorHandAt = performance.now(); }   // a hand over the door (or holding it): it glows (see the frame loop)
  if (!over && !holding && (!grip.armed || now - grip.left > (CONFIG.doorLeaveSeconds ?? 0.4) * 1000)) { if (grip.armed) resetGrip(); return false; }
  if (isOpen(t)) { if (over) grip.armed = true; grip.since = 0; }   // the palm: ready
  else if (isFist(t) && grip.armed) {                              // then the fist, held
    if (!grip.since) grip.since = now;
    grip.lastFist = now;
  } else if (grip.since && now - grip.lastFist > 200) grip.since = 0;   // a fist flickering open for a moment doesn't cancel the hold
  grip.p = grip.since ? clamp((now - grip.since) / ((CONFIG.doorHoldSeconds ?? 1) * 1000), 0, 1) : 0;
  doorFx.setGrip(grip.armed, grip.p);
  if (grip.p >= 1) { resetGrip(); grip.cool = now + 1500; if (view.insideT > 0.5) view.insideT = 0; else stepIn(); }   // in from outside, out from inside
  return grip.armed || over;
}
// The round button beside the house (hidden now): make a fist on it, then open the hand.
const door = { el: $('#door'), box: $('#doorWrap'), over: false, armed: false, armedAt: 0, left: 0, cool: 0, now: 0 };
function doorAction() {
  if (spot.v != null) { closeSpot(); door.cool = door.now + 800; return; }
  if (ink.on) { finishDrawing(); door.cool = door.now + 1200; return; }
  if (focusOpen()) closeFocus();
  else if (view.insideT > 0.5) view.insideT = 0;
  else stepIn();
  view.ipitch = 0; door.cool = door.now + 1500;
}
door.el.addEventListener('click', doorAction);
const xc = { el: $('#xclose'), over: false, since: 0 };
xc.el.addEventListener('click', e => { e.stopPropagation(); doorAction(); });
function dwellX(c, now) {
  let over = false;
  if (c && !xc.el.hidden && now > door.cool) {
    const r = xc.el.getBoundingClientRect(), x = c.x * innerWidth, y = c.y * innerHeight, pad = 26;
    over = x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
  }
  if (over && !xc.over) xc.since = now;
  xc.over = over;
  const p = over ? clamp((now - xc.since) / 900, 0, 1) : 0;
  xc.el.style.setProperty('--p', p); xc.el.classList.toggle('over', over);
  if (p >= 1) { xc.over = false; doorAction(); }
  return over;
}
const overDoor = c => {
  if (!c || door.box.hidden) return false;   // the button is hidden: nothing to put a hand on
  const r = door.el.getBoundingClientRect(), x = c.x * innerWidth, y = c.y * innerHeight, pad = 40;
  return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
};
function doorGesture(c, closed, now) {
  door.now = now;
  if (dwellX(c, now)) { door.armed = false; return; }
  const over = now > door.cool && overDoor(c);
  if (over) door.left = now;
  const near = over || (door.armed && now - door.left < 450);   // a little grace: opening the hand often moves it
  if (near && closed) { if (!door.armed) door.armedAt = now; door.armed = true; }
  else if (near && door.armed && c && now - door.armedAt > 120) { door.armed = false; doorAction(); }
  else if (!near) door.armed = false;
  door.over = over;
  door.box.classList.toggle('over', over); door.box.classList.toggle('armed', door.armed);
  door.el.style.setProperty('--p', door.armed ? 1 : over ? 0.18 : 0);
}
function doorLabel() {
  const pieceOpen = zoom.isOpen() || focusOpen();
  if (document.body.classList.contains('piece-open') !== pieceOpen) document.body.classList.toggle('piece-open', pieceOpen);
  const open = spot.v != null || focusOpen();
  const xOpen = !$('#focus').hidden;   // only with the card: the edit-piece menu has its own close button, and a photo opened on its piece has nothing on top
  if (xc.el.hidden === xOpen) xc.el.hidden = !xOpen;
  const ins = view.insideT > 0.5 || open;
  const t = ink.on ? 'Make a fist, then open, when you are done' : open ? 'Make a fist, then open, to go back'
    : ins ? 'Make a fist, then open, to step out' : 'Pinch, then open, to step inside';
  door.box.classList.toggle('inside', ins);
  // No round button any more, inside or out: pinching or making a fist on it fired by accident.
  // Two fists apart / together step in and out; the ✕ (hold a hand on it) closes a photo or a
  // QR code and finishes a drawing.
  if (!door.box.hidden) door.box.hidden = true;
  if (door.box.dataset.t !== t) { door.box.dataset.t = t; $('#doorText').textContent = t; door.el.setAttribute('aria-label', t); }
  const v = $('#view'), vt = !ins ? 'Outside view' : open ? '' : preview || !CONFIG.gestures ? 'Click a piece to choose it' : 'Open hand to look around · grab a piece and hold to open it';
  if (v.textContent !== vt) { v.textContent = vt; v.hidden = !vt; }
}
// Inside: hold an open hand on a piece; a ring fills around it, then the piece is chosen.
const pick = { el: $('#pick'), key: null, v: null, since: 0, lost: 0, p: 0, hold: 0, fired: false };
function pickTick(h, now) {
  if (pick.fired) return;
  if (h && h.voxel != null) {
    if (pick.key === h.key) pick.lost = 0;
    else if (pick.key == null || (pick.lost && now - pick.lost > 220)) { pick.key = h.key; pick.v = h.voxel; pick.since = now; pick.lost = 0; }
    else if (!pick.lost) pick.lost = now;
  } else if (pick.key != null) { if (!pick.lost) pick.lost = now; else if (now - pick.lost > 300) pick.key = null; }
  // the piece you aim at lights up softly (from nothing); closing your fist opens it (pickFire)
  if (pick.key == null || (clickHold && clickHold.key !== pick.key)) { pick.hold = 0; clickHold = null; }
  pick.p = pick.key != null ? clamp((now - pick.since - 80) / 450, 0, 1) * 0.5 + 0.5 * pick.hold : 0;   // soft on hover, filling up while the fist is held
}
function pickFire() {
  if (pick.fired || pick.key == null) return;
  pick.fired = true; pick.p = 1;
  choosePiece(pick.v);   // zoom up to it (it lights up fully on the way), then it opens
  setTimeout(() => { pick.key = null; pick.fired = false; pick.p = 0; }, 820);
}
const _pp = new THREE.Vector3(), _pq = new THREE.Vector3();
function placePick() {
  const el = pick.el, show = pick.key != null && view.insideT > 0.5 && spot.v == null && !focusOpen();
  // no ring: the piece itself glows, from nothing, brighter and brighter while your hand stays on it,
  // and fades out slowly when you leave it
  const tn = performance.now(), dt = Math.min(0.1, (tn - (placePick.t || tn)) / 1000); placePick.t = tn;
  const U = uniforms;
  if (show && pick.v !== U.uGlowId.value) {   // a new piece: the old glow moves to the fading slot
    if (U.uHoverGlow.value > U.uFadeGlow.value) { U.uFadeId.value = U.uGlowId.value; U.uFadeGlow.value = U.uHoverGlow.value; }
    U.uGlowId.value = pick.v; U.uHoverGlow.value = 0;
  }
  const want = show ? (pick.fired ? 1 : pick.p) : 0, g = U.uHoverGlow.value;
  U.uHoverGlow.value = want > g ? g + (want - g) * (1 - Math.exp(-dt * 12)) : Math.max(want, g - dt * 0.9);   // ~1 s to fade out
  U.uFadeGlow.value = Math.max(0, U.uFadeGlow.value - dt * 0.9);
  // the chosen piece stays lit while the camera is up close, and dims with it on the way back
  if (!show && view.fzV != null && view.fz > 0.01) {
    if (U.uGlowId.value !== view.fzV) { U.uFadeId.value = U.uGlowId.value; U.uFadeGlow.value = U.uHoverGlow.value; U.uGlowId.value = view.fzV; }
    U.uHoverGlow.value = Math.max(U.uHoverGlow.value, (spot.v != null ? 0.05 : 0.4) * view.fz * view.fz * (3 - 2 * view.fz));   // soft; barely any on an empty place, so the glass shows
  }
  outline.material.opacity = view.inside > 0.5 ? 0.25 + 0.7 * (show ? U.uHoverGlow.value : 0) : 0.95;
  if (!show) { if (!el.hidden) el.hidden = true; return; }
  const lift = uniforms.uLift.value, slq = new THREE.Quaternion();
  slotPose(pick.v, _pp, slq); _pp.y += lift; _pq.set(P * 0.5, 0, 0).applyQuaternion(slq).add(_pp);
  _pp.project(camera); _pq.project(camera);
  if (_pp.z > 1) { el.hidden = true; return; }
  const x = (_pp.x + 1) / 2 * innerWidth, y = (1 - _pp.y) / 2 * innerHeight;
  const half = Math.hypot((_pq.x - _pp.x) / 2 * innerWidth, (_pq.y - _pp.y) / 2 * innerHeight);
  el.hidden = false;
  el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.setProperty('--s', clamp(half * 3.2, 60, 260) + 'px'); el.style.setProperty('--p', pick.p);
  el.classList.toggle('done', pick.fired);
  const has = [...pieces.keys()].some(s => voxelOf(s) === pick.v);
  const t = pick.fired ? 'Piece selected' : has ? 'Open this piece?' : 'Add a piece here?';
  if ($('#pickText').textContent !== t) $('#pickText').textContent = t;
}
// which of the user's hands this is ('left' / 'right' / null). MediaPipe names hands as if the picture were
// mirrored; the camera picture here isn't (CONFIG.cameraMirrored), so its 'Right' is the user's left hand.
// CONFIG.trackHands: 'right' = only the user's right hand is tracked; the left hand is dropped as soon as the camera sees it
const rightOnly = (CONFIG.trackHands ?? 'right') === 'right';
const handSide = label => !label ? null : CONFIG.cameraMirrored ? label.toLowerCase() : label === 'Right' ? 'left' : 'right';
// smooth the hands: slow movements are steadied a lot, fast ones still follow quickly (no jitter, no lag)
const smoothHands = (list, now) => new Map(list.map(t => {
  const r = toScreen(t), q = prev.get(t.id);
  if (!q) return [t.id, { ...r, t: now }];
  const sp = Math.hypot(r.x - q.x, r.y - q.y), k = clamp(0.18 + sp * 6, 0.18, 0.6);
  return [t.id, { x: q.x + (r.x - q.x) * k, y: q.y + (r.y - q.y) * k, t: now }];
}));
const clearGuide = () => { active = null; };   // `active`: what the hands are doing now (the gesture list that showed it is gone)
// Nobody registered yet: everyone's hands are shown, but the only thing they can do is register
// (hold up one open hand). On the start screen open hands still blow the loose pieces around.
function registering(all, now, G) {
  tracks = all;
  const next = smoothHands(all, now);
  if (intro.on) {
    for (const h of all) {
      const hc = next.get(h.id), hp = prev.get(h.id);
      if (hp && h.gesture === G.OPEN) { projectPieces(); pushAt(hp.x * innerWidth, hp.y * innerHeight, hc.x * innerWidth, hc.y * innerHeight); }
    }
    handTouch(all.filter(h => h.gesture === G.OPEN).map(h => ({ id: h.id, x: next.get(h.id).x * innerWidth, y: next.get(h.id).y * innerHeight })));   // their clinks
    intro.ring.style.setProperty('--p', lock.progress);
    intro.el.classList.toggle('over', lock.progress > 0);
  }
  if (all.length) { pointerSource = 'hand'; setPan(all.map(h => next.get(h.id))); } else if (pointerSource === 'hand') setPan([]);
  const two = !rightOnly && (CONFIG.startHands ?? 1) === 2;   // the little line next to your hands, before you start
  hint = !all.length ? '' : lock.progress > 0 ? (two ? 'keep both hands up' : 'keep your hand up') : (two ? 'hold up both hands to start' : 'hold up one hand to start');
  prev = next; pick.key = null; pickTick(null, now);
  edgeSteer.x = edgeSteer.y = 0; door.armed = false; pull = null; view.pullT = 0; view.outT = 0;
  if (pointerSource === 'hand') pointerNdc = null;
  clearGuide();
}
function onHands(tr, now, G) {
  onHands.G = G;
  // the cursor sits on the palm centre (steady whatever the fingers do); only while drawing is it the fingertip
  // the cursor: the palm centre in the house (steady whatever the fingers do); on the piece screen or while
  // drawing it is always the index fingertip, so it doesn't jump between palm and finger as the hand flickers
  if (handStats?.tracker) { const tip = ink.on || zoom.isOpen(); handStats.tracker.palmCursor = !tip; handStats.tracker.tipCursor = tip; }
  const all = tr.filter(t => !t.lost), wasLocked = lock.locked;
  const mine = lock.update(all, now, t => t.gesture === G.OPEN);
  if (wasLocked && !lock.locked && !intro.on) scatterHouse();   // the player left: back to the start for the next person
  if (!lock.locked) return registering(all, now, G);
  if (!wasLocked) { beginHouse(); prev = new Map(); }           // just registered: let's go
  tracks = mine;                                                 // from here on only the player's hands count
  if (tracks.length) intro.seen = performance.now();
  const next = smoothHands(tracks, now);
  // a thumb-and-index pinch does nothing in the house (it counts as a relaxed hand), so only a real fist grabs or clicks
  const isFist = t => t.gesture === G.FIST || t.gesture === G.THUMBS;
  const isOpen = t => t.gesture === G.OPEN;
  const closedFist = isFist;
  const userSide = t => handSide(t.hand);
  // only the right hand's index finger draws (a pointing left hand does nothing)
  const drawPen = t => t.gesture === G.POINT && userSide(t) === 'right';
  const inside = view.insideT > 0.5;
  // just stepped inside: no panning for LOOK_SETTLE ms, then not until a hand actually moves (people come in
  // with their hands already out to the side, which would otherwise send the view spinning straight away)
  if (inside && !lookGate.wasInside) { lookGate.until = now + LOOK_SETTLE; lookGate.needMove = true; lookGate.ref.clear(); }
  lookGate.wasInside = inside;
  let mode = null, cursor = null; hint = '';
  if (intro.on) {   // the start: hold an open hand on the circle
    const t = tracks.find(isOpen) || tracks[0], c = t ? next.get(t.id) : null;
    dwellBegin(c, t && isOpen(t), now);
    for (const h of tracks) {   // any open hand blows the loose pieces around
      const hc = next.get(h.id), hp = prev.get(h.id);
      if (hp && isOpen(h)) { projectPieces(); pushAt(hp.x * innerWidth, hp.y * innerHeight, hc.x * innerWidth, hc.y * innerHeight); }
    }
    handTouch(tracks.filter(isOpen).map(h => ({ id: h.id, x: next.get(h.id).x * innerWidth, y: next.get(h.id).y * innerHeight })));   // their clinks
    hint = t ? (intro.over ? 'keep it there' : 'hold your open hand on the circle') : '';
    prev = next; pick.key = null;
    clearGuide();
    return;
  }
  // a hand on the round button belongs to the button (fist, then open; the button is hidden now)
  const doorT = tracks.find(t => overDoor(next.get(t.id))) || (door.armed ? tracks[0] : null);
  const doorC = doorT ? next.get(doorT.id) : null;
  let chose = false;
  const two = tracks.slice(0, 2).sort((a, b) => next.get(a.id).x - next.get(b.id).x);   // left, right on screen

  // two closed fists: their distance drives the camera. Outside, pull them apart and the camera
  // moves up to the house; far enough and you go in. Inside, push them together and the camera
  // backs off; close enough and you step out (or close the open photo first). Open a hand before
  // the end and the camera springs back. Open palms never do this, so moving your hands around
  // doesn't take you in or out by accident.
  const bothFists = two.length === 2 && two.every(closedFist);
  if (bothFists) { clickHold = null; pick.hold = 0; for (const t of tracks) handOpen.set(t.id, false); }   // two fists: the zoom-out move, never a click (and those fists stay spent until opened)
  let pulling = false;
  if (bothFists) {
    const [a, b] = two.map(t => next.get(t.id)), d = Math.hypot(a.x - b.x, a.y - b.y);
    if (!pull) pull = { d0: d, inside, done: false };
    if (pull.inside !== inside) pull.done = true;   // stepped in or out some other way meanwhile
    if (!pull.done) {
      pulling = true;
      pull.d0 = inside ? Math.max(pull.d0, d) : Math.min(pull.d0, d);
      const p = clamp((inside ? pull.d0 - d : d - pull.d0) / PULL_SPAN, 0, 1);
      const photo = focusOpen() || spot.v != null;
      view.pullT = photo || ink.on ? 0 : p;
      view.outT = photo && !ink.on ? p : 0;
      if (p >= 1) {
        pull.done = true; view.pullT = 0;
        if (photo && !ink.on) { view.fz *= 1 - view.out; view.out = view.outT = 0; }   // carry on from where the pull left the camera
        if (ink.on) finishDrawing();
        else if (!inside) { view.zoom *= 1 - 0.5 * view.pull; view.pull = 0; stepIn(); }   // keep the camera where the pull left it, then go through the door
        else if (focusOpen()) closeFocus();
        else if (spot.v != null) closeSpot();   // the edit-piece menu
        else view.insideT = 0;
      }
    }
    fistMiss = 0;
  } else if (!fistMiss) fistMiss = now;
  else if (now - fistMiss > 250) { pull = null; view.pullT = 0; view.outT = 0; }   // a fist flickering open for a frame doesn't end the move
  if (two.length === 2 && (bothFists || pulling)) {
    mode = inside ? 'back' : 'step';
    const photo = focusOpen() || spot.v != null, p = view.pullT;
    hint = pull?.done ? 'open your hands' : ink.on ? 'fists together when you are done' : inside ? (photo ? (view.outT > 0.05 ? 'keep bringing your fists together' : 'bring your fists together to go back') : p > 0.05 ? 'keep bringing your fists together' : 'bring your fists together to step out')
      : p > 0.05 ? 'keep pulling your fists apart' : 'pull your fists apart to step inside';
  }

  // Outside, every hand does its own thing, also when both are up: a fist turns the house, an
  // open hand blows the pieces aside, a hand on the round button works the button. Only the
  // two-fist move above takes both hands.
  const rank = { step: 3, grab: 2, stir: 1 };
  const show = (m, h) => { if (!mode || rank[m] > rank[mode]) { mode = m; hint = h; } };
  if (!inside) { pointerSource = 'hand'; setPan(tracks.map(t => next.get(t.id))); }   // the camera leans towards your hands
  if (bothFists || pulling || !tracks.length || zoom.isOpen() || focusOpen() || spot.v != null) { if (grip.armed || grip.p) resetGrip(); }
  if (!inside && !bothFists && !pulling) {
    handTouch(tracks.filter(t => t !== doorT && isOpen(t)).map(t => ({ id: t.id, x: next.get(t.id).x * innerWidth, y: next.get(t.id).y * innerHeight })));   // open hands play the clinks of the pieces they reach
    let gripped = false;
    for (const t of tracks) {
      const c = next.get(t.id), p = prev.get(t.id);
      if (!gripped && t !== doorT && doorGrip(t, c, now, isOpen, isFist)) {   // a hand on the glowing door belongs to the door
        gripped = true; cursor = c;
        show('step', grip.p > 0 ? 'keep holding your fist' : grip.armed ? 'now make a fist and hold it' : 'open your hand on the door');
        continue;
      }
      if (t === doorT) { cursor = doorC; show('step', door.armed ? 'now open your hand' : 'make a fist, then open'); }
      else if (isFist(t)) continue;   // a fist no longer turns the house: the camera stays at the door
      else {
        show('stir', rightOnly ? 'sweep through the house · open hand on the door to step inside' : 'sweep through the house · pull two fists apart to step inside');
        if (!cursor) cursor = c;   // an open hand blows the pieces aside
        if (p) { projectPieces(); pushAt(p.x * innerWidth, p.y * innerHeight, c.x * innerWidth, c.y * innerHeight); }
      }
    }
  }
  // Inside there is one pointer. With both hands up it goes to the hand that fits what you're
  // doing (the pointing finger when drawing, an open hand to choose a piece, the hand on the round
  // button), and it stays with that hand while both fit, so it doesn't jump between them.
  const aimFor = want => {
    if (doorT && !ink.on) return doorT;
    let best = null, bs = -1;
    for (const t of tracks) { const sc = (want(t) ? 2 : 0) + (t.id === aimId ? 1 : 0); if (sc > bs) { best = t; bs = sc; } }
    return best;
  };
  if (!inside) aimId = null;
  if (zoom.isOpen() && !pulling && !bothFists) {   // the edit-piece menu (js/zoom.js) is open: an open palm chooses there and pointing the right index finger draws; the room stays still. Two fists together close it.
    const t = aimFor(t => isOpen(t) || drawPen(t)), c = t ? next.get(t.id) : null;
    if (t) aimId = t.id;
    zoom.hand(c ? { x: c.x * innerWidth, y: c.y * innerHeight, open: isOpen(t), pinch: drawPen(t) } : null);
    edgeSteer.x = edgeSteer.y = 0; pickTick(null, now); door.armed = false;
    if (pointerSource === 'hand') pointerNdc = null;
    prev = next; return;
  }
  if (inside && ink.on && tracks[0]) {
    // drawing on a piece: point the right index finger to draw, open the hand to move without drawing
    const aim = aimFor(drawPen); aimId = aim.id;
    const c = next.get(aim.id); cursor = c; edgeSteer.x = edgeSteer.y = 0;
    const pen = drawPen(aim);
    inkAt(c.x * innerWidth, c.y * innerHeight, pen && !door.over && !door.armed);
    mode = 'point'; hint = pen ? 'drawing · open your hand to stop' : 'point your right index finger to draw · hold your hand on the ✕ when done';
  } else if (inside && !pulling && !bothFists) {
    // inside: an open hand pans the camera like a joystick (see lookRate), and the hand is also the pointer:
    // the piece under it lights up, and closing your fist on it and holding it (CLICK_HOLD) opens it. Only an
    // open hand moves the camera, so the view holds still while you hold your fist. With a QR or photo open
    // the hand is a plain pointer (for the ✕).
    edgeSteer.x = edgeSteer.y = 0;
    if (tracks[0]) {
      const opened = focusOpen() || spot.v != null;
      // the glowing door (open palm on it, then a held fist steps out). An open hand on the door still turns the view
      // as usual (the door only notes the palm); once the fist closes on it the hand belongs to the door: no turning,
      // no choosing a piece, until the fist opens or leaves the door
      const doorHand = aimFor(t => userSide(t) === 'right');
      const onDoor = !opened && !!doorHand && doorGrip(doorHand, next.get(doorHand.id), now, isOpen, isFist);
      if (onDoor && grip.since) {
        for (const t of tracks) handOpen.set(t.id, !isFist(t));
        clickHold = null; pick.hold = 0; pickTick(null, now); chose = true;
        cursor = next.get(doorHand.id); aimId = doorHand.id; pointerSource = 'hand'; pointerNdc = null;
        mode = 'step'; hint = 'keep holding your fist to step out';
      } else {
      if (!opened) { palmOut.ready = false; palmOut.since = 0; }
      // grab and hold: any hand going from open to a fist, on a piece, starts a 1 s hold on that piece
      if (!opened) for (const t of tracks) {
        const f = isFist(t);
        if (f && handOpen.get(t.id) === true && !clickHold) {
          const v = voxelAt(next.get(t.id));
          if (v != null) { clickHold = { id: t.id, key: 'v' + v, since: now }; pick.key = clickHold.key; pick.v = v; pick.since = now - 600; pick.lost = 0; }
        }
        handOpen.set(t.id, !f);
      }
      for (const id of handOpen.keys()) if (!tracks.some(t => t.id === id)) handOpen.delete(id);
      const holder = clickHold && tracks.find(t => t.id === clickHold.id);
      if (clickHold && (!holder || !isFist(holder))) { clickHold = null; pick.hold = 0; }   // opened the hand (or lost it): cancelled
      // the pointer: the holding hand while it holds; else preferably the right hand
      const aim = clickHold ? holder : aimFor(t => userSide(t) === 'right');
      aimId = aim.id;
      const c = next.get(aim.id);
      if (opened) {
        cursor = c; pointerSource = 'hand'; pointerNdc = new THREE.Vector2(c.x * 2 - 1, -(c.y * 2 - 1)); pointerMoved = true;
        pickTick(null, now); chose = true; clickHold = null;
        // an open palm brings you out of the piece: once it is fully open, and only after your hand has been closed or
        // relaxed there (so the fist that opened it, opening again, doesn't close it at once), hold the palm open
        // for CONFIG.pieceLeaveSeconds
        let leaving = false;
        if (view.fz > 0.9 && !zoom.isOpen()) {
          if (!isOpen(aim)) { palmOut.ready = true; palmOut.since = 0; }
          else if (palmOut.ready) {
            if (!palmOut.since) palmOut.since = now;
            leaving = true;
            if (now - palmOut.since >= (CONFIG.pieceLeaveSeconds ?? 0.6) * 1000) {
              palmOut.ready = false; palmOut.since = 0;
              if (focusOpen()) closeFocus(); else if (spot.v != null) closeSpot();
            }
          }
        }
        mode = 'back'; hint = leaving ? 'keep your palm open to come out' : 'open your palm to come out';
      } else {
        // either hand moves the camera: open, it pans towards where it is (left of the middle keeps panning
        // left, and so on). Every open hand pushes by its own distance from the middle and the pushes add up:
        // two hands on one side pan faster (up to the top speed), hands on opposite sides work against each
        // other. Nothing switches between hands, so moving them in turn changes the panning smoothly.
        // panning waits out the settle-in pause, and stops while any hand is a fist (selecting a piece)
        let lookOk = true;
        if (now < lookGate.until) { lookOk = false; for (const t of tracks) { const p = next.get(t.id); lookGate.ref.set(t.id, { x: p.x, y: p.y }); } }
        else if (lookGate.needMove) {
          lookOk = false;
          for (const t of tracks) {
            const p = next.get(t.id), r = lookGate.ref.get(t.id);
            if (!r) lookGate.ref.set(t.id, { x: p.x, y: p.y });
            else if (Math.hypot(p.x - r.x, p.y - r.y) > LOOK_MOVE) { lookGate.needMove = false; lookOk = true; }
          }
        }
        const fistUp = tracks.some(isFist);
        let looker = null, sx = 0, sy = 0;
        for (const t of tracks) {
          if (!lookOk || fistUp || !isOpen(t) || t === holder) continue;
          const lc = next.get(t.id);
          sx += lookRate(lc.x - 0.5); sy += lookRate(lc.y - 0.5); looker = t;
        }
        if (looker) { edgeSteer.x = clamp(sx, -1, 1); edgeSteer.y = clamp(sy, -1, 1); view.vyaw = 0; }
        cursor = c; pointerSource = 'hand'; pointerNdc = new THREE.Vector2(c.x * 2 - 1, -(c.y * 2 - 1)); pointerMoved = true;   // aim: the piece under your hand
        const fist = isFist(aim);
        if (clickHold) {
          pick.hold = clamp((now - clickHold.since) / CLICK_HOLD, 0, 1);
          if (pick.hold >= 1) { clickHold = null; pick.hold = 0; pickFire(); }
        }
        pickTick(clickHold || pick.fired ? { voxel: pick.v, key: pick.key } : fist ? null : hover, now); chose = true;
        mode = fist || pick.key != null ? 'open' : 'look';
        hint = pick.fired ? '' : clickHold ? 'keep your fist closed' : !lookOk ? 'move a hand to look around' : edgeSteer.x || edgeSteer.y ? 'turning · bring your hand to the middle to stop'
          : pick.key != null ? 'make a fist and hold it to open it' : looker ? 'move an open hand away from the middle to look around' : 'open your hand to look around';
        if (onDoor && grip.armed && !pick.fired && !clickHold) hint = 'make a fist and hold it to step out';   // an open palm on the door
      }
      }   // end of: no fist held on the door
    }
  }
  // the round button (hidden) and the ✕: hold a hand on the ✕
  if (!chose) pickTick(null, now);
  doorGesture(doorC || cursor || (tracks.length === 1 ? next.get(tracks[0].id) : null), doorT ? isFist(doorT) : false, now);
  if (!cursor && pointerSource === 'hand') pointerNdc = null;
  prev = next;
  active = mode;
}
// D view: the active zone and every hand the camera sees. Green = main hand, blue = second hand,
// red = ignored, with why (too small, outside zone, same side, size differs, too far, not the locked hand).
function drawFilterDebug(W, H, dpr) {
  const f = handStats?.filter; if (!f) return;
  const { hands, zone, locked } = f.debug;
  const at = (cx, cy) => { const p = toScreen({ x: cx, y: cy }); return { x: p.x * W, y: p.y * H }; };
  const a = at(1 - zone.left, zone.top), b = at(1 - zone.right, zone.bottom);   // zone is given as seen on screen
  hctx.save();
  hctx.setLineDash([8 * dpr, 6 * dpr]); hctx.lineWidth = 1.5 * dpr; hctx.strokeStyle = 'rgba(120,255,190,0.7)';
  hctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); hctx.setLineDash([]);
  hctx.font = `500 ${11 * dpr}px 'Google Sans', system-ui, sans-serif`; hctx.textBaseline = 'top'; hctx.textAlign = 'left';
  hctx.fillStyle = 'rgba(120,255,190,0.9)';
  hctx.fillText(`active zone · ${hands.filter(h => h.status === 'main' || h.status === 'second').length} of ${hands.length} hands kept${locked ? ' · locked' : ''}`, a.x + 6 * dpr, a.y + 6 * dpr);
  const col = { main: '#5dffa0', second: '#6fc4ff' };
  for (const h of hands) {
    const p = at(h.x, h.y), r = Math.max(10 * dpr, h.size / (1 - 2 * M) * H * 0.9), c = col[h.status] || '#ff5d6c';
    hctx.beginPath(); hctx.arc(p.x, p.y, r, 0, 7); hctx.lineWidth = 2 * dpr; hctx.strokeStyle = c; hctx.stroke();
    hctx.fillStyle = c; hctx.textAlign = 'center';
    hctx.fillText(`${h.status}${h.side ? ' · ' + handSide(h.side) + ' hand' : ''} · ${h.size.toFixed(3)}`, p.x, p.y + r + 4 * dpr);
  }
  hctx.restore();
}
const CURSOR_R = { open: 26, mid: 18, small: 11 };   // the hand cursor's radius in px: open hand / relaxed or pinch / fist or pointing
const handR = new Map();   // each hand's cursor radius right now (it eases towards the gesture's size)
function drawHands(now) {
  const W = handCanvas.width, H = handCanvas.height, dpr = handDpr;
  if (drawHands.dirty) hctx.clearRect(0, 0, W, H);   // only wiped when something was drawn on it last time
  drawHands.dirty = false;
  if (!$('#debug').hidden) { drawFilterDebug(W, H, dpr); drawHands.dirty = true; }
  const G = onHands.G; if (!G || !tracks.length) return;
  drawHands.dirty = true;
  const spin = now / 1000;
  const pts = tracks.map(t => {
    const p = prev.get(t.id) || toScreen(t); return { t, x: p.x * W, y: p.y * H };
  });
  // the hand cursor: a glowing white circle, like a lit-up glass piece; big for an open hand, small for a fist or pointing,
  // in between otherwise. Its size eases to the new one when the gesture changes.
  const dt = Math.min(0.1, (now - (drawHands.last || now)) / 1000); drawHands.last = now;
  for (const id of handR.keys()) if (!pts.some(p => p.t.id === id)) handR.delete(id);
  for (const { t, x, y } of pts) {
    const small = t.gesture === G.FIST || t.gesture === G.THUMBS || t.gesture === G.POINT;
    const goal = (t.gesture === G.OPEN ? CURSOR_R.open : small ? CURSOR_R.small : CURSOR_R.mid) * dpr;
    const r = handR.has(t.id) ? handR.get(t.id) + (goal - handR.get(t.id)) * (1 - Math.exp(-dt * 12)) : goal;
    handR.set(t.id, r);
    hctx.save();
    // glowing like a lit-up glass piece: a wide warm halo (added onto what's behind, like light),
    // then a near-white core whose edge softens into the glow
    hctx.globalCompositeOperation = 'lighter';
    const halo = hctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6);
    halo.addColorStop(0, 'rgba(255, 236, 244, 0.55)'); halo.addColorStop(0.4, 'rgba(255, 190, 222, 0.22)'); halo.addColorStop(1, 'rgba(255, 150, 200, 0)');
    hctx.beginPath(); hctx.arc(x, y, r * 2.6, 0, Math.PI * 2); hctx.fillStyle = halo; hctx.fill();
    hctx.globalCompositeOperation = 'source-over';
    hctx.shadowColor = 'rgba(255, 240, 248, 0.95)'; hctx.shadowBlur = r * 0.8;
    const core = hctx.createRadialGradient(x, y, 0, x, y, r);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)'); core.addColorStop(0.7, 'rgba(255, 252, 254, 0.97)'); core.addColorStop(1, 'rgba(255, 228, 240, 0.75)');
    hctx.beginPath(); hctx.arc(x, y, r, 0, Math.PI * 2); hctx.fillStyle = core; hctx.fill();
    hctx.restore();
  }
  if (active === 'step' && pts.length >= 2) {
    const [a, b] = pts, n = Math.max(6, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (14 * dpr)));
    hctx.fillStyle = 'rgba(255,220,235,0.6)';
    for (let i = 1; i < n; i++) { hctx.beginPath(); hctx.arc(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, 2 * dpr, 0, 7); hctx.fill(); }
  }
  // under each hand: the gesture the camera sees it making
  const NAMES = { [G.OPEN]: 'Open hand', [G.FIST]: 'Fist', [G.THUMBS]: 'Fist', [G.POINT]: 'Pointing', [G.PINCH]: 'Pinch', [G.NONE]: 'Relaxed hand' };
  const fs = 12 * dpr, h = fs * 2;
  hctx.font = `500 ${fs}px 'Google Sans', system-ui, sans-serif`; hctx.textBaseline = 'middle'; hctx.textAlign = 'center';
  for (const { t, x, y } of pts) {
    const label = NAMES[t.gesture] || 'Hand';
    const w = hctx.measureText(label).width + fs * 1.4;
    const bx = clamp(x - w / 2, 8 * dpr, W - w - 8 * dpr), by = Math.min(H - h - 8 * dpr, y + 48 * dpr);
    hctx.fillStyle = 'rgba(30,14,22,0.72)'; hctx.beginPath(); hctx.roundRect(bx, by, w, h, h / 2); hctx.fill();
    hctx.strokeStyle = 'rgba(255,190,220,0.3)'; hctx.lineWidth = dpr; hctx.stroke();
    hctx.fillStyle = '#fbe9f0'; hctx.fillText(label, bx + w / 2, by + h / 2);
  }
}

// ---------- server ----------
function connect() {
  api.subscribe({
    onPiece: onNewPiece,
    onInfo: setPhoneUrl,
    onOnline: (ok, again) => { $('#offline').hidden = ok; if (ok && again) loadAll(); },
  });
}
let phoneUrl = '';
function setPhoneUrl(url) {
  phoneUrl = url;
  $('#url').textContent = url.replace(/^https?:\/\//, '');
  $('#qr').src = api.qr(url);
}

// ---------- test pieces (X / Shift+X) ----------
// Soft, photo-like little scenes of home (window light, a lamp, a sunset over roofs, a candle, a plant
// on the sill, fairy lights...), so the board looks the way it will with real photos.
const rnd = (a, b) => a + Math.random() * (b - a);
function homeScene(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), S = size, kind = (Math.random() * 7) | 0;
  const warm = rnd(15, 45), cool = rnd(200, 260);
  const grad = (stops, x0 = 0, y0 = 0, x1 = 0, y1 = S) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, col]) => g.addColorStop(p, col)); return g; };
  const glowAt = (cx, cy, r, col, a = 1) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); x.fillStyle = g; x.fillRect(0, 0, S, S); };
  const bokeh = (n, hue, sat = 90) => { for (let i = 0; i < n; i++) { x.globalAlpha = rnd(0.15, 0.55); x.fillStyle = `hsl(${hue + rnd(-15, 15)},${sat}%,${rnd(60, 80)}%)`; x.beginPath(); x.arc(rnd(0, S), rnd(0, S), rnd(S * 0.03, S * 0.09), 0, 7); x.fill(); } x.globalAlpha = 1; };
  if (kind === 0) {            // a lit window at dusk
    x.fillStyle = grad([[0, `hsl(${cool},35%,22%)`], [1, `hsl(${cool + 20},30%,12%)`]]); x.fillRect(0, 0, S, S);
    const wx = rnd(0.2, 0.35) * S, wy = rnd(0.15, 0.3) * S, ww = rnd(0.35, 0.5) * S, wh = rnd(0.4, 0.55) * S;
    glowAt(wx + ww / 2, wy + wh / 2, S * 0.6, `hsla(${warm},90%,60%,A)`, 0.5);
    x.fillStyle = grad([[0, `hsl(${warm + 10},95%,72%)`], [1, `hsl(${warm},90%,52%)`]], 0, wy, 0, wy + wh); x.fillRect(wx, wy, ww, wh);
    x.fillStyle = `hsl(${cool},25%,14%)`; x.fillRect(wx + ww / 2 - 3, wy, 6, wh); x.fillRect(wx, wy + wh / 2 - 3, ww, 6);
  } else if (kind === 1) {     // sunset over rooftops
    x.fillStyle = grad([[0, `hsl(${rnd(260, 290)},45%,35%)`], [0.55, `hsl(${rnd(330, 360)},75%,62%)`], [0.8, `hsl(${warm + 10},95%,65%)`]]); x.fillRect(0, 0, S, S);
    glowAt(rnd(0.3, 0.7) * S, S * 0.72, S * 0.25, 'hsla(45,100%,80%,A)', 0.9);
    x.fillStyle = `hsl(${cool + 40},30%,14%)`; x.beginPath(); x.moveTo(0, S);
    let px = 0; while (px < S) { const w = rnd(0.12, 0.25) * S, h = rnd(0.62, 0.8) * S; x.lineTo(px, h); x.lineTo(px + w / 2, h - rnd(0.05, 0.12) * S); x.lineTo(px + w, h); px += w; }
    x.lineTo(S, S); x.fill();
  } else if (kind === 2) {     // table lamp in a dim room
    x.fillStyle = grad([[0, `hsl(${warm},30%,14%)`], [1, `hsl(${warm - 10},35%,8%)`]]); x.fillRect(0, 0, S, S);
    const lx = rnd(0.35, 0.65) * S; glowAt(lx, S * 0.38, S * 0.7, `hsla(${warm + 8},95%,62%,A)`, 0.75);
    x.fillStyle = `hsl(${warm + 12},90%,78%)`; x.beginPath(); x.moveTo(lx - S * 0.14, S * 0.46); x.lineTo(lx - S * 0.07, S * 0.26); x.lineTo(lx + S * 0.07, S * 0.26); x.lineTo(lx + S * 0.14, S * 0.46); x.fill();
    x.fillStyle = `hsl(${warm},25%,10%)`; x.fillRect(lx - 3, S * 0.46, 6, S * 0.2); x.fillRect(0, S * 0.68, S, S * 0.32);
  } else if (kind === 3) {     // fairy lights bokeh
    x.fillStyle = grad([[0, `hsl(${rnd(280, 340)},35%,16%)`], [1, `hsl(${cool},30%,10%)`]]); x.fillRect(0, 0, S, S);
    bokeh(22, warm + 15); bokeh(8, rnd(320, 350), 80);
  } else if (kind === 4) {     // a plant on a sunny sill
    x.fillStyle = grad([[0, `hsl(${rnd(190, 210)},60%,78%)`], [1, `hsl(${warm + 20},70%,80%)`]]); x.fillRect(0, 0, S, S);
    glowAt(S * 0.7, S * 0.2, S * 0.5, 'hsla(50,100%,92%,A)', 0.9);
    x.fillStyle = `hsl(${warm},45%,45%)`; x.fillRect(S * 0.36, S * 0.66, S * 0.28, S * 0.2); x.fillStyle = `hsl(30,25%,60%)`; x.fillRect(0, S * 0.84, S, S * 0.16);
    x.strokeStyle = `hsl(${rnd(110, 140)},45%,32%)`; x.lineWidth = S * 0.035; x.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + rnd(-0.9, 0.9); x.beginPath(); x.moveTo(S / 2, S * 0.66); x.quadraticCurveTo(S / 2 + Math.cos(a) * S * 0.15, S * 0.5, S / 2 + Math.cos(a) * S * 0.32, S * 0.66 + Math.sin(a) * S * 0.45); x.stroke(); }
  } else if (kind === 5) {     // candle and warm dark
    x.fillStyle = `hsl(${warm - 5},40%,7%)`; x.fillRect(0, 0, S, S);
    const cx = rnd(0.4, 0.6) * S; glowAt(cx, S * 0.42, S * 0.55, `hsla(${warm + 10},100%,58%,A)`, 0.8);
    x.fillStyle = `hsl(40,40%,85%)`; x.fillRect(cx - S * 0.07, S * 0.5, S * 0.14, S * 0.35);
    glowAt(cx, S * 0.44, S * 0.06, 'hsla(48,100%,90%,A)', 1);
  } else {                     // sea / sky through a window
    x.fillStyle = grad([[0, `hsl(${cool - 10},55%,70%)`], [0.55, `hsl(${cool - 20},50%,85%)`], [0.56, `hsl(${cool},45%,45%)`], [1, `hsl(${cool + 10},40%,30%)`]]); x.fillRect(0, 0, S, S);
    glowAt(rnd(0.2, 0.8) * S, S * 0.4, S * 0.3, 'hsla(45,100%,95%,A)', 0.8);
    x.fillStyle = `hsl(${warm},25%,92%)`; x.fillRect(0, 0, S * 0.08, S); x.fillRect(S * 0.92, 0, S * 0.08, S);
  }
  // camera softness and grain
  const o = document.createElement('canvas'); o.width = o.height = S; const ox = o.getContext('2d');
  ox.filter = `blur(${S * 0.008}px) saturate(1.1) brightness(1.12)`; ox.drawImage(c, 0, 0);
  const img = ox.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ox.putImageData(img, 0, 0);
  return o;
}
function addDemoPieces(n) {
  const t = clock();
  for (let i = 0; i < n; i++) {
    let slot = 0; while (pieces.has(slot)) slot++;
    addPiece({ id: 'demo' + slot, slot, demo: true, topic: TOPICS[(Math.random() * TOPICS.length) | 0].id }, homeScene(), t + i * 0.015);
  }
}

// ---------- start ----------
// Without the server (the shareable preview) the board fills itself with test photos and the
// hints describe the mouse instead of hands.
let preview = false;
try { setPhoneUrl((await api.info()).phoneUrl); } catch { preview = true; }
if (preview || new URLSearchParams(location.search).has('preview')) {
  preview = true;
  document.body.classList.add('preview');
  $('#qr').src = 'img/qr-preview.svg'; $('#url').textContent = 'preview · the board shows the real code';
  addDemoPieces(110);
} else {
  await loadAll();
  connect();
  initHands();
}
requestAnimationFrame(frame);
window.house = { sound, get handStats() { return handStats; }, set handStats(v) { handStats = v; }, zoom, intro, pick, door, beginHouse, scatterHouse, spot, openSpot, ink, startDrawing, finishDrawing, inkAt, pushAt, H, vel, view, pieces, addDemoPieces, uniforms, flyers, camera, F, onHands: (...a) => onHands(...a), openFocus, count: N };
