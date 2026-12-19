// Deterministic, time-driven scene: window.renderFrame(t) draws the exact frame for time t.
import * as THREE from '/node_modules/three/build/three.module.js';

const EP = new URLSearchParams(location.search).get('ep');
const W = 1080, H = 1920, VOFF = 40;           // VOFF lifts the 3D subject above the caption zone
const $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const eio = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const eout = (k) => 1 - Math.pow(1 - k, 3);
const back = (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const P = (t, a, d = 0.5, e = eout) => e(clamp((t - a) / d));     // 0→1 starting at a, lasting d
const win = (t, a, b, fi = 0.35, fo = 0.35) => Math.min(P(t, a, fi), 1 - P(t, b, fo)); // visible in [a,b]
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let C, T, renderer, scene, camera;
const O = {};          // 3D objects
const tags = [];       // DOM tags anchored to 3D points

// ───────────────────────── helpers
function textPlane(text, { h = 0.2, color = '#ffffff', font = "800 96px Inter", mono = false } = {}) {
  const cv = document.createElement('canvas'); const cx = cv.getContext('2d');
  const f = mono ? "700 96px 'JetBrains Mono'" : font;
  cx.font = f; const tw = Math.ceil(cx.measureText(text).width) + 40;
  cv.width = tw; cv.height = 140; cx.font = f; cx.fillStyle = color; cx.textBaseline = 'middle'; cx.textAlign = 'center';
  cx.fillText(text, tw / 2, 74);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(h * tw / 140, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  m.renderOrder = 5; return m;
}
function slab(w, h, d, color, { label, labelColor = '#eaf2ff', edge = 0x9fc4ff, emissive = 0x000000, labelH, mono } = {}) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.25, transparent: true, emissive, emissiveIntensity: 0.6 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); g.add(mesh);
  const em = new THREE.LineBasicMaterial({ color: edge, transparent: true });
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), em));
  let lm = null;
  if (label) { const p = textPlane(label, { h: labelH || Math.min(h * 0.5, 0.26), color: labelColor, mono }); p.position.set(0, 0, d / 2 + 0.006); g.add(p); lm = p.material; }
  g.userData = { mat, em, lm, base: 1, w, h, d };
  return g;
}
function fade(g, o, { fill = 1, edge = 0.85, label = 1 } = {}) {
  const u = g.userData; g.visible = o > 0.004;
  u.mat.opacity = o * fill; u.mat.depthWrite = o * fill > 0.95; u.em.opacity = o * edge; if (u.lm) u.lm.opacity = o * label;
}
function glowTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const cx = cv.getContext('2d');
  const g = cx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  cx.fillStyle = g; cx.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(cv);
}
function tag(html, pos, { color = '#5ee6ff', cls = '', ax = 0.5, ay = 1 } = {}) {
  const el = document.createElement('div'); el.className = 'tag ' + cls; el.style.setProperty('--c', color); el.innerHTML = html;
  $('tags').appendChild(el); const o = { el, pos, ax, ay, o: 0, s: 1, dy: 0 }; tags.push(o); return o;
}
const _v = new THREE.Vector3();
function placeTag(g) {
  if (g.o < 0.01) { g.el.style.opacity = 0; return; }
  _v.copy(g.pos).project(camera);
  const x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H + g.dy;
  const w = g.el.offsetWidth, h = g.el.offsetHeight;
  const px = clamp(x - w * g.ax * g.s, 24, W - w * g.s - 24);
  g.el.style.opacity = g.o; g.el.style.transform = `translate(${px.toFixed(1)}px,${(y - h * g.ay * g.s).toFixed(1)}px) scale(${g.s.toFixed(3)})`;
}
const pop = (g, t, a, b = 1e9) => { const k = P(t, a, 0.32, back); g.o = Math.min(P(t, a, 0.15), 1 - P(t, b, 0.3)); g.s = 0.6 + 0.4 * k; g.dy = (1 - P(t, a, 0.4)) * 22; };

