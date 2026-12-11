// Trove · the glass piece, shared by the house (js/house.js) and the phone page (js/phone.js), so the two always
// look the same: the stamp outline with its tabs and notches, the 3D piece (thickness, bevel), the glass shader
// (iridescent colour, film, glint, rim, firelight, the photo inside) and the glow on top (bloom, colour finish).
// Change the piece here and both pages change with it.
import * as THREE from './three.module.min.js';

// The square glass STAMP shape instead of the jigsaw.
// A square body with sharp corners; half-ellipse tabs stick out and half-ellipse notches cut in, four
// per edge. Measured on a reference stamp image as fractions of the body width (traced from it too: same
// to within 0.002). Each tab faces a notch on the neighbouring piece; inside the house they sit right in it.
export const STAMP = {
  tab: { hw: 0.046, h: 0.039 },          // tab: half-width, height
  notch: { hw: 0.046, h: 0.039 },        // notch: half-width, depth (as wide as the tab, so a tab fits right in)
  at: [0.128, 0.377, 0.622, 0.870],      // centres along each edge, from the start of that edge
  // reading order on the reference: top and right edges start with a notch, bottom and left with a tab
  top: 'NTNT', right: 'NTNT', bottom: 'TNTN', left: 'TNTN',
};
// The outline (counter-clockwise, y up) for a body of the given width, centred on 0.
// cols × rows (optional, 1 × 1 for a normal piece): a bigger piece the size of that many pieces side by side, with
// every piece's tabs and notches repeated along its edges, so it fits its neighbours like they do (the house door: 2 × 4).
export function stampOutline(body, cols = 1, rows = 1) {
  const hx = body * cols / 2, hy = body * rows / 2, pts = [], seg = 10;
  // walk from a to b, `n` pieces long; `kinds`/`at` are as read on the reference, `rev` when walking against that order
  const edge = (ax, ay, bx, by, kinds, rev, n) => {
    const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, nx = dy, ny = -dx;   // outward normal of a CCW outline
    const feats = [];
    for (let m = 0; m < n; m++) STAMP.at.forEach((c, i) => { const u = (m + c) / n; feats.push({ c: rev ? 1 - u : u, k: kinds[i] }); });
    feats.sort((p, q) => p.c - q.c);
    pts.push(new THREE.Vector2(ax, ay));
    for (const { c, k } of feats) {
      const f = k === 'T' ? STAMP.tab : STAMP.notch, sgn = k === 'T' ? 1 : -1;
      for (let j = 0; j <= seg; j++) {
        const th = (j / seg) * Math.PI, along = c * L - f.hw * Math.cos(th) * body, out = sgn * f.h * Math.sin(th) * body;
        pts.push(new THREE.Vector2(ax + dx * along + nx * out, ay + dy * along + ny * out));
      }
    }
  };
  edge(-hx, -hy, hx, -hy, STAMP.bottom, false, cols);              // bottom, left → right
  edge(hx, -hy, hx, hy, STAMP.right, true, rows);                  // right, walked bottom → top
  edge(hx, hy, -hx, hy, STAMP.top, true, cols);                    // top, walked right → left
  edge(-hx, hy, -hx, -hy, STAMP.left, false, rows);                // left, top → bottom
  const clean = pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 1e-6), out = [];
  // extra points on the long straight stretches, just next to each tab, notch and corner, so the
  // bevel can be narrowed right at a tab or notch without tapering the whole straight edge
  clean.forEach((p, i) => {
    const q = clean[(i + 1) % clean.length], L = p.distanceTo(q), e = body * 0.04;   // just past the bevel width
    out.push(p);
    if (L > e * 3) { out.push(p.clone().lerp(q, e / L)); out.push(p.clone().lerp(q, 1 - e / L)); }
  });
  return out;
}
// One stamp piece. `size` is the flat front face, as before; the bevel runs from there out to the
// outline, so the piece is exactly as big as the old jigsaw piece (front face + bevel), with the same
// thickness, bevel width and bevel profile as three.js' ExtrudeGeometry gave it.
// Built by hand so the bevel can be narrowed ONLY where it would otherwise fold over itself: at the
// mouths of the small tabs and notches. Everywhere else it is exactly as wide as before.
// cols × rows (optional): one bigger piece, the size of that many pieces (see stampOutline); the bevel and thickness stay the same.
export function puzzleGeometry(size, depth, cols = 1, rows = 1) {
  const bev = size * 0.025, body = size + bev * 2, bt = depth * 0.5, SEG = 2;
  const C = stampOutline(body, cols, rows), n = C.length, V2 = THREE.Vector2;
  // inward miter direction at every outline point (unit offset of both neighbouring edges)
  const dir = C.map((p, i) => {
    const a = C[(i - 1 + n) % n], b = C[(i + 1) % n];
    const e1 = p.clone().sub(a).normalize(), e2 = b.clone().sub(p).normalize();
    const n1 = new V2(-e1.y, e1.x), n2 = new V2(-e2.y, e2.x), m = n1.clone().add(n2).normalize();
    return m.multiplyScalar(1 / Math.max(0.35, m.dot(n1)));
  });
  // how much of the bevel each point gets (1 = full width). Narrow it only where the edge of the flat
  // front face would fold over itself: an edge running backwards, or crossing a nearby edge.
  const k = new Array(n).fill(1), inset = i => C[i].clone().addScaledVector(dir[i], bev * k[i]);
  const cross = (p, q, r, t) => { const d = (q.x - p.x) * (t.y - r.y) - (q.y - p.y) * (t.x - r.x); if (Math.abs(d) < 1e-14) return false;
    const u = ((r.x - p.x) * (t.y - r.y) - (r.y - p.y) * (t.x - r.x)) / d, w = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d; return u > 0 && u < 1 && w > 0 && w < 1; };
  for (let pass = 0; pass < 80; pass++) {
    const shrink = new Set(), I = C.map((_, i) => inset(i));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (I[j].clone().sub(I[i]).dot(C[j].clone().sub(C[i])) <= 0) { shrink.add(i); shrink.add(j); continue; }
      for (let o = 2; o <= 12; o++) { const q = (i + o) % n, r = (q + 1) % n; if (r === i) break;
        if (cross(I[i], I[j], I[q], I[r])) { for (let m = j; m !== r; m = (m + 1) % n) shrink.add(m); break; } }   // the points between the two crossing edges
    }
    if (!shrink.size) break;
    for (const i of shrink) k[i] *= 0.9;
  }
  { // ease back to the full bevel within 4% of the piece width (measured along the outline), no further
    const e = body * 0.04, k0 = k.slice();
    for (let i = 0; i < n; i++) for (const step of [1, -1]) {
      let d = 0;
      for (let o = 1; o < n; o++) { const a = (i + step * (o - 1) + n) % n, b = (i + step * o + n) % n; d += C[a].distanceTo(C[b]); if (d >= e) break;
        k[i] = Math.min(k[i], k0[b] + (1 - k0[b]) * d / e); }
    }
  }
  // rings from the back cap to the front cap, with ExtrudeGeometry's bevel profile
  const rings = [];
  const ring = (t, front) => {
    const z = (depth / 2 + bt * Math.cos(t * Math.PI / 2)) * (front ? 1 : -1), off = Math.sin(t * Math.PI / 2) - 1;
    return C.map((p, i) => new THREE.Vector3(p.x + dir[i].x * bev * k[i] * -off, p.y + dir[i].y * bev * k[i] * -off, z));
  };
  for (let s2 = 0; s2 <= SEG; s2++) rings.push(ring(s2 / SEG, false));
  for (let s2 = SEG; s2 >= 0; s2--) rings.push(ring(s2 / SEG, true));
  const pos = [], tri = (a, b, c) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) {         // bevels and side walls, facing out
    const j = (i + 1) % n, A = rings[r], B = rings[r + 1];
    if (A[i].distanceTo(B[i]) + A[j].distanceTo(B[j]) < 1e-9) continue;
    tri(A[i], A[j], B[j]); tri(A[i], B[j], B[i]);
  }
  const back = rings[0], front = rings[rings.length - 1];
  const F2 = front.map(p => new V2(p.x, p.y));                                      // flat front and back faces,
  for (let [a, b, c] of THREE.ShapeUtils.triangulateShape(F2, [])) {                // cut from their own outline
    if ((F2[b].x - F2[a].x) * (F2[c].y - F2[a].y) - (F2[b].y - F2[a].y) * (F2[c].x - F2[a].x) < 0) [b, c] = [c, b];
    tri(front[a], front[b], front[c]); tri(back[a], back[c], back[b]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 2 ? [] : [v])), 2));
  g.computeVertexNormals();
  g.userData.outline = stampOutline(size, cols, rows);   // at front-face size, like the old outline (the hover line scales it up)
  g.userData.bevelKept = k;                  // 1 = full bevel; less only at the tab and notch mouths
  return g;
}

