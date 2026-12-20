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
const USX = -1.5, CNX = 1.5;              // the two sides
const UPY = 2.45, LOY = 1.05;               // chip lane (U.S. → China) and material lane (China → U.S.)
const NC = 8, NR = 10;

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

  // the two sides: a chip fab and a refinery
  add('us', slab(0.85, 2.5, 0.8, 0x10284a, { edge: 0x5ee6ff, emissive: 0x0e2a50 }));
  add('cn', slab(0.85, 2.5, 0.8, 0x3a0d12, { edge: 0xff6b6b, emissive: 0x4a0d12 }));
  for (const [k, txt, sub, col] of [['us', 'U.S.', 'AI CHIPS', '#d5fbff'], ['cn', 'CHINA', 'RARE EARTHS', '#ffe1e1']]) {
    const a = textPlane(txt, { h: 0.26, color: col }); a.position.set(0, 0.8, 0.406); O[k].add(a);
    const b = textPlane(sub, { h: 0.1, color: col, mono: true }); b.position.set(0, 0.55, 0.406); O[k].add(b);
    O[k].userData.labs = [a.material, b.material];
  }
  // lane rails
  for (const [k, y, col] of [['railU', UPY - 0.2, 0x5ee6ff], ['railL', LOY - 0.2, 0xb79cff]]) {
    add(k, new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.03, 0.6), new THREE.MeshStandardMaterial({ color: 0x17203a, emissive: col, emissiveIntensity: 0.25, transparent: true })));
    O[k].position.set(0, y, 0.35);
  }
  // chips (U.S. → China) and Dy crystals (China → U.S.)
  O.chip = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.07, 0.34), new THREE.MeshStandardMaterial({ color: 0x1f5f3a, emissive: 0x22c55e, emissiveIntensity: 0.35, metalness: 0.5, roughness: 0.35 }), NC);
  O.die = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.03, 0.16), new THREE.MeshStandardMaterial({ color: 0xc0c8d8, metalness: 0.9, roughness: 0.2 }), NC);
  O.dy = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshStandardMaterial({ color: 0x8b5cf6, emissive: 0x7c3aed, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.25 }), NR);
  scene.add(O.chip, O.die, O.dy);
  // gates
  for (const [k, y, lb] of [['gateU', UPY, 'PAUSED'], ['gateL', LOY, 'NO DY TO U.S.']]) {
    add(k, slab(0.16, 0.62, 0.62, 0x7f1d1d, { edge: 0xff5a5a, emissive: 0xb91c1c }));
    O[k].userData.y = y;
  }
  // big hero chip for the hook
  add('hero', slab(1.3, 0.16, 1.3, 0x14532d, { edge: 0x86efac, emissive: 0x166534 }));
  O.heroDie = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.62), new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.9, roughness: 0.2, transparent: true }));
  O.heroDie.position.y = 0.11; O.hero.add(O.heroDie);
  const ht = textPlane('AI CHIP', { h: 0.15, color: '#14532d', mono: true }); ht.rotation.x = -Math.PI / 2; ht.position.set(0, 0.16, 0); O.hero.add(ht); O.hero.userData.ht = ht.material;
  // magnet (Dy keeps it strong when hot)
  add('mag', new THREE.Group());
  const mm = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.8, roughness: 0.3, emissive: 0xff6a00, emissiveIntensity: 0, transparent: true });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 16, 40, Math.PI), mm); O.mag.add(arc);
  for (const [x, col] of [[-0.28, 0xef4444], [0.28, 0x3b82f6]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.18, 0.19), new THREE.MeshStandardMaterial({ color: col, transparent: true })); p.position.set(x, -0.08, 0); O.mag.add(p); }
  O.mag.rotation.z = Math.PI; O.mag.userData.mm = mm;

  const cyan = '#5ee6ff', grn = '#4ade80', red = '#ff5a5a', yel = '#ffd84a', pur = '#b79cff', org = '#ffb347';
  O.t = {
    paused: tag('PAUSED', V(0, UPY + 0.4, 0.4), { color: red, cls: 'big' }),
    allowed: tag('allowed by U.S. rules', V(0, UPY - 0.55, 0.7), { color: grn, ay: 0 }),
    l20: tag('L20 · RTX Pro 5000 · RTX Pro 6000D', V(0, UPY - 0.55, 0.7), { color: cyan, ay: 0 }),
    dy: tag('Dy · dysprosium', V(0.35, LOY + 0.3, 0.6), { color: pur }),
    hot: tag('magnets stay strong when hot', V(0, LOY - 0.55, 0.8), { color: org, ay: 0 }),
    nody: tag('no Dy oxide to the U.S.', V(0, LOY - 0.55, 0.8), { color: red, ay: 0 }),
    usc: tag('controls the chips', V(USX, 2.75, 0.5), { color: cyan }),
    cnc: tag('controls the materials', V(CNX, 2.75, 0.5), { color: red }),
    weap: tag('supply chains = weapons', V(0, 1.75, 1.0), { color: yel, cls: 'big', ay: 0.5 }),
  };
}