// ───────────────────────── camera path (arrive between t0→t1, then drift)
let KEYS;
function camAt(t) {
  let p = KEYS[0].pos.clone(), l = KEYS[0].look.clone();
  for (let i = 1; i < KEYS.length; i++) {
    const k = KEYS[i]; if (t <= k.t0) break;
    const u = (k.e || eio)(clamp((t - k.t0) / (k.t1 - k.t0)));
    p.lerp(k.pos, u); l.lerp(k.look, u);
  }
  p.x += Math.sin(t * 0.43) * 0.16; p.y += Math.sin(t * 0.31 + 1) * 0.07; p.z += Math.cos(t * 0.37) * 0.14;
  return [p, l];
}

// ───────────────────────── text helpers
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const typed = (s, t, a, d) => s.slice(0, Math.floor(clamp((t - a) / d) * s.length));
const CUR = '<span class="cur"></span>';
const blink = (t) => (Math.floor(t * 2.5) % 2 ? CUR : '<span class="cur" style="opacity:0"></span>');

let capIdx = -2, capEls = [];
function captions(t) {
  const caps = T.captions; let idx = -1;
  for (let i = 0; i < caps.length; i++) if (t >= caps[i].start - 0.03 && t < caps[i].end) { idx = i; }
  const el = $('cap');
  if (idx !== capIdx) {
    capIdx = idx; el.innerHTML = ''; capEls = [];
    if (idx >= 0) for (const wi of caps[idx].words) {
      const w = T.words[wi]; const s = document.createElement('span'); s.textContent = w.text.replace(/[.,:]+$/, '');
      if (w.kw) s.className = 'kw'; if (s.textContent.length > 16) s.style.fontSize = Math.floor(92 * 16 / s.textContent.length) + 'px'; el.appendChild(s); capEls.push([s, w]);
    }
  }
  for (const [s, w] of capEls) {
    const a = P(t, w.start - 0.03, 0.14, back), on = t >= w.start - 0.03 && t < w.end;
    s.style.opacity = P(t, w.start - 0.03, 0.07);
    s.style.transform = `translateY(${((1 - a) * 26).toFixed(1)}px) scale(${(0.82 + 0.18 * a + (on ? 0.05 : 0)).toFixed(3)})`;
    s.style.color = w.kw ? '#ffd84a' : (on ? '#ffffff' : '#dfe7f7');
    s.style.textShadow = on ? `0 0 34px ${w.kw ? 'rgba(255,216,74,.75)' : 'rgba(94,230,255,.7)'}, 0 10px 30px rgba(0,0,0,.9)` : '0 10px 30px rgba(0,0,0,.9)';
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const drop = (g, t, a, { from = 2.2, d = 0.42, o = {} } = {}) => {
  const k = P(t, a, d, (x) => x * x), p = g.userData.p || [g.position.x, g.userData.y, g.position.z];
  const land = P(t, a + d, 0.25); const sq = Math.sin(land * Math.PI) * 0.06;
  g.position.set(p[0], p[1] + (1 - k) * from - sq * 0.5, p[2]); g.scale.set(1 + sq, 1 - sq * 1.5, 1 + sq); return P(t, a, 0.2);
};

// ───────────────────────── world
const PH = V(-1.42, 1.55, 0.3);           // phone
const SV = V(1.4, 2.05, 0);              // API server
const KS = V(1.4, 0.62, 0);              // key store (under the server)
const A = V(-0.85, 1.95, 0.6), B = V(0.75, 2.05, 0.6);   // packet lane phone ⇄ server
let PK;                                   // packet schedule (set at boot)

function keyMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffd84a, metalness: 0.75, roughness: 0.28, emissive: 0x7a5a00, emissiveIntensity: 0.6, transparent: true });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.05, 16, 40), mat); ring.position.x = -0.24; g.add(ring);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 16), mat); shaft.rotation.z = Math.PI / 2; shaft.position.x = 0.13; g.add(shaft);
  for (const [x, h] of [[0.26, 0.13], [0.34, 0.09]]) { const tth = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.05), mat); tth.position.set(x, -h / 2, 0); g.add(tth); }
  g.userData = { mat }; return g;
}
function build() {
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x070b16); scene.fog = new THREE.FogExp2(0x070b16, 0.03);
  camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 300); camera.setViewOffset(W, H, 0, VOFF, W, H);
  scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x0a0f20, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(5, 9, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0x5ee6ff, 1.1); rim.position.set(-7, 4, -6); scene.add(rim);
  const grid = new THREE.GridHelper(400, 200, 0x24407a, 0x16223f); grid.position.y = -0.01; grid.material.transparent = true; grid.material.opacity = 0.75; scene.add(grid);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: 0x060a14 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.03; scene.add(floor);
  const N = 500, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (rnd(i) - 0.5) * 44; pos[i * 3 + 1] = rnd(i + 900) * 12 + 0.2; pos[i * 3 + 2] = (rnd(i + 1800) - 0.6) * 60; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  O.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x7fb4ff, size: 0.05, transparent: true, opacity: 0.55 })); scene.add(O.dust);
  const add = (k, g) => { scene.add(g); O[k] = g; return g; };

  // phone + screen states
  add('phone', slab(1.0, 1.95, 0.12, 0x111a2e, { edge: 0x9fc4ff }));
  O.scr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.7), new THREE.MeshBasicMaterial({ color: 0x0b1324, transparent: true }));
  O.scr.position.z = 0.065; O.phone.add(O.scr);
  O.payBtn = slab(0.7, 0.26, 0.04, 0x16a34a, { label: 'PAY $49.99', labelColor: '#ffffff', edge: 0x86efac, emissive: 0x16a34a, labelH: 0.13 });
  O.payBtn.position.set(0, -0.48, 0.09); O.phone.add(O.payBtn);
  O.shop = textPlane('Checkout', { h: 0.15, color: '#c9d4ea' }); O.shop.position.set(0, 0.62, 0.07); O.phone.add(O.shop);
  O.price = textPlane('$49.99', { h: 0.26, color: '#ffffff', mono: true }); O.price.position.set(0, 0.25, 0.07); O.phone.add(O.price);
  O.spin = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 12, 48, Math.PI * 1.4), new THREE.MeshBasicMaterial({ color: 0x5ee6ff, transparent: true }));
  O.spin.position.set(0, -0.12, 0.08); O.phone.add(O.spin);
  O.paid = textPlane('PAID ✓', { h: 0.24, color: '#4ade80' }); O.paid.position.set(0, -0.12, 0.08); O.phone.add(O.paid);
  O.ripple = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40), new THREE.MeshBasicMaterial({ color: 0x9ff3ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  O.ripple.position.set(0, -0.48, 0.13); O.phone.add(O.ripple);

  // server + key store
  add('server', slab(1.35, 1.05, 1.0, 0x1e3a5f, { label: 'API SERVER', labelColor: '#d5fbff', edge: 0x5ee6ff, emissive: 0x0e3a5f, labelH: 0.17 }));
  O.led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.03), new THREE.MeshBasicMaterial({ color: 0x4ade80 })); O.led.position.set(0, -0.3, 0.52); O.server.add(O.led);
  add('store', new THREE.Group());
  const smat = new THREE.MeshStandardMaterial({ color: 0x3b2a66, roughness: 0.4, metalness: 0.3, emissive: 0x3b2a66, emissiveIntensity: 0.5, transparent: true });
  for (let k = 0; k < 3; k++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 48), smat); d.position.y = -0.24 + k * 0.24; O.store.add(d); }
  const sl = textPlane('SEEN KEYS', { h: 0.15, color: '#e9ddff' }); sl.position.set(0, 0.0, 0.64); O.store.add(sl);
  O.store.userData = { mat: smat, lm: sl.material };
  O.saved = slab(0.5, 0.16, 0.12, 0x166534, { label: '200 OK', labelColor: '#ffffff', edge: 0x86efac, emissive: 0x166534, labelH: 0.1, mono: true });
  scene.add(O.saved);

  // packets: two requests + one response visible at once is enough
  O.req = slab(0.78, 0.3, 0.12, 0xb45309, { label: 'POST /pay', labelColor: '#fff4d6', edge: 0xffd84a, emissive: 0x9a4a00, labelH: 0.14, mono: true }); scene.add(O.req);
  O.res = slab(0.72, 0.3, 0.12, 0x166534, { label: '200 OK', labelColor: '#ffffff', edge: 0x86efac, emissive: 0x166534, labelH: 0.14, mono: true }); scene.add(O.res);
  O.key = keyMesh(); scene.add(O.key);
  O.frag = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: 0x4ade80 }), 18); scene.add(O.frag);

  const cyan = '#5ee6ff', grn = '#4ade80', red = '#ff5a5a', yel = '#ffd84a', pur = '#b79cff';
  O.t = {
    chg: tag('card charged ✓', V(SV.x, SV.y + 0.62, 0.5), { color: grn }),
    lost: tag('response lost', V(0, 2.55, 0.6), { color: red, cls: 'big' }),
    newr: tag('looks like a new request', V(SV.x - 0.3, SV.y + 0.62, 0.5), { color: yel }),
    two: tag('charge #2 ✖', V(SV.x, SV.y + 0.62, 0.5), { color: red, cls: 'big' }),
    kid: tag('Idempotency-Key: 7f3a9c…<small>one random ID per payment</small>', V(0, 1.55, 1.2), { color: yel, ay: 0 }),
    same: tag('same key on every retry', V(0, 1.55, 1.2), { color: yel, ay: 0 }),
    seen: tag('seen this key?', V(KS.x, KS.y - 0.25, 0.7), { color: pur, ay: 0 }),
    no: tag('✖ no → charge + save', V(KS.x, KS.y - 0.25, 0.7), { color: pur, ay: 0 }),
    yes: tag('✓ yes → replay saved', V(KS.x, KS.y - 0.25, 0.7), { color: grn, ay: 0 }),
    nochg: tag('no second charge', V(SV.x, SV.y + 0.62, 0.5), { color: grn }),
  };
}
const lane = (k, from, to, out) => out.lerpVectors(from, to, k).setY(lerp(from.y, to.y, k) + Math.sin(k * Math.PI) * 0.45);

