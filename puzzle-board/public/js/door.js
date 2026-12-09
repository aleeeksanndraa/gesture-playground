// Trove · the glowing door. It fills the gap in the front wall of the house (2 pieces wide, 4 high) with one tall glass
// stamp piece: the same notched outline, bevel and thickness as the pieces around it, lit from inside: near-white in
// the middle, soft pink at the edges, a faint rainbow sheen, a soft bloom around it and a slow breath.
// On it: a pale-pink glass circle where an open palm closes into a fist and opens again, and the words under it.
// It works both ways: from inside the house the same door, circle and words show on its inner face (with a still fist).
// The circle and words turn with the house and fade as the door turns away from you. Every number you might tweak is in js/config.js (the "door" settings).
import * as THREE from './three.module.min.js';
import { puzzleGeometry } from './glass.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// world: the house's group. z: where the front wall is. P: one grid step. face: a piece's flat front (house.js FACE). fitOut / fitIn: how big a piece
// is drawn outside / inside (house.js FIT_OUT / FIT_IN). glowTex: a soft round texture for the bloom.
export function createDoor({ world, CONFIG, P, face, fitOut, fitIn, glowTex, z }) {
  const C = (k, d) => CONFIG[k] ?? d;
  const COLS = 2, ROWS = 4, DEPTH = 0.035;
  const W = COLS * P, H = ROWS * P;
  const centre = new THREE.Vector3(0, H / 2, z);   // the middle of the gap in the front wall (z: house.js D / 2)

  // the rig follows the house: outside it is drawn a bit bigger around (0, 2.2, 0) and floats above the floor
  const rig = new THREE.Group(); world.add(rig);
  const mrig = new THREE.Group(); world.add(mrig);   // its reflection in the floor

  // ---- the door piece ----
  const geo = puzzleGeometry(face, DEPTH, COLS, ROWS);
  const uni = {
    uTime: { value: 0 }, uTurn: { value: 0 }, uHalf: { value: new THREE.Vector2(W / 2, H / 2) },
    uCore: { value: new THREE.Color(C('doorCoreColour', '#fff6f8')) }, uEdge: { value: new THREE.Color(C('doorEdgeColour', '#ffb0cc')) },
    uGlow: { value: 1 }, uSheen: { value: C('doorSheen', 0.35) }, uOpacity: { value: 0 }, uMirror: { value: 0 },
  };
  const vert = `varying vec3 vL, vW, vN; varying float vEdge;
    void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      vEdge = 1.0 - abs(normal.z); gl_Position = projectionMatrix * viewMatrix * w; }`;
  const frag = `uniform float uTime, uTurn, uGlow, uSheen, uOpacity, uMirror; uniform vec2 uHalf; uniform vec3 uCore, uEdge;
    varying vec3 vL, vW, vN; varying float vEdge;
    void main(){
      vec2 d = vL.xy / uHalf;                                            // -1 .. 1 across the door
      float t = clamp(0.55 * length(d * vec2(1.0, 0.9)) + 0.45 * max(abs(d.x), abs(d.y)), 0.0, 1.0);
      vec3 col = mix(uCore, uEdge, smoothstep(0.1, 1.0, t));            // near-white in the middle, pink at the edges
      float core = 0.6 + 0.22 * (1.0 - smoothstep(0.0, 0.75, t));         // and brightest right in the middle (kept below the bloom's
                                                                         // blow-out level, so the icon and words stay readable)
      vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
      float fres = pow(1.0 - abs(dot(N, V)), 2.0);
      // a faint rainbow sheen that slides slowly and shifts as the house turns
      float h = d.x * 0.35 - d.y * 0.25 + fres * 0.8 + uTime * 0.025 + uTurn * 0.2;
      vec3 iri = 0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.67)));
      col += (iri - 0.5) * uSheen * (0.35 + 0.65 * fres);
      col += uEdge * vEdge * 0.35;                                       // the bevel catches a little more light
      col *= core * uGlow;
      float a = mix(0.96, 0.82, smoothstep(0.3, 1.0, t)) * uOpacity;
      if (uMirror > 0.5) { col *= 0.45 * exp(vW.y * 0.7); }               // the reflection: dimmer, fading down into the floor
      gl_FragColor = vec4(col * a, a);
    }`;
  const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: uni, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const door = new THREE.Mesh(geo, mat); door.renderOrder = 7; rig.add(door);   // drawn after the house's lamp glow, so that glow doesn't wash it out
  const muni = { ...uni, uMirror: { value: 1 }, uOpacity: { value: 0 } };
  const mdoor = new THREE.Mesh(geo, mat.clone()); mdoor.material.uniforms = muni; mdoor.renderOrder = 1; mrig.add(mdoor);

  // ---- the bloom: a soft pink light around the door ----
  const bloom = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(C('doorEdgeColour', '#ffb0cc')),
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  bloom.renderOrder = 5; rig.add(bloom);   // behind the door: it shows only around its edges

  // ---- the circle, the hand and the words ----
  // They are a page element (#doorSign in house.html) laid over the 3D picture and bent every frame so it sits exactly
  // on the door's front, turning with it. Drawn in the 3D scene they would be washed out by the bloom; this way they stay sharp.
  const anchorOut = new THREE.Object3D(); rig.add(anchorOut);   // the door's front face, where the sign sits seen from outside
  const anchorIn = new THREE.Object3D(); anchorIn.rotation.y = Math.PI; rig.add(anchorIn);   // its inner face, turned to face into the room
  let anchor = anchorOut, side = 'out';   // the face the sign is on right now
  const sign = document.getElementById('doorSign'), palm = sign?.querySelector('.i-palm'), fist = sign?.querySelector('.i-fist');
  if (sign) {
    sign.querySelector('.door-sign-text').innerHTML = String(C('doorText', 'Make a fist &\nhold to open.'))
      .split('\n').map(l => l.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('<br>');
    sign.style.setProperty('--door-ink', C('doorTextColour', '#e0619e'));
    sign.style.setProperty('--door-circle', C('doorCircleColour', 'rgba(255, 196, 220, 0.9)'));
    sign.style.setProperty('--door-icon-y', C('doorIconHeight', 0.36));
    sign.style.setProperty('--door-icon-r', C('doorIconCircle', 0.3));
    sign.style.setProperty('--door-text-size', C('doorTextSize', 0.095));
  }
  const times = { palm: 0.8, close: 0.5, fist: 0.8, open: 0.5, ...(CONFIG.doorIconTimes || {}) };
  const cycle = times.palm + times.close + times.fist + times.open;
  // grip: what a hand on the door is doing (set by house.js through setGrip): armed = an open palm is on the door,
  // p = how far a held fist has got (0 .. 1; 1 opens the door)
  const grip = { armed: false, p: 0, show: 0 };
  function setGrip(armed, p) {
    grip.armed = armed; grip.p = p;
    if (!sign) return;
    sign.classList.toggle('armed', armed);
    sign.style.setProperty('--p', p.toFixed(3));
  }
  function animateHand(t) {
    // 0 = open palm, 1 = fist, with smooth crossfades in between; the palm shrinks a little as it closes.
    // With a palm on the door it eases over to the fist (what to do next) and stays there.
    // Inside the house (doorIconAnimateInside false) the circle simply shows the fist, still.
    grip.show += ((grip.armed || (side === 'in' && !C('doorIconAnimateInside', false)) ? 1 : 0) - grip.show) * 0.2;
    if (side === 'in' && !C('doorIconAnimateInside', false)) grip.show = 1;
    let u = t % cycle, f;
    if (u < times.palm) f = 0;
    else if ((u -= times.palm) < times.close) f = smooth(0, 1, u / times.close);
    else if ((u -= times.close) < times.fist) f = 1;
    else f = 1 - smooth(0, 1, (u - times.fist) / times.open);
    f += (1 - f) * grip.show;
    palm.style.opacity = 1 - f; palm.style.transform = `scale(${1 - 0.08 * f})`;
    fist.style.opacity = f; fist.style.transform = `scale(${0.92 + 0.08 * f})`;
  }
  // bends the sign (a box of bw × bh page pixels) so its four corners land on the four given screen points
  const BOX = { w: sign?.offsetWidth || 300, h: sign?.offsetHeight || 600 };   // the sign's own size (house.css .door-sign)
  function placeSign(q) {
    const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3];
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
    const g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    const m = [a / BOX.w, d / BOX.w, 0, g / BOX.w, b / BOX.h, e / BOX.h, 0, h / BOX.h, 0, 0, 1, 0, x0, y0, 0, 1];
    sign.style.transform = `matrix3d(${m.map(v => +v.toFixed(6)).join(',')})`;
  }
  const corners = [new THREE.Vector3(-W / 2, H / 2, 0), new THREE.Vector3(W / 2, H / 2, 0), new THREE.Vector3(W / 2, -H / 2, 0), new THREE.Vector3(-W / 2, -H / 2, 0)];
  const _p = new THREE.Vector3();
  function project(camera) {   // the four corners on screen, or null if any is behind the camera
    const q = [];
    for (const c of corners) {
      _p.copy(c).applyMatrix4(anchor.matrixWorld);
      if (_p.clone().applyMatrix4(camera.matrixWorldInverse).z > -0.05) return null;
      _p.project(camera); q.push([(_p.x + 1) / 2 * innerWidth, (1 - _p.y) / 2 * innerHeight]);
    }
    return q;
  }

  const _cam = new THREE.Vector3(), _at = new THREE.Vector3();
  // s: how the house is drawn now (see house.js frame): scatter 1 outside .. 0 inside, settle 0 .. 1, lift (floating above
  // the floor), inside (0 out .. 1 in, eased), gather (0 on the start screen .. 1 once the house has formed), turn (hue shift),
  // focus (0 .. 1 while a piece is opened and the camera is at it)
  function update(t, s, camera) {
    // place it exactly like the pieces: outside the house opens up around (0, 2.2, 0) by 24 % and floats
    const k = 1 + 0.24 * s.scatter;
    rig.scale.setScalar(k); rig.position.set(0, 2.2 * (1 - k) + s.lift, 0);
    mrig.scale.set(k, -k, k); mrig.position.set(0, -(2.2 * (1 - k) + s.lift), 0);
    // the piece itself is drawn as big as its neighbours are (with the same gap around it)
    const fit = (fitOut + (fitIn - fitOut) * s.settle) * (1 - 0.2 * s.scatter);
    const sx = (COLS - (1 - fit)) / COLS, sy = (ROWS - (1 - fit)) / ROWS;
    for (const m of [door, mdoor]) { m.position.copy(centre); m.scale.set(sx, sy, 1); }
    anchorOut.position.set(centre.x, centre.y, centre.z + DEPTH / 2); anchorOut.scale.setScalar(Math.min(sx, sy));
    anchorIn.position.set(centre.x, centre.y, centre.z - DEPTH / 2); anchorIn.scale.setScalar(Math.min(sx, sy));
    const inRoom = s.inside > 0.5;
    bloom.position.set(centre.x, centre.y, centre.z + (inRoom ? -0.05 : 0.05));

    // the slow breath
    const breath = Math.sin(t * Math.PI * 2 / C('doorBreathSeconds', 4.5));
    const glow = C('doorGlow', 1) * (1 + C('doorBreathAmount', 0.12) * breath) * (1 + 0.25 * grip.p);   // and it brightens as a fist is held on it
    uni.uTime.value = t; uni.uTurn.value = s.turn; uni.uGlow.value = glow;
    // seen only once the house has formed. It works both ways: it fades away while the camera passes through it (stepping
    // in or out) and is back once you are through, outside or inside. Inside it fades with the room when a piece is opened.
    const through = Math.max(1 - smooth(0.55, 0.8, s.inside), smooth(0.93, 0.99, s.inside));
    const show = smooth(0.7, 1, s.gather) * through * (1 - (s.focus || 0) * smooth(0.5, 1, s.inside));
    const refl = C('floorReflection', 1), reflIn = C('floorReflectionInside', refl);
    uni.uOpacity.value = show; muni.uOpacity.value = show * (refl + (reflIn - refl) * s.inside);
    door.visible = mdoor.visible = show > 0.002;
    const bs = C('doorBloomSize', 1);
    bloom.scale.set(W * 2.2 * bs * (1 + 0.04 * breath), H * 1.45 * bs * (1 + 0.04 * breath), 1);
    bloom.material.opacity = C('doorBloomStrength', 0.3) * glow * show;
    bloom.visible = show > 0.002;

    // the circle and words: on the face towards you (outside: the front, inside: the inner face), only while it faces you
    side = inRoom ? 'in' : 'out'; anchor = inRoom ? anchorIn : anchorOut;
    if (sign) sign.classList.toggle('inside', inRoom);
    rig.updateMatrixWorld(true); camera.updateMatrixWorld();
    // where the door is on screen (for the open-palm-then-fist gesture in house.js): null when it can't be used
    // (while the camera is on its way through, or a piece is open)
    const usable = inRoom ? s.inside > 0.97 && (s.focus || 0) < 0.05 : s.inside < 0.05;
    const dq = show > 0.5 && usable ? project(camera) : null;
    api.rect = dq ? { left: Math.min(...dq.map(p => p[0])), right: Math.max(...dq.map(p => p[0])), top: Math.min(...dq.map(p => p[1])), bottom: Math.max(...dq.map(p => p[1])) } : null;
    if (!sign) return;
    camera.getWorldPosition(_cam); anchor.getWorldPosition(_at);
    const facing = _cam.sub(_at).normalize().z * (inRoom ? -1 : 1);   // 1 = the face is turned straight at you
    let lo = smooth(C('doorLabelFadeFrom', 0.35), C('doorLabelFadeTo', 0.75), facing) * show
      * (inRoom ? smooth(0.95, 0.99, s.inside) : 1 - smooth(0.05, 0.4, s.inside));
    const q = lo > 0.01 ? dq || project(camera) : null;
    if (!q) lo = 0;
    sign.style.opacity = lo.toFixed(3); sign.style.visibility = lo > 0.01 ? 'visible' : 'hidden';
    if (q) { placeSign(q); animateHand(t); }
  }
  const api = { update, setGrip, mesh: door, rect: null };
  return api;
}