// ───────────────────────── per-frame
const _col = new THREE.Color(), _c2 = new THREE.Color();
const pulse = (t, a, d = 0.7) => P(t, a, 0.12) * (1 - P(t, a + 0.12, d));

function lane(t, i, n, speed, gateT, dir, from, to, y, out) {
  // items loop from `from` to `to`; after gateT they pile up in front of the gate (x≈0) and stop
  const ph = (t * speed + i / n) % 1;
  let x = lerp(from, to, ph);
  const gx = -0.12 * dir;                                // just before the gate
  let o = Math.sin(ph * Math.PI) > 0.15 ? 1 : Math.sin(ph * Math.PI) / 0.15;
  if (t >= gateT) {
    // items already past the gate at gateT keep going and leave; the rest queue up
    const ph0 = (gateT * speed + i / n) % 1; const x0 = lerp(from, to, ph0);
    const past = dir > 0 ? x0 > gx : x0 < gx;
    if (past) { if ((dir > 0 && x > to - 0.05) || (dir < 0 && x < to + 0.05) || t - gateT > (1 - ph0) / speed) o = 0; }
    else { const slot = i % n; const qx = gx - dir * (0.12 + (Math.floor(slot / 2)) * 0.26); x = dir > 0 ? Math.min(x, qx) : Math.max(x, qx); if (t - gateT > (1 - ph0) / speed) x = qx; o = 1; }
  }
  out.set(x, y, 0.35 + ((i % 2) - 0.5) * 0.18); return o;
}