// The per-piece data the glass shader reads (one entry per piece: where it is, how it is turned, its photo …).
export function makeInstanced(base, n) {
  const g = new THREE.InstancedBufferGeometry().copy(base);
  const at = (name, size) => { const a = new Float32Array(n * size); g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size)); return a; };
  return { g, off: at('aOff', 3), quat: at('aQuat', 4), cell: at('aCell', 1).fill(-1), birth: at('aBirth', 1).fill(-100), seed: at('aSeed', 1), loose: at('aLoose', 1), fade: at('aFade', 1).fill(1), disp: at('aDisp', 3), fly: at('aFly', 3), home: at('aHome', 3), hq: at('aHq', 4) };
}

// The glass shader. The house drives its uniforms (time, inside, focus, photo …); the phone page sets them the
// way the house's edit-piece screen has them.
export const glassVert = `
attribute vec3 aOff, aDisp, aFly, aHome; attribute vec4 aQuat, aHq; attribute float aCell, aBirth, aSeed, aLoose, aFade;
uniform float uMirror, uTime, uSize, uLift, uScatter, uGather, uFocusId, uFocusFade, uSettle, uFitOut, uFitIn;
varying vec3 vW, vN, vPN; varying vec2 vUv; varying float vCell, vBirth, vSeed, vId, vEdge, vLoose, vFade, vFly, vPf, vGi;
vec3 rot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  // inside (uSettle 1) every piece slides back into its own place in the wall, flat, and holds perfectly still
  float free = 1.0 - uSettle;
  vec3 off = mix(aOff, aHome, uSettle); vec4 qq = normalize(mix(aQuat, aHq, uSettle));
  // loose pieces breathe and drift a little (outside only)
  float k = aLoose * aLoose;
  // the piece the camera has zoomed onto holds perfectly still (no spin, bob, breathing or push), so it
  // sits flat and exactly where the camera framed it; it eases back into motion as you zoom out
  float still = 1.0 - (abs(float(gl_InstanceID) - uFocusId) < 0.5 ? uFocusFade : 0.0);
  // the start: every piece floats loose across the room until a hand gathers them into the house
  float gi = clamp(uGather * 1.7 - aSeed * 0.7, 0.0, 1.0); gi = gi * gi * (3.0 - 2.0 * gi);
  vec3 bob = vec3(sin(uTime * 0.5 + aSeed * 40.0), sin(uTime * 0.7 + aSeed * 23.0), cos(uTime * 0.45 + aSeed * 31.0)) * (0.015 + k * 0.16) * still * free;
  // the house keeps coming apart and gathering again, in slow waves that roll up through it
  float wave = 0.5 + 0.5 * sin(uTime * 0.42 - off.y * 0.45 + aSeed * 1.2);
  float wave2 = 0.5 + 0.5 * sin(uTime * 0.17 + off.x * 0.25 + aSeed * 0.6);
  float br = (pow(clamp(wave, 0.0, 1.0), 4.0) * (0.3 + aLoose) + pow(clamp(wave2, 0.0, 1.0), 8.0) * 0.6) * uScatter * 0.35 * still * free;
  // pieces your hand (or the mouse) brushed past fly off and drift back (simulated on the CPU)
  vec3 push = aDisp * uScatter * still * free; float pf = length(push);
  float sp = (uTime * 0.25 + aSeed * 6.0) * k * step(0.78, aLoose) + br * (aSeed - 0.5) * 3.0 + pf * (aSeed - 0.5) * 2.2;
  sp += sin(uTime * 0.12 + aSeed * 9.0) * 0.18 * uScatter;   // a slow tumble of each piece outside
  sp *= still * free;
  vec3 lp = position * mix(uFitOut, uFitIn, uSettle) * mix(1.0, 0.8, uScatter);   // outside: smaller pieces, more air; inside: edge to edge
  lp.xz = mat2(cos(sp), -sin(sp), sin(sp), cos(sp)) * lp.xz;
  lp.yz = mat2(cos(br * aSeed), -sin(br * aSeed), sin(br * aSeed), cos(br * aSeed)) * lp.yz;
  vec3 outDir = normalize(off - vec3(0.0, 2.2, 0.0) + 1e-3);
  // outside the house loosens: it opens up and every piece wanders slowly on its own path
  vec3 home = off + (off - vec3(0.0, 2.2, 0.0)) * 0.24 * uScatter * still;
  vec3 wander = vec3(sin(uTime * 0.08 + aSeed * 17.0), sin(uTime * 0.07 + aSeed * 29.0) * 0.6, cos(uTime * 0.075 + aSeed * 11.0)) * 0.14 * uScatter * still * free;
  // a new piece arrives like a falling star: from far away, tumbling, then it settles into its place
  float age = uTime - aBirth, fl = age < 0.0 ? 0.0 : clamp(age / 2.6, 0.0, 1.0), ff = pow(1.0 - fl, 2.4) * step(0.0, aFly.y - 0.01);
  float fs = ff * (9.0 + aSeed * 6.0);
  lp.xy = mat2(cos(fs), -sin(fs), sin(fs), cos(fs)) * lp.xy;
  lp.yz = mat2(cos(fs * 0.7), -sin(fs * 0.7), sin(fs * 0.7), cos(fs * 0.7)) * lp.yz;
  float gs = (1.0 - gi) * (uTime * 0.35 + aSeed * 20.0);
  lp.xy = mat2(cos(gs), -sin(gs), sin(gs), cos(gs)) * lp.xy;
  lp.yz = mat2(cos(gs * 0.6), -sin(gs * 0.6), sin(gs * 0.6), cos(gs * 0.6)) * lp.yz;
  vFly = ff; vPf = pf; vGi = gi;
  vec3 p = rot(qq, lp) + home + wander + bob + (outDir * 1.0 + vec3(0.0, 0.45 + aSeed * 0.8, 0.0)) * br + push + aFly * ff;
  if (gi < 1.0) {
    vec3 sd = normalize(vec3(sin(aSeed * 91.7 + 1.3), sin(aSeed * 47.3 + 4.1) * 0.6, cos(aSeed * 63.1 + 2.7)) + 1e-3);
    vec3 far = vec3(0.0, 2.4, 0.0) + sd * (6.0 + fract(aSeed * 13.7) * 10.0)
             + vec3(sin(uTime * 0.11 + aSeed * 21.0), sin(uTime * 0.09 + aSeed * 33.0), cos(uTime * 0.1 + aSeed * 15.0)) * 0.9;
    p = mix(rot(qq, lp) + far + push, p, gi);
  }
  p.y += uLift;
  if (uMirror > 0.5) p.y = -p.y;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vec3 n = rot(qq, normal);
  if (uMirror > 0.5) n.y = -n.y;
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
  vec3 pn = rot(qq, vec3(0.0, 0.0, 1.0)); if (uMirror > 0.5) pn.y = -pn.y;
  vPN = normalize(mat3(modelMatrix) * pn);   // the way the piece's photo side faces
  vEdge = 1.0 - abs(normal.z);
  vUv = position.xy / uSize + 0.5; vCell = aCell; vBirth = aBirth; vSeed = aSeed; vId = float(gl_InstanceID); vLoose = aLoose; vFade = aFade;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
export const glassFrag = `
uniform float uTime, uTurn, uPer, uMirror, uReflect, uReflectIn, uInside, uHover, uHoverGlow, uGlowId, uFadeId, uFadeGlow, uFocusId, uFocusFade, uFocusHas, uFocusPure, uBlur, uPhoto, uFade, uSolid, uFlick, uCalmLand; uniform vec3 uLight, uHearth; uniform vec2 uFocusFlip; uniform sampler2D uAtlas, uFocusTex;
varying vec3 vW, vN, vPN; varying vec2 vUv; varying float vCell, vBirth, vSeed, vId, vEdge, vLoose, vFade, vFly, vPf, vGi;
// warm iridescence: amber, peach, rose, lilac, a breath of sky blue
vec3 pal(float h){
  h = fract(h) * 5.0;
  vec3 c0 = vec3(1.00, 0.48, 0.12), c1 = vec3(1.00, 0.18, 0.22), c2 = vec3(1.00, 0.20, 0.58),
       c3 = vec3(0.62, 0.25, 1.00), c4 = vec3(0.30, 0.45, 1.00);
  float f = fract(h); f = f * f * (3.0 - 2.0 * f);
  if (h < 1.0) return mix(c0, c1, f); if (h < 2.0) return mix(c1, c2, f); if (h < 3.0) return mix(c2, c3, f);
  if (h < 4.0) return mix(c3, c4, f); return mix(c4, c0, f);
}
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  // the calm start screen (calmLanding): a loose, floating piece (vGi < 1) keeps its resting glass look, so nothing
  // lights up or flickers by itself: no edges flaring as it tumbles, no sliding film or glint, no flicker, no flash.
  // K goes from 1 (loose at the start) to 0 as the piece gathers into the house. Touch glow is added later, unchanged.
  float K = uCalmLand * (1.0 - vGi), live = 1.0 - K;
  float ndvL = abs(dot(N, V)), ndv = mix(ndvL, 0.8, K), fres = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.5);
  vec3 q = vW * 0.3;
  float fieldL = sin(q.x * 1.3 + uTurn * 2.2 + uTime * 0.06) + sin(q.y * 1.6 - q.z * 0.9 + uTurn * 1.4) + sin((q.x + q.z) * 0.9 - uTime * 0.05) * 0.8;
  float fieldF = sin(q.x * 1.3) + sin(q.y * 1.6 - q.z * 0.9) + sin((q.x + q.z) * 0.9) * 0.8;
  float hL = fieldL * 0.2 + ndvL * 0.35 + vSeed * 0.08 + uTurn * 0.25, hF = fieldF * 0.2 + 0.8 * 0.35 + vSeed * 0.08;
  float h = mix(hL, hF, K);
  vec3 iri = mix(pal(hL), pal(hF), K);
  float lamp = 0.6 + 0.45 * exp(-length(vW - uLight) * 0.3);        // the warm lamp inside the house
  float has = step(0.0, vCell);
  vec3 col = iri * mix(0.75, 0.22, uInside);     // an empty spot: iridescent glass outside, a faint ghost inside
  float alpha = mix(0.11, 0.03, uInside);
  // the piece you are adding to: the photo / drawing from the piece screen, on the glass itself. Only on
  // the face towards you (the far face would show it mirrored through the glass), turned so it reads the
  // way it was drawn (uFocusFlip: the piece's own axes against the camera's, worked out in choosePiece)
  float focusPaint = abs(vId - uFocusId) < 0.5 && uFocusHas > 0.5 && gl_FrontFacing ? 1.0 : 0.0, focusA = 0.0;
  vec3 pureCol = vec3(0.0);   // the painted picture exactly as it is, for uFocusPure (below)
  float emptyFocus = 1.0 - step(0.0, vCell);   // the zoomed piece is an empty place (not one with a photo already)
  if (focusPaint > 0.5) {
    vec2 fuv = mix(vUv, 1.0 - vUv, uFocusFlip);
    vec2 tuv = clamp((fuv + 0.05) / 1.1, 0.0, 1.0);   // that canvas spans 1.1 × the body (the tabs show the photo too)
    vec4 ft = texture2D(uFocusTex, tuv);
    col = mix(col, ft.rgb * mix(1.05, 0.95, uInside), ft.a);
    alpha = mix(alpha, 0.97, ft.a);
    has = ft.a; focusA = ft.a;   // lit like a piece with a photo where something is painted
    // the opened picture (uFocusPure) under a pane of glass, worked out in screen colours so the picture keeps its own:
    // the piece's bevel round its outline catches the light (bright at the top left, darker at the bottom right),
    // a soft reflection in the top-left corner, two thin streaks of light and a faint rainbow film towards the edges
    vec3 nv = (viewMatrix * vec4(N, 0.0)).xyz;                          // the surface's tilt as seen on screen
    float bev = smoothstep(0.02, 0.45, vEdge), lit = dot(nv.xy / max(length(nv.xy), 1e-4), vec2(-0.6, 0.8));
    float tl = pow(clamp(1.0 - distance(tuv, vec2(0.05, 0.98)) / 1.0, 0.0, 1.0), 2.0) * 0.17;
    float sw = tuv.x + tuv.y * 0.9 - 1.2 - 0.06 * sin(uTime * 0.2);
    float streak = exp(-pow(sw * 8.0, 2.0)) * 0.12 + exp(-pow((sw - 0.22) * 20.0, 2.0)) * 0.08;
    vec3 film = pal(tuv.x * 0.8 - tuv.y * 0.6 + uTime * 0.02);
    float filmA = 0.03 + 0.12 * smoothstep(0.3, 0.75, length(tuv - 0.5) * 1.4) + 0.2 * bev;
    vec3 dsp = ft.rgb * (1.0 - bev * (0.12 + 0.4 * max(-lit, 0.0)));
    vec3 refl = vec3(1.0, 0.96, 0.97) * clamp(tl + streak * (1.0 - bev) + bev * (0.2 + 0.55 * max(lit, 0.0)), 0.0, 1.0) + film * filmA;
    dsp = 1.0 - (1.0 - dsp) * (1.0 - clamp(refl, 0.0, 1.0));   // added like light reflected on the glass
    // the light level that the glow's colour finish (createPost: ACES, then gamma 2.2) turns back into exactly this colour
    vec3 srgb = mix(dsp * 12.92, 1.055 * pow(dsp, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, dsp));
    vec3 v = clamp(pow(srgb, vec3(2.2)), 0.0, 0.98), qa = 2.51 - 2.43 * v, qb = 0.03 - 0.59 * v, qc = -0.14 * v;
    pureCol = (-qb + sqrt(qb * qb - 4.0 * qa * qc)) / (2.0 * qa) / 1.05;
  }
  if (has > 0.5 && focusPaint < 0.5) {
    vec2 cell = vec2(mod(vCell, uPer), uPer - 1.0 - floor(vCell / uPer));
    // the photo reads exactly as uploaded from either side: seen from behind (inside the house, for most walls)
    // it is turned back the right way round. Which side you are on is worked out from where you stand.
    vec2 fuv = dot(cameraPosition - vW, vPN) < 0.0 ? vec2(1.0 - vUv.x, vUv.y) : vUv;
    vec3 photo = texture2D(uAtlas, (cell + clamp(fuv, 0.04, 0.96)) / uPer, uBlur).rgb;
    col = mix(iri * 0.7, photo * mix(1.1, 0.62, uInside) * mix(vec3(1.0), iri, mix(0.3, 0.12, uInside)), uPhoto) + iri * 0.05 * uSolid;
    alpha = mix(mix(0.55, 0.85, uInside), 0.95, uSolid);   // a filled piece: a clear, bright photo
    col += vec3(1.0, 0.78, 0.55) * 0.12 * (1.0 - uSolid);
  }
  // firelight: the lamp flickers, and small flames run up through the pieces
  float flame = 0.92 + 0.08 * live * sin(uTime * 1.9 - vW.y * 1.6 + vSeed * 9.0) * sin(uTime * 1.2 - vW.y * 1.1 + vW.x * 0.6 + vSeed * 3.0);
  float shimmer = (0.9 + 0.1 * live * sin(uTime * 1.3 + vSeed * 20.0 + dot(vW, vec3(1.3, 0.7, 1.1)))) * flame * uFlick;
  col = mix(col, col * vec3(1.15, 0.92, 0.75), clamp((flame * uFlick - 0.95) * 3.0, 0.0, 1.0));
  col *= mix(lamp * shimmer, 0.85 + 0.15 * shimmer, has * uInside);   // photos keep their own colours
  // bright glassy rims where the light catches the edges and the bevel
  // a thin film of colour slides across every piece, plus a slow glint
  vec3 film = mix(pal(hL * 1.6 + vUv.x * 1.1 - vUv.y * 0.8 + ndvL * 1.2 + uTime * 0.03), pal(hF * 1.6 + vUv.x * 1.1 - vUv.y * 0.8 + 0.8 * 1.2), K);
  col = mix(col, col * 0.55 + film * 0.6 * lamp, 0.5 * (1.0 - uSolid * 0.6) * (1.0 - has * mix(0.3, 0.8, uInside)));
  float glint = pow(clamp(sin((vUv.x + vUv.y) * 3.0 - uTime * 0.5 + vSeed * 6.0) * 0.5 + 0.5, 0.0, 1.0), 14.0);
  col += film * glint * 0.3 * (1.0 - uSolid * 0.5) * (1.0 - has * 0.6 * uInside) * live;   // the sliding glint (off on the calm start screen)
  // inside: every piece shimmers like a soap bubble, warmed by a fire low by the back wall
  float th = vUv.x * 1.7 + vUv.y * 2.3 + sin(vUv.y * 5.0 + uTime * 0.35 + vSeed * 6.0) * 0.35 + ndv * 1.5 + uTime * 0.05;
  vec3 bub = 0.5 + 0.5 * cos(6.2832 * (th + vec3(0.0, 0.33, 0.67)));
  col = mix(col, col * 0.78 + bub * 0.3 * lamp, 0.5 * uInside * (1.0 - has * 0.75));
  col += bub * (fres * 0.5 + vEdge * 0.35) * 0.45 * uInside;
  float fire = (0.86 + 0.14 * live * sin(uTime * 2.1 + vW.y * 2.0) * sin(uTime * 3.3 + vW.x)) * uFlick;
  col *= mix(vec3(1.0), vec3(0.95, 0.74, 0.58), uInside);   // a dimmer, amber room
  col += vec3(1.0, 0.45, 0.14) * exp(-length(vW - uHearth) * 0.75) * 0.38 * fire * uInside * (0.5 + 0.5 * has);
  vec3 rim = mix(pal(hL + 0.3), pal(hF + 0.3), K) * (fres * 0.45 + vEdge * 0.45) * lamp;
  rim *= mix(mix(1.0, 0.35, uInside), mix(1.0, 0.7, uInside), has);
  col += rim; alpha = max(alpha, (vEdge * 0.3 + fres * 0.15) * mix(mix(1.0, 0.35, uInside), 1.0, has));
  float age = uTime - vBirth;
  col += vec3(1.0, 0.85, 0.7) * has * step(2.6, age) * exp(-max(age - 2.6, 0.0) * 1.8) * 0.7 * live;   // a soft flash as it lands (not on the calm start screen)
  col += vec3(1.0, 0.8, 0.6) * vFly * 2.5 * live; alpha = max(alpha, vFly);                                 // bright while it falls
  alpha = max(alpha, 0.16 * (1.0 - vGi)); col *= mix(1.0, mix(0.7, 0.45, has), sqrt(1.0 - vGi));   // loose pieces at the start: soft, not blinding
  // outside, the piece under the mouse lights up at once. Inside, the piece under your hand starts
  // unlit and glows brighter the longer you hold it (uGlowId); the one you just left fades out (uFadeId).
  float hv = abs(vId - uHover) < 0.5 ? 1.0 - uInside : 0.0;
  float gl = abs(vId - uGlowId) < 0.5 ? uHoverGlow : abs(vId - uFadeId) < 0.5 ? uFadeGlow : 0.0;
  float hk = max(hv, gl);
  if (hk > 0.001) { col = col * (1.0 + 0.5 * hv + 1.8 * gl) + vec3(0.25, 0.2, 0.18) * hk + vec3(1.0, 0.62, 0.78) * gl * gl * 0.9; alpha = max(alpha, hk * (0.75 + 0.25 * gl)); }
  // the floor's reflection. On the calm start screen a loose piece floating below the floor is not reflected up into
  // the room: its reflection would land above the floor, where this brightening grows huge (a glaring white tile)
  if (uMirror > 0.5) {
    float my = mix(vW.y, min(vW.y, 0.0), K);
    col *= mix(0.38, 0.8, uInside) * exp(my * mix(0.7, 0.2, uInside));
    alpha *= mix(1.0, step(vW.y, 0.0), K);
    alpha *= mix(uReflect, uReflectIn, uInside);   // how strong the reflection is (CONFIG.floorReflection / floorReflectionInside): faint, so it doesn't read as a second house
  }
  alpha *= uFade * vFade;   // blown pieces stay fully visible while they fly and come back
  // zoomed in on one piece: the rest fade away (to 0.1). Pieces with a photo start out almost opaque, so they
  // fade further, to about as faint as the empty pieces around them
  if (abs(vId - uFocusId) > 0.5) alpha *= (1.0 - 0.9 * uFocusFade) * mix(1.0, 0.08, uFocusFade * has);
  // ... and that piece stays as it is: an empty place looks exactly like the other empty pieces inside the
  // house (faint glass with glowing rims); a piece with a photo turns solid, so its photo reads clearly
  else {
    alpha = max(alpha, 0.85 * uFocusFade * (1.0 - emptyFocus));
    col *= 1.0 + 1.0 * uFocusFade * emptyFocus * (1.0 - focusA);   // the active (empty) piece: about 10% brighter than the rest
    // an opened photo (uFocusPure 1): the piece shows its picture in its own colours, under a pane of glass (above),
    // with none of the house's light or tint on it.
    // Its far side is hidden, or it would show through the picture.
    if (uFocusPure > 0.001) {
      if (focusPaint > 0.5) { col = mix(col, pureCol, uFocusPure * focusA); alpha = mix(alpha, 1.0, uFocusPure * focusA); }
      else if (!gl_FrontFacing) alpha *= 1.0 - uFocusPure;
    }
  }
  gl_FragColor = vec4(col * alpha, alpha);    // premultiplied, with a little extra glow
}`;

// ---------- the glow: bloom + colour finish (ACES), as in the house ----------
// createPost(THREE, renderer, { clear: true }) → { resize(w, h), render(scene, camera, t), comp }
// clear (phone page): no vignette, and the canvas stays see-through where there is no glass, so the page shows behind.
export function createPost(_THREE, renderer, opts = {}) {
  const clear = opts.clear ? 1 : 0;
  const RT = (w, h, samples = 0) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
  let rtScene, mips = [];
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const fsVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
  const downMat = new THREE.ShaderMaterial({ vertexShader: fsVert, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } },
    fragmentShader: `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst; varying vec2 vUv;
    vec3 s(vec2 o){ vec3 c = texture2D(tSrc, vUv + o*uTexel).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); c = clamp(c, 0.0, 32.0); if (uFirst > 0.5) { float l = max(c.r,max(c.g,c.b)); c *= smoothstep(0.3, 1.2, l); } return c; }
    void main(){ vec3 c = s(vec2(0))*4.0 + s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1)); gl_FragColor = vec4(c/8.0, 1.0); }` });
  const upMat = new THREE.ShaderMaterial({ vertexShader: fsVert, blending: THREE.AdditiveBlending, depthTest: false, transparent: true,
    uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
    fragmentShader: `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
    vec3 s(vec2 o){ return texture2D(tSrc, vUv + o*uTexel).rgb; }
    void main(){ vec3 c = s(vec2(-2,0)) + s(vec2(2,0)) + s(vec2(0,-2)) + s(vec2(0,2)) + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1)))*2.0;
      gl_FragColor = vec4(c/12.0, 1.0); }` });
  const compMat = new THREE.ShaderMaterial({ vertexShader: fsVert,
    uniforms: { tScene: { value: null }, tBloom: { value: null }, uFxaa: { value: opts.fxaa ? 1 : 0 }, uTexel: { value: new THREE.Vector2() }, uBloom: { value: 0.9 }, uPure: { value: 0 }, uTime: { value: 0 }, uClear: { value: clear },
      uBgTop: { value: new THREE.Color(...(opts.bgTop || [0, 0, 0])) }, uBgBot: { value: new THREE.Color(...(opts.bgBottom || [0, 0, 0])) } },
    fragmentShader: `uniform sampler2D tScene, tBloom; uniform float uBloom, uPure, uTime, uClear, uFxaa; uniform vec2 uTexel; uniform vec3 uBgTop, uBgBot; varying vec2 vUv;
    // cheap edge smoothing (FXAA), used instead of the costly multisampling when opts.fxaa is on: it finds hard edges by
    // their brightness and blends a little along them, so thin glass edges don't look jagged
    vec3 tap(vec2 o){ vec3 c = texture2D(tScene, vUv + o * uTexel).rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); return clamp(c, 0.0, 32.0); }
    float lum(vec3 c){ c = c / (1.0 + c); return dot(c, vec3(0.299, 0.587, 0.114)); }
    vec3 fxaa(vec3 cM){
      float lNW = lum(tap(vec2(-1.0, -1.0))), lNE = lum(tap(vec2(1.0, -1.0))), lSW = lum(tap(vec2(-1.0, 1.0))), lSE = lum(tap(vec2(1.0, 1.0))), lM = lum(cM);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      if (lMax - lMin < max(0.03, lMax * 0.125)) return cM;               // no edge here: leave it exactly as it is
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
      float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0);
      vec3 a = 0.5 * (tap(dir * (1.0 / 3.0 - 0.5)) + tap(dir * (2.0 / 3.0 - 0.5)));
      vec3 b = a * 0.5 + 0.25 * (tap(dir * -0.5) + tap(dir * 0.5));
      float lb = lum(b); return (lb < lMin || lb > lMax) ? a : b;
    }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    // the light level that aces() turns into v (to put the page colour behind the glass into the same light as the house room)
    vec3 acesInv(vec3 v){ v = clamp(v, 0.0, 0.98); vec3 a = 2.51 - 2.43 * v, b = 0.03 - 0.59 * v, c = -0.14 * v; return (-b + sqrt(b * b - 4.0 * a * c)) / (2.0 * a); }
    void main(){
      vec4 s4 = texture2D(tScene, vUv); vec3 sc = s4.rgb, bl = texture2D(tBloom, vUv).rgb;
      if (any(isnan(sc)) || any(isinf(sc))) sc = vec3(0.0);
      if (uFxaa > 0.5) sc = fxaa(clamp(sc, 0.0, 32.0));
      if (any(isnan(bl)) || any(isinf(bl))) bl = vec3(0.0);
      // see-through canvas (phone): the glow fades out before the canvas edge, so it never ends in a hard line
      vec2 e = min(vUv, 1.0 - vUv);
      bl *= mix(1.0, smoothstep(0.0, 0.14, min(e.x, e.y)), uClear);
      vec3 c = clamp(sc, 0.0, 32.0) + clamp(bl, 0.0, 32.0) * uBloom * (1.0 - uPure);   // no glow over an opened photo
      // ... and the page colour behind the piece joins the light first, where the glass lets it through, as the room does in the house
      vec3 bg = mix(uBgBot, uBgTop, vUv.y);
      if (uClear > 0.5) c += acesInv(pow(bg, vec3(2.2))) / 1.05 * (1.0 - clamp(s4.a, 0.0, 1.0));
      vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * 0.9 * (1.0 - uClear) * (1.0 - uPure);      // vignette (not on the see-through phone canvas, nor on an opened photo)
      c = aces(c * 1.05);
      c = pow(c, vec3(1.0/2.2));
      c += (fract(sin(dot(vUv*1000.0 + uTime, vec2(12.9898,78.233))) * 43758.5453) - 0.5) / 255.0;   // dither
      if (uClear < 0.5) { gl_FragColor = vec4(c, 1.0); return; }
      // ... and then is taken out again: the least opacity that gives exactly this colour over the page, so the
      // canvas is see-through where there is no glass and the page shows behind it unchanged
      vec3 up = (c - bg) / max(1.0 - bg, 1e-3), down = 1.0 - c / max(bg, 1e-3);
      vec3 need = max(up, down);
      float a = clamp(max(need.r, max(need.g, need.b)), 0.0, 1.0);
      if (a < 0.004) { gl_FragColor = vec4(0.0); return; }
      gl_FragColor = vec4(clamp(c - bg * (1.0 - a), 0.0, a), a); }` });
  function resize(cssW, cssH) {   // the canvas size in CSS pixels (the renderer's pixel ratio is applied here)
    const pr = renderer.getPixelRatio(), w = Math.floor(cssW * pr), h = Math.floor(cssH * pr);
    rtScene?.dispose(); mips.forEach(m => m.dispose());
    rtScene = RT(w, h, opts.samples ?? 4); mips = [];
    if (!rtScene.depthBuffer) { rtScene.dispose(); rtScene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true }); }   // the scene always keeps its depth
    let mw = w, mh = h;
    for (let i = 0; i < 6; i++) { mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1); mips.push(RT(mw, mh)); }
  }
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }
  function renderFrame(scene, camera, t) {
    renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);
    let src = rtScene.texture, sw = rtScene.width, sh = rtScene.height;
    for (let i = 0; i < mips.length; i++) {
      downMat.uniforms.tSrc.value = src; downMat.uniforms.uTexel.value.set(1 / sw, 1 / sh); downMat.uniforms.uFirst.value = i === 0 ? 1 : 0;
      pass(downMat, mips[i]); src = mips[i].texture; sw = mips[i].width; sh = mips[i].height;
    }
    renderer.autoClear = false;
    for (let i = mips.length - 1; i > 0; i--) {
      upMat.uniforms.tSrc.value = mips[i].texture; upMat.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
      pass(upMat, mips[i - 1]);
    }
    renderer.autoClear = true;
    compMat.uniforms.tScene.value = rtScene.texture; compMat.uniforms.tBloom.value = mips[0].texture; compMat.uniforms.uTexel.value.set(1 / rtScene.width, 1 / rtScene.height); compMat.uniforms.uTime.value = t % 100;
    pass(compMat, null);
  }
  return { resize, render: renderFrame, comp: compMat };
}