// ───────────────────────── per-frame
const _col = new THREE.Color(), _c2 = new THREE.Color();
const pulse = (t, a, d = 0.7) => P(t, a, 0.12) * (1 - P(t, a + 0.12, d));

function frame(t) {
  const c = C;
  const [cp, cl] = camAt(t); camera.position.copy(cp); camera.lookAt(cl); camera.updateMatrixWorld(true);
  O.dust.rotation.y = t * 0.012;

  // ---------- phone
  const ph = P(t, 0.05, 0.5, back);
  O.phone.position.set(PH.x, PH.y + (1 - ph) * -0.5, PH.z); O.phone.rotation.y = 0.18 + Math.sin(t * 0.6) * 0.03; fade(O.phone, P(t, 0.05, 0.25));
  // screen state: 'pay' | 'wait' | 'paid'
  const waiting = (t >= c.pay + 0.15 && t < c.fix - 0.2) || (t >= PK.k1 && t < PK.r3 + PK.r3d);
  const paid = t >= PK.r3 + PK.r3d;
  const fr = t > c.freezes && t < c.fix - 0.2;
  O.spin.visible = waiting; O.spin.rotation.z = -t * 5.5; O.spin.material.color.set(fr && Math.floor(t * 3) % 2 ? 0xff9d4d : 0x5ee6ff);
  O.paid.visible = paid; O.paid.scale.setScalar(0.6 + 0.4 * P(t, PK.r3 + PK.r3d, 0.35, back));
  O.payBtn.visible = !waiting && !paid; O.price.material.opacity = paid ? 0.4 : 1;
  O.payBtn.userData.mat.emissiveIntensity = 0.6 + 1.4 * (pulse(t, c.pay, 0.4) + pulse(t, c.again, 0.4) + pulse(t, c.again + 0.18, 0.3));
  O.scr.material.color.set(fr ? 0x1a1424 : 0x0b1324);
  let rip = 0, ra = 0; for (const a of [c.pay, c.again, c.again + 0.18]) if (t >= a && t < a + 0.5) { rip = P(t, a, 0.5); ra = a; }
  O.ripple.visible = rip > 0 && rip < 1; O.ripple.scale.setScalar(1 + rip * 3.5); O.ripple.material.opacity = (1 - rip) * 0.9;
  // when the payBtn is hidden its pulse ring stays on the screen, fine: it is the tap

  // ---------- server + store
  const sv = P(t, c.prob - 0.1, 0.6, back);
  O.server.position.set(SV.x, SV.y + (1 - sv) * 1.2, SV.z); O.server.rotation.y = -0.18 + Math.sin(t * 0.5) * 0.03; fade(O.server, P(t, c.prob - 0.1, 0.3));
  const chargeHit = pulse(t, c.charged, 0.8) + pulse(t, c.run + 0.1, 0.8);
  const badHit = pulse(t, c.two, 1.0);
  _col.set(0x0e3a5f).lerp(_c2.set(0x16a34a), clamp(chargeHit)).lerp(_c2.set(0xb91c1c), clamp(badHit)); O.server.userData.mat.emissive.copy(_col);
  O.server.userData.mat.emissiveIntensity = 0.6 + chargeHit + badHit;
  O.led.material.color.set(badHit > 0.1 ? 0xff3b3b : 0x4ade80);
  const st = P(t, c.fix + 0.3, 0.6, back);
  O.store.visible = st > 0.01; O.store.position.set(KS.x, KS.y + (1 - st) * -0.6, KS.z); O.store.scale.setScalar(Math.max(0.001, st)); O.store.rotation.y = -0.18;
  const look = pulse(t, c.seen, 0.8) + pulse(t, c.yes, 0.9);
  O.store.userData.mat.emissiveIntensity = 0.5 + 1.3 * look; O.store.userData.mat.opacity = st; O.store.userData.lm.opacity = st;

  // ---------- packets
  // request: list of [start, dur, keyed]
  let rq = null;
  for (const p of PK.reqs) if (t >= p[0] - 0.25 && t < p[0] + p[1] + 0.3) rq = p;
  if (rq) {
    const [a, d, keyed] = rq; const k = eio(clamp((t - a) / d));
    lane(k, A, B, O.req.position); O.req.rotation.set(0, 0, Math.sin(k * Math.PI) * 0.1);
    fade(O.req, P(t, a - 0.25, 0.25) * (1 - P(t, a + d, 0.3))); O.req.scale.setScalar(1 - 0.3 * P(t, a + d, 0.3));
    O.req.userData.keyed = keyed;
  } else fade(O.req, 0);
  // response: [start, dur, from, to, lostAt]
  let rs = null; for (const p of PK.res) if (t >= p[0] - 0.2 && t < p[0] + p[1] + 0.3) rs = p;
  if (rs) {
    const [a, d, from, to, lostAt] = rs; const k = eio(clamp((t - a) / d)); lane(k, from, to, O.res.position);
    let o = P(t, a - 0.2, 0.2) * (1 - P(t, a + d, 0.3)); if (lostAt && t >= lostAt) o = 0;
    fade(O.res, o); O.res.scale.setScalar(1 - 0.3 * P(t, a + d, 0.3));
  } else fade(O.res, 0);
  // shatter of the lost response
  const L0 = PK.res[0]; const sh = clamp((t - c.lost) / 1.3); O.frag.visible = t >= c.lost && sh < 1;
  if (O.frag.visible) {
    const k0 = eio(clamp((c.lost - L0[0]) / L0[1])); const base = lane(k0, B, A, new THREE.Vector3());
    for (let i = 0; i < 18; i++) {
      const dir = V(rnd(i) - 0.5, rnd(i + 40) - 0.2, rnd(i + 80) - 0.5).normalize();
      _p.copy(base).addScaledVector(dir, eout(sh) * 1.1); _p.y -= sh * sh * 1.4;
      _q.setFromEuler(new THREE.Euler(t * 4 + i, t * 3 + i * 2, 0)); _s.setScalar(Math.max(0.0001, 1 - sh));
      O.frag.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    O.frag.instanceMatrix.needsUpdate = true; O.frag.material.color.set(sh < 0.15 ? 0xffffff : 0xff5a5a);
  }
  // saved response going into the store, sitting there afterwards
  const sv2 = P(t, c.save + 0.05, 0.7, eio), svo = P(t, c.save, 0.2) * (1 - P(t, c.end - 0.3, 0.4));
  O.saved.position.set(SV.x, lerp(SV.y - 0.1, KS.y + 0.42, sv2), 0.62); fade(O.saved, svo);
  O.saved.userData.mat.emissiveIntensity = 0.6 + pulse(t, c.saved, 0.8) * 1.5;

  // ---------- the key
  const kin = P(t, c.key - 0.1, 0.5, back), kout = P(t, c.end - 0.4, 0.4);
  let kp;
  if (t < c.id + 0.2) kp = V(0, 2.35, 1.2);
  else if (t < PK.k1) kp = V(0, 2.35, 1.2).lerp(V(A.x + 0.05, A.y + 0.3, A.z + 0.05), eio(clamp((t - c.id - 0.2) / 0.7)));
  else kp = O.req.position.clone().add(V(0.05, 0.3, 0.05));
  const big = 1 - P(t, c.id + 0.2, 0.7, eio);
  O.key.position.copy(kp); O.key.scale.setScalar(Math.max(0.001, kin * (1 - kout) * (0.75 + 0.6 * big)));
  O.key.rotation.set(0.3 * big, t * 1.6 * big + 0.15, 0.15);
  O.key.visible = kin > 0.01 && (t < PK.k1 || (O.req.visible && O.req.userData.keyed) || t > PK.r3) && kout < 1;
  if (t > PK.r3) { O.key.position.copy(KS).add(V(0, 0.62, 0.5)); O.key.scale.setScalar(Math.max(0.001, 0.75 * (1 - kout))); O.key.rotation.set(0, 0.15, 0); }
  O.key.userData.mat.emissiveIntensity = 0.6 + 1.2 * (pulse(t, c.key, 0.9) + pulse(t, c.yes, 0.9));

  $('flash').style.opacity = pulse(t, c.two, 0.6) * 0.32 + pulse(t, c.lost, 0.4) * 0.16;

  // ---------- tags
  const g = O.t;
  pop(g.chg, t, c.charged, c.retry - 0.2); pop(g.lost, t, c.lost, c.retry - 0.1);
  pop(g.newr, t, c.new - 0.1, c.two - 0.05); pop(g.two, t, c.two, c.fix - 0.2);
  pop(g.kid, t, c.id, c.every - 0.1); pop(g.same, t, c.every, c.check - 0.1);
  pop(g.seen, t, c.seen, c.no - 0.05); pop(g.no, t, c.no, c.yes - 0.1); pop(g.yes, t, c.yes, c.stripe - 0.2);
  pop(g.nochg, t, c.dont + 0.1, c.stripe - 0.2);
  for (const tg of tags) placeTag(tg);

  // ---------- headline (hook)
  $('head').style.opacity = win(t, 0.12, c.prob - 0.25, 0.25, 0.3);
  $('hk').style.opacity = P(t, 0.12, 0.3);
  const h1 = P(t, c.again - 0.05, 0.4, back); $('hl').style.transform = `scale(${0.6 + 0.4 * h1})`; $('hl').style.opacity = P(t, c.again - 0.05, 0.15);
  const h2 = P(t, c.twice - 0.05, 0.35, back); $('hl2').style.opacity = P(t, c.twice - 0.05, 0.12); $('hl2').style.transform = `scale(${0.5 + 0.5 * h2})`;

  // ---------- code / fact cards
  let tv = 0, ttl = '', body = '';
  if (t >= c.fix && t < c.check) {
    tv = win(t, c.fix + 0.15, c.check - 0.3); ttl = 'every retry sends the same key';
    const kid = '7f3a9c2e-41d8-4b0e-9c7a';
    body = `<span class="cy">POST</span> /v1/payments\n<span class="d">Idempotency-Key:</span>\n  <span class="ye">${t >= c.random ? esc(typed(kid, t, c.random, 0.9)) : ''}</span>${t >= c.random && t < c.random + 1.1 ? blink(t) : ''}\n<span class="d">{ "amount": 4999 }</span>`;
  } else if (t >= c.stripe && t < c.ietf) {
    tv = win(t, c.stripe + 0.15, c.ietf - 0.3); ttl = 'Stripe API · idempotent requests';
    body = `<span class="gr">✓</span> every POST accepts a key\n`;
    body += t >= c.keeps ? `<span class="gr">✓</span> keys kept <span class="hl">≥ 24 hours</span>\n` : '\n';
    body += t >= c.errors - 0.2 ? `<span class="gr">✓</span> replays the saved result\n  <span class="d">even</span> <span class="rd">500 errors</span>` : '';
  } else if (t >= c.ietf && t < c.end) {
    tv = win(t, c.ietf + 0.15, c.end - 0.3); ttl = 'IETF · HTTPAPI working group';
    body = `<span class="d">draft-ietf-httpapi-</span>\n<span class="d">  idempotency-key-header</span>\n`;
    body += t >= c.header - 0.1 ? `<span class="ye">Idempotency-Key</span>: <span class="gr">"8e03978e"</span>\n` : '\n';
    body += t >= c.standard - 0.1 ? `<span class="or">Internet-Draft</span> <span class="d">· not an RFC yet</span>` : '';
  }
  const te = $('term'); te.style.opacity = tv; te.style.transform = `translateY(${(1 - tv) * -30}px) scale(${0.96 + 0.04 * tv})`;
  if (tv > 0) { $('tt').textContent = ttl; $('tp').innerHTML = body; }

  // ---------- card statement
  let lv = 0;
  const row = (n, on, ic, icc, nm, amt, ac) => {
    $('r' + n).style.opacity = on; $('r' + n).style.transform = `translateX(${(1 - on) * 40}px)`;
    $('i' + n).textContent = ic; $('i' + n).style.color = icc; $('n' + n).textContent = nm; $('a' + n).textContent = amt; $('a' + n).style.color = ac;
  };
  if (t >= c.prob && t < c.fix) {
    lv = win(t, c.charged - 0.2, c.fix - 0.3);
    row(1, P(t, c.charged, 0.3, back), '✓', '#4ade80', 'Coffee Shop', '-$49.99', '#ffffff');
    row(2, P(t, c.two, 0.3, back), '✖', '#ff5a5a', 'Coffee Shop', '-$49.99', '#ff5a5a');
  } else if (t >= c.check && t < c.stripe) {
    lv = win(t, c.run - 0.1, c.stripe - 0.3);
    row(1, P(t, c.run + 0.1, 0.3, back), '✓', '#4ade80', 'Coffee Shop', '-$49.99', '#ffffff');
    row(2, P(t, c.dont + 0.1, 0.3, back), '✓', '#4ade80', 'duplicate', 'none', '#4ade80');
  }
  const le = $('cmp'); le.style.opacity = lv; le.style.transform = `translateY(${(1 - lv) * -30}px)`;

  // ---------- takeaway
  $('fin').style.opacity = P(t, c.end - 0.2, 0.3);
  const fa = P(t, c.end - 0.2, 0.4, back); $('fa').style.transform = `scale(${0.8 + 0.2 * fa})`;
  for (const [id, a2] of [['fp1', c.safe - 0.25], ['fp2', c.repeat - 0.05]]) { const k = P(t, a2, 0.35, back); $(id).style.opacity = P(t, a2, 0.12); $(id).style.transform = `scale(${0.6 + 0.4 * k})`; }
  $('fch').style.opacity = P(t, c.repeat + 0.5, 0.4);

  $('prog').style.width = (t / c.duration * 100) + '%';
  captions(t);
  renderer.render(scene, camera);
}

// ───────────────────────── boot
window.init = async () => {
  const [tm, cu] = await Promise.all([fetch('../../../episodes/' + EP + '/timings.json').then((r) => r.json()), fetch('../../../episodes/' + EP + '/cues.json').then((r) => r.json())]);
  T = tm; C = cu.c;
  await Promise.all(["900 92px Inter", "800 96px Inter", "700 96px 'JetBrains Mono'", "500 37px 'JetBrains Mono'", "700 34px 'JetBrains Mono'"].map((f) => document.fonts.load(f)));
  build();
  const c = C;
  const k1 = c.check - 0.1, k2 = c.save + 0.55;
  PK = {
    k1, r3: c.ret, r3d: 0.95,
    reqs: [[c.reach - 0.75, 0.85, false], [c.retries - 0.1, c.new + 0.15 - c.retries, false], [k1, c.seen - k1, true], [k2, c.yes + 0.05 - k2, true]],
    res: [[c.response - 0.05, 1.6, B, A, c.lost], [c.ret, 0.95, V(SV.x - 0.1, KS.y + 0.6, 0.6), A, 0]],
  };
  const L = V(0, 1.75, 0);
  KEYS = [
    { t0: 0, t1: 0, pos: V(-1.80, 2.2, 7.6), look: V(-1.2, 1.6, 0) },
    { t0: 0, t1: c.prob, pos: V(-0.45, 2.0, 7.0), look: V(-1.3, 1.55, 0), e: (k) => k * (2 - k) },
    { t0: c.prob - 0.2, t1: c.prob + 1.2, pos: V(0.45, 2.4, 8.9), look: L },
    { t0: c.retry - 0.2, t1: c.retry + 1.2, pos: V(-0.45, 2.2, 8.7), look: L },
    { t0: c.fix - 0.2, t1: c.fix + 1.2, pos: V(0.20, 2.6, 9.1), look: V(0, 1.6, 0) },
    { t0: c.check - 0.2, t1: c.check + 1.2, pos: V(0.45, 2.0, 8.5), look: V(0.1, 1.5, 0) },
    { t0: c.yes - 0.2, t1: c.yes + 1.2, pos: V(-0.45, 2.2, 8.7), look: V(0, 1.55, 0) },
    { t0: c.stripe - 0.2, t1: c.stripe + 1.6, pos: V(0.45, 2.8, 9.3), look: V(0, 1.5, 0) },
    { t0: c.ietf - 0.2, t1: c.ietf + 1.6, pos: V(-0.45, 2.6, 9.1), look: V(0, 1.5, 0) },
    { t0: c.end - 0.2, t1: c.end + 1.6, pos: V(0.40, 3.2, 10.1), look: V(0, 1.6, 0) },
  ];
  frame(0);
  return C.duration;
};
window.renderFrame = (t) => frame(t);