function frame(t) {
  const c = C;
  const [cp, cl] = camAt(t); camera.position.copy(cp); camera.lookAt(cl); camera.updateMatrixWorld(true);
  O.dust.rotation.y = t * 0.012;

  // ---------- towers
  for (const [k, x, a] of [['us', USX, 0.1], ['cn', CNX, 0.25]]) {
    const k2 = P(t, a, 0.6, back); O[k].position.set(x, 1.25 - (1 - k2) * 1.0, -0.2); fade(O[k], P(t, a, 0.3));
    for (const m of O[k].userData.labs) m.opacity = P(t, a, 0.3);
  }
  O.us.userData.mat.emissiveIntensity = 0.6 + 0.9 * (pulse(t, c.chips, 0.9) + pulse(t, c.nvidia, 0.7));
  O.cn.userData.mat.emissiveIntensity = 0.6 + 0.9 * (pulse(t, c.materials, 0.9) + pulse(t, c.rare, 0.9) + pulse(t, c.pct, 0.8));
  const rails = P(t, 0.3, 0.5); O.railU.material.opacity = rails; O.railL.material.opacity = P(t, c.lever - 0.2, 0.5);

  // ---------- chip flow
  const chipOn = P(t, 0.35, 0.4) * (1 - P(t, c.end - 0.3, 0.5));
  const gateU = c.paused + 0.1;
  O.chip.visible = O.die.visible = chipOn > 0.01;
  for (let i = 0; i < NC; i++) {
    const o = lane(t, i, NC, 0.32, gateU, 1, USX + 0.4, CNX - 0.4, UPY - 0.12, _p) * chipOn;
    _s.setScalar(Math.max(0.0001, o)); _q.identity(); O.chip.setMatrixAt(i, _m.compose(_p, _q, _s));
    _p.y += 0.045; O.die.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  O.chip.instanceMatrix.needsUpdate = O.die.instanceMatrix.needsUpdate = true;
  O.chip.material.emissiveIntensity = 0.35 + 0.8 * pulse(t, c.compliant, 0.9);

  // ---------- Dy flow (starts when rare earths are introduced, gated at "no ... oxide")
  const dyOn = P(t, c.rare, 0.5) * (1 - P(t, c.end - 0.3, 0.5));
  const gateL = c.no + 0.1;
  O.dy.visible = dyOn > 0.01;
  for (let i = 0; i < NR; i++) {
    const o = lane(t + 3, i, NR, 0.3, gateL + 3, -1, CNX - 0.4, USX + 0.4, LOY - 0.08, _p) * dyOn;
    _q.setFromEuler(new THREE.Euler(t * 1.5 + i, t * 2 + i, 0)); _s.setScalar(Math.max(0.0001, o * (1 + 0.25 * pulse(t, c.dy, 0.8))));
    O.dy.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  O.dy.instanceMatrix.needsUpdate = true;
  _col.set(0x7c3aed).lerp(_c2.set(0xff6a00), win(t, c.hot - 0.1, c.refine, 0.3, 0.4)); O.dy.material.emissive.copy(_col);

  // ---------- gates slam down
  for (const [g, gt, out] of [[O.gateU, gateU, c.end - 0.3], [O.gateL, gateL, c.end - 0.3]]) {
    const k = P(t, gt - 0.25, 0.25, (x) => x * x); const land = pulse(t, gt, 0.5);
    g.position.set(0, g.userData.y + (1 - k) * 1.4, 0.35); g.scale.set(1 + land * 0.2, 1 - land * 0.15, 1);
    fade(g, P(t, gt - 0.25, 0.1) * (1 - P(t, out, 0.4))); g.userData.mat.emissiveIntensity = 0.6 + 1.5 * land + 0.6 * pulse(t, c.weapons, 0.9);
  }

  // ---------- hero chip (hook)
  const hv = win(t, 0.15, c.reuters - 0.2, 0.4, 0.5);
  O.hero.position.set(0, 1.35 + Math.sin(t * 1.3) * 0.04, 1.3); O.hero.rotation.set(0.55, t * 0.5, 0); O.hero.scale.setScalar(0.6 + 0.4 * P(t, 0.15, 0.5, back));
  fade(O.hero, hv); O.heroDie.material.opacity = hv; O.hero.userData.ht.opacity = hv;
  _col.set(0x166534).lerp(_c2.set(0x991b1b), P(t, c.paused + 0.1, 0.3)); O.hero.userData.mat.emissive.copy(_col);

  // ---------- magnet (heats up at "hot")
  const mv = win(t, c.magnets - 0.15, c.refine + 0.4, 0.35, 0.4);
  O.mag.visible = mv > 0.01; O.mag.position.set(CNX - 0.05, LOY + 0.55, 0.75); O.mag.scale.setScalar(Math.max(0.001, mv * 0.9)); O.mag.rotation.y = Math.sin(t) * 0.3;
  O.mag.userData.mm.emissiveIntensity = 1.6 * win(t, c.hot - 0.1, c.refine, 0.3, 0.4);
  O.mag.children.forEach((ch) => { ch.material.opacity = mv; });

  $('flash').style.opacity = pulse(t, gateU, 0.5) * 0.22 + pulse(t, gateL, 0.5) * 0.18 + pulse(t, c.weapons, 0.5) * 0.14;

  // ---------- tags
  const g = O.t;
  pop(g.paused, t, gateU, c.reuters - 0.1); pop(g.allowed, t, c.allows, c.reuters - 0.1);
  pop(g.l20, t, c.l20, c.wash - 0.1);
  pop(g.dy, t, c.dy, c.refine + 0.3); pop(g.hot, t, c.hot, c.no - 0.1); pop(g.nody, t, gateL, c.trend - 0.1);
  pop(g.usc, t, c.chips, c.jan - 0.1); pop(g.cnc, t, c.materials, c.jan - 0.1); pop(g.weap, t, c.weapons, c.jan - 0.1);
  for (const tg of tags) placeTag(tg);

  // ---------- headline (hook)
  $('head').style.opacity = win(t, 0.12, c.reuters - 0.25, 0.25, 0.3);
  $('hk').style.opacity = P(t, 0.12, 0.3);
  const h1 = P(t, c.nvidia - 0.05, 0.4, back); $('hl').style.transform = `scale(${0.6 + 0.4 * h1})`; $('hl').style.opacity = P(t, c.nvidia - 0.05, 0.15);
  const h2 = P(t, gateU - 0.05, 0.35, back); $('hl2').style.opacity = P(t, gateU - 0.05, 0.12); $('hl2').style.transform = `scale(${0.5 + 0.5 * h2})`;

  // ---------- news / fact cards
  let tv = 0, ttl = '', body = '';
  if (t >= c.reuters && t < c.lever) {
    tv = win(t, c.reuters + 0.1, c.lever - 0.3);
    if (t < c.wash) {
      ttl = 'Reuters · Dec 15, 2026';
      body = `<span class="ye">${esc(typed('Nvidia pauses China shipments', t, c.reuters + 0.2, 0.9))}</span>\n`;
      body += t >= c.compliant ? `of several <span class="gr">export-compliant</span>\n` : '\n';
      body += t >= c.l20 ? `<span class="cy">AI chips</span> <span class="d">(per two sources)</span>\n` : '\n';
      body += t >= c.reason ? `<span class="d">reason:</span> <span class="or">not disclosed</span>` : '';
    } else {
      ttl = 'Washington';
      body = `<span class="d">pressure on Nvidia</span>\n`;
      body += t >= c.smuggling - 0.1 ? `<span class="rd">▸</span> chip-smuggling probe <span class="d">(DOJ)</span>\n` : '\n';
      body += t >= c.congress - 0.1 ? `<span class="rd">▸</span> chip export bills\n` : '\n';
      body += t >= c.bills ? `  <span class="d">status:</span> <span class="or">still debated</span>` : '';
    }
  } else if (t >= c.jan && t < c.end) {
    tv = win(t, c.jan + 0.1, c.end - 0.3); ttl = 'China · Ministry of Commerce';
    body = `<span class="ye">${esc(typed('January 10, 2027', t, c.jan + 0.2, 0.6))}</span>\n`;
    body += t >= c.pause - 0.1 ? `pause on wider rare-earth\n` : '\n';
    body += t >= c.endw - 0.3 ? `export controls <span class="rd">set to end</span>` : '';
  }
  const te = $('term'); te.style.opacity = tv; te.style.transform = `translateY(${(1 - tv) * -30}px) scale(${0.96 + 0.04 * tv})`;
  if (tv > 0) { $('tt').textContent = ttl; $('tp').innerHTML = body; }

  // ---------- Dy panel
  let lv = 0;
  const row = (n, on, ic, icc, nm, amt, ac) => {
    $('r' + n).style.opacity = on; $('r' + n).style.transform = `translateX(${(1 - on) * 40}px)`;
    $('i' + n).textContent = ic; $('i' + n).style.color = icc; $('n' + n).textContent = nm; $('a' + n).textContent = amt; $('a' + n).style.color = ac;
  };
  if (t >= c.refine && t < c.trend) {
    lv = win(t, c.refine + 0.05, c.trend - 0.3);
    row(1, P(t, c.pct - 0.1, 0.3, back), '●', '#ff5a5a', 'refined in China', '~98%', '#ff5a5a');
    row(2, P(t, c.oxide, 0.3, back), '✖', '#ff5a5a', 'Dy oxide to U.S.', 'none since 2025', '#ffd84a');
  }
  const le = $('cmp'); le.style.opacity = lv; le.style.transform = `translateY(${(1 - lv) * -30}px)`;

  // ---------- takeaway
  $('fin').style.opacity = P(t, c.end - 0.2, 0.3);
  const fa = P(t, c.end - 0.2, 0.4, back); $('fa').style.transform = `scale(${0.8 + 0.2 * fa})`;
  for (const [id, a2] of [['fp1', c.supply - 0.1], ['fp2', c.chain - 0.05]]) { const k = P(t, a2, 0.35, back); $(id).style.opacity = P(t, a2, 0.12); $(id).style.transform = `scale(${0.6 + 0.4 * k})`; }
  $('fch').style.opacity = P(t, c.chain + 0.5, 0.4);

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
  const L = V(0, 1.7, 0);
  KEYS = [
    { t0: 0, t1: 0, pos: V(-0.3, 2.6, 7.8), look: V(0, 1.6, 0) },
    { t0: 0, t1: c.reuters, pos: V(0.3, 2.4, 8.6), look: L, e: (k) => k * (2 - k) },
    { t0: c.reuters - 0.2, t1: c.reuters + 1.2, pos: V(-0.4, 2.9, 9.0), look: V(0, 2.0, 0) },
    { t0: c.wash - 0.2, t1: c.wash + 1.2, pos: V(0.4, 2.6, 9.0), look: V(0, 1.9, 0) },
    { t0: c.lever - 0.2, t1: c.lever + 1.2, pos: V(0.45, 1.9, 8.6), look: V(0.1, 1.5, 0) },
    { t0: c.refine - 0.2, t1: c.refine + 1.2, pos: V(-0.4, 2.2, 9.0), look: V(0, 1.5, 0) },
    { t0: c.trend - 0.2, t1: c.trend + 1.4, pos: V(0.0, 2.4, 9.4), look: L },
    { t0: c.jan - 0.2, t1: c.jan + 1.2, pos: V(0.4, 2.2, 9.2), look: V(0, 1.6, 0) },
    { t0: c.end - 0.2, t1: c.end + 1.6, pos: V(0.0, 3.0, 10.2), look: V(0, 1.6, 0) },
  ];
  frame(0);
  return C.duration;
};
window.renderFrame = (t) => frame(t);
