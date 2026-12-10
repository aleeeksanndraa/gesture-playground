// Trove · the glowing door. It fills the gap in the front wall of the house (2 pieces wide, 4 high) with one tall glass
// stamp piece: the same notched outline, bevel, thickness and glass as the pieces around it, with a gentle milky light
// inside, a slow breath, a soft bloom around it and a soft rainbow glare drifting across it.
// On it: a pale-pink glass circle with a fist icon, and the words under it.
// It works both ways: from inside the house the same door, circle and words show on its inner face.
// The circle and words turn with the house and fade as the door turns away from you. Every number you might tweak is in js/config.js (the "door" settings).
import * as THREE from './three.module.min.js';
import { puzzleGeometry, GLASS_PALETTE } from './glass.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// world: the house's group. z: where the front wall is. P: one grid step. face: a piece's flat front (house.js FACE). fitOut / fitIn: how big a piece
// is drawn outside / inside (house.js FIT_OUT / FIT_IN). glowTex: a soft round texture for the bloom.
// house: the house's glass uniforms (lamp, firelight, inside), shared so the door's glass is lit like the pieces.
export function createDoor({ world, CONFIG, P, face, fitOut, fitIn, glowTex, z, house }) {
  const C = (k, d) => CONFIG[k] ?? d;
  const COLS = 2, ROWS = 4, DEPTH = 0.035;
  const W = COLS * P, H = ROWS * P;
  const centre = new THREE.Vector3(0, H / 2, z);   // the middle of the gap in the front wall (z: house.js D / 2)

  // the rig follows the house: outside it is drawn a bit bigger around (0, 2.2, 0) and floats above the floor
  const rig = new THREE.Group(); world.add(rig);
  const mrig = new THREE.Group(); world.add(mrig);   // its reflection in the floor

  // ---- the door piece ----
  // Its glass is the pieces' own: the same recipe as an empty piece in glass.js (iridescent colour from the shared
  // palette, the sliding film and glint, bright rims on the bevel and at glancing angles, see-through), lit by the same
  // lamp and firelight (the house's own uniforms, so it changes with the room exactly as the pieces do).
  // On top of that: a gentle milky light inside (doorInnerLight, breathing), and a soft rainbow glare that drifts slowly
  // across it (doorGlare…), kept faint behind the circle and the words so they stay readable.
  const geo = puzzleGeometry(face, DEPTH, COLS, ROWS);
  const uni = {
    uTime: { value: 0 }, uTurn: { value: 0 }, uHalf: { value: new THREE.Vector2(W / 2, H / 2) },
    uInside: house.uInside, uLight: house.uLight, uHearth: house.uHearth, uFlick: house.uFlick,   // shared with the pieces
    uCore: { value: new THREE.Color(C('doorCoreColour', '#fff6f8')) }, uEdge: { value: new THREE.Color(C('doorEdgeColour', '#ffb0cc')) },
    uGlow: { value: 1 }, uInner: { value: C('doorInnerLight', 0.3) }, uSheen: { value: C('doorSheen', 0.35) }, uOpacity: { value: 0 }, uMirror: { value: 0 },
    uGlare: { value: C('doorGlare', 0.45) }, uGlarePos: { value: 0 }, uGlareWidth: { value: C('doorGlareWidth', 0.32) },
    uShield: { value: new THREE.Vector4(0, 0.1, 0.7, 0.55) }, uShieldK: { value: C('doorGlareShield', 0.85) },
  };
  const vert = `varying vec3 vL, vW, vN; varying float vEdge;
    void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      vEdge = 1.0 - abs(normal.z); gl_Position = projectionMatrix * viewMatrix * w; }`;
  const frag = `uniform float uTime, uTurn, uGlow, uInner, uSheen, uOpacity, uMirror, uInside, uFlick, uGlare, uGlarePos, uGlareWidth, uShieldK;
    uniform vec2 uHalf; uniform vec3 uCore, uEdge, uLight, uHearth; uniform vec4 uShield;
    varying vec3 vL, vW, vN; varying float vEdge;
    ${GLASS_PALETTE}
    void main(){
      vec2 d = vL.xy / uHalf;                                            // -1 .. 1 across the door
      vec2 vUv = (d * 0.5 + 0.5) * vec2(1.0, 2.0);                       // like a piece's own 0 .. 1, two pieces tall per width
      vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
      // ── the pieces' glass (glass.js glassFrag, an empty piece outside or inside) ──
      float ndv = abs(dot(N, V)), fres = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.5);
      vec3 q = vW * 0.3;
      float field = sin(q.x * 1.3 + uTurn * 2.2 + uTime * 0.06) + sin(q.y * 1.6 - q.z * 0.9 + uTurn * 1.4) + sin((q.x + q.z) * 0.9 - uTime * 0.05) * 0.8;
      float h = field * 0.2 + ndv * 0.35 + 0.04 + uTurn * 0.25;
      vec3 iri = pal(h);
      float lamp = 0.6 + 0.45 * exp(-length(vW - uLight) * 0.3);
      vec3 col = iri * mix(0.75, 0.22, uInside);
      float alpha = mix(0.11, 0.03, uInside);
      float flame = 0.92 + 0.08 * sin(uTime * 1.9 - vW.y * 1.6 + 4.5) * sin(uTime * 1.2 - vW.y * 1.1 + vW.x * 0.6 + 1.5);
      float shimmer = (0.9 + 0.1 * sin(uTime * 1.3 + 10.0 + dot(vW, vec3(1.3, 0.7, 1.1)))) * flame * uFlick;
      col *= lamp * shimmer;
      vec3 film = pal(h * 1.6 + vUv.x * 1.1 - vUv.y * 0.8 + ndv * 1.2 + uTime * 0.03);
      col = mix(col, col * 0.55 + film * 0.6 * lamp, 0.5);
      float glint = pow(clamp(sin((vUv.x + vUv.y) * 3.0 - uTime * 0.5 + 3.0) * 0.5 + 0.5, 0.0, 1.0), 14.0);
      col += film * glint * 0.3;
      float th = vUv.x * 1.7 + vUv.y * 2.3 + sin(vUv.y * 5.0 + uTime * 0.35 + 3.0) * 0.35 + ndv * 1.5 + uTime * 0.05;
      vec3 bub = 0.5 + 0.5 * cos(6.2832 * (th + vec3(0.0, 0.33, 0.67)));
      col = mix(col, col * 0.78 + bub * 0.3 * lamp, 0.5 * uInside);
      col += bub * (fres * 0.5 + vEdge * 0.35) * 0.45 * uInside;
      col *= mix(vec3(1.0), vec3(0.95, 0.74, 0.58), uInside);
      col += vec3(1.0, 0.45, 0.14) * exp(-length(vW - uHearth) * 0.75) * 0.38 * 0.5 * uFlick * uInside;
      vec3 rim = pal(h + 0.3) * (fres * 0.45 + vEdge * 0.45) * lamp * mix(1.0, 0.35, uInside);
      col += rim; alpha = max(alpha, (vEdge * 0.3 + fres * 0.15) * mix(1.0, 0.35, uInside));
      // ── the door's own light: a gentle milky glow from inside, brightest in the middle, breathing (uGlow) ──
      float t = clamp(0.55 * length(d * vec2(1.0, 0.9)) + 0.45 * max(abs(d.x), abs(d.y)), 0.0, 1.0);
      float inner = uInner * uGlow * (1.0 - smoothstep(0.05, 1.0, t) * 0.55);
      vec3 light = mix(uCore, uEdge, smoothstep(0.1, 1.0, t));
      vec3 iriS = 0.5 + 0.5 * cos(6.2832 * (d.x * 0.35 - d.y * 0.25 + fres * 0.8 + uTime * 0.025 + uTurn * 0.2 + vec3(0.0, 0.33, 0.67)));
      light += (iriS - 0.5) * uSheen * 0.6;                               // a faint rainbow in that light too
      col = col + light * inner * 0.85;
      alpha = max(alpha, inner * 0.82);
      // ── the rainbow glare: a soft diagonal band of iridescent light drifting slowly across the door ──
      float along = d.x * 0.62 + d.y * 0.42;                              // across the diagonal
      float band = exp(-pow((along - uGlarePos) / uGlareWidth, 2.0)) + 0.45 * exp(-pow((along - uGlarePos + uGlareWidth * 2.4) / (uGlareWidth * 0.45), 2.0));
      vec3 glareCol = pal(d.y * 0.55 - d.x * 0.3 + uTime * 0.04) * 0.7 + 0.45;   // pastel rainbow, along the band
      // behind the circle and the words (uShield: centre x, y, half width, half height on the door) the glare fades
      vec2 sd = abs(d - uShield.xy) - uShield.zw;
      float shield = 1.0 - smoothstep(-0.12, 0.18, max(sd.x, sd.y));
      float g = band * uGlare * (1.0 - uShieldK * shield) * mix(1.0, 0.55, uInside);
      col += glareCol * g * 0.8; alpha = max(alpha, g * 0.55);
      col *= mix(1.0, 0.9, uInside);
      if (uMirror > 0.5) { col *= 0.45 * exp(vW.y * 0.7); }               // the reflection: dimmer, fading down into the floor
      alpha *= uOpacity;
      gl_FragColor = vec4(col * alpha, alpha);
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
  let anchor = anchorOut;   // the face the sign is on right now
  const sign = document.getElementById('doorSign');
  {   // where the circle and words sit on the door (from the door… settings), so the glare can stay faint behind them
    const iy = C('doorIconHeight', 0.36), ir = C('doorIconCircle', 0.3), ts = C('doorTextSize', 0.095);
    const top = iy * 600 - ir * 300 - 20, bottom = iy * 600 + ir * 300 + ts * 300 * (0.55 + 2 * 1.25) + 20;   // in the 300 × 600 layout
    const y0 = 1 - 2 * top / 600, y1 = 1 - 2 * bottom / 600;
    uni.uShield.value.set(0, (y0 + y1) / 2, Math.min(0.95, ir * 2 + 0.12), (y0 - y1) / 2);
  }
  if (sign) {
    sign.querySelector('.door-sign-text').innerHTML = String(C('doorText', 'Make a fist &\nhold to open.'))
      .split('\n').map(l => l.replace(/&/g, '&amp;').replace(/</g, '&lt;')).join('<br>');
    sign.style.setProperty('--door-ink', C('doorTextColour', '#b02d68'));
    sign.style.setProperty('--door-circle', C('doorCircleColour', 'rgba(255, 196, 220, 0.9)'));
    sign.style.setProperty('--door-icon-y', C('doorIconHeight', 0.36));
    sign.style.setProperty('--door-icon-r', C('doorIconCircle', 0.3));
    sign.style.setProperty('--door-text-size', C('doorTextSize', 0.095));
    sign.style.setProperty('--door-backing', C('doorBacking', 0.78));
    sign.style.setProperty('--door-backing-blur', C('doorBackingBlur', 6) + 'px');
  }
  // grip: what a hand on the door is doing (set by house.js through setGrip): armed = an open palm is on the door,
  // p = how far a held fist has got (0 .. 1; 1 opens the door)
  const grip = { armed: false, p: 0 };
  function setGrip(armed, p) {
    grip.armed = armed; grip.p = p;
    if (!sign) return;
    sign.classList.toggle('armed', armed);
    sign.style.setProperty('--p', p.toFixed(3));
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
    // how much the sign is shrunk on screen (its area on screen vs its 300 × 600 layout), so the hand's lines can stay
    // the same thickness in pixels as on the start screen (css/house.css, .hand-glyph)
    const area = Math.abs((x0 * y1 - x1 * y0) + (x1 * y2 - x2 * y1) + (x2 * y3 - x3 * y2) + (x3 * y0 - x0 * y3)) / 2;
    sign.style.setProperty('--sign-scale', Math.max(0.05, Math.sqrt(area / (BOX.w * BOX.h))).toFixed(4));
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
    // the glare drifts across the door from one corner to the other, then waits off the door before the next pass
    const gp = (t % C('doorGlareSeconds', 11)) / C('doorGlareSeconds', 11);
    uni.uGlarePos.value = -1.6 + 3.2 * gp;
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
    anchor = inRoom ? anchorIn : anchorOut;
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
    if (q) placeSign(q);
  }
  const api = { update, setGrip, mesh: door, rect: null };
  return api;
}
