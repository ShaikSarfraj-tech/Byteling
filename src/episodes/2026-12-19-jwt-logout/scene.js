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
const PH = V(-1.3, 1.75, 0.3);           // your browser (phone)
const AT = V(-1.3, 0.42, 0.5);           // attacker
const SV = V(1.3, 2.05, 0);               // API server
const KS = V(1.3, 0.62, 0);               // database / token store under the server
const A = V(-0.75, 2.0, 0.6), B = V(0.65, 2.05, 0.6);    // browser → server lane
const A2 = V(-0.7, 0.6, 0.8), B2 = V(0.65, 1.75, 0.6);   // attacker → server lane

function tokenMesh(w = 1.0, h = 0.3) {
  const g = new THREE.Group(); const parts = [];
  const seg = [[0.26, 0xfb015b, 'HDR'], [0.42, 0xd63aff, 'PAYLOAD'], [0.32, 0x00b9f1, 'SIG']];
  let x = -w / 2;
  for (const [f, col, lb] of seg) {
    const sw = w * f - 0.02; const s = slab(sw, h, 0.1, col, { label: lb, labelColor: '#ffffff', edge: 0xffffff, emissive: col, labelH: h * 0.38, mono: true });
    s.userData.mat.emissiveIntensity = 0.35; s.position.x = x + sw / 2; x += w * f; g.add(s); parts.push(s);
  }
  g.userData = { parts }; return g;
}
const fadeTok = (g, o) => { g.visible = o > 0.004; for (const p of g.userData.parts) fade(p, o); };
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

  // your browser
  add('phone', slab(1.0, 1.7, 0.12, 0x111a2e, { edge: 0x9fc4ff }));
  O.scr = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.48), new THREE.MeshBasicMaterial({ color: 0x0b1324, transparent: true }));
  O.scr.position.z = 0.065; O.phone.add(O.scr);
  O.who = textPlane('Signed in', { h: 0.14, color: '#c9d4ea' }); O.who.position.set(0, 0.5, 0.07); O.phone.add(O.who);
  O.whoOut = textPlane('Signed out', { h: 0.14, color: '#8fa3c8' }); O.whoOut.position.set(0, 0.5, 0.07); O.phone.add(O.whoOut);
  O.outBtn = slab(0.7, 0.24, 0.04, 0x7f1d1d, { label: 'LOG OUT', labelColor: '#ffffff', edge: 0xfca5a5, emissive: 0x7f1d1d, labelH: 0.12 });
  O.outBtn.position.set(0, -0.5, 0.09); O.phone.add(O.outBtn);
  O.ripple = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 40), new THREE.MeshBasicMaterial({ color: 0x9ff3ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  O.ripple.position.set(0, -0.5, 0.13); O.phone.add(O.ripple);
  O.tok = tokenMesh(0.82, 0.26); scene.add(O.tok);               // the browser's own token

  // attacker
  add('att', slab(1.0, 0.5, 0.3, 0x450a0a, { label: 'ATTACKER', labelColor: '#fecaca', edge: 0xff5a5a, emissive: 0x7f1d1d, labelH: 0.16 }));
  O.tokA = tokenMesh(0.82, 0.26); scene.add(O.tokA);              // the stolen copy

  // server + store
  add('server', slab(1.35, 1.05, 1.0, 0x1e3a5f, { label: 'API SERVER', labelColor: '#d5fbff', edge: 0x5ee6ff, emissive: 0x0e3a5f, labelH: 0.17 }));
  O.led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.03), new THREE.MeshBasicMaterial({ color: 0x4ade80 })); O.led.position.set(0, -0.3, 0.52); O.server.add(O.led);
  add('store', new THREE.Group());
  const smat = new THREE.MeshStandardMaterial({ color: 0x3b2a66, roughness: 0.4, metalness: 0.3, emissive: 0x3b2a66, emissiveIntensity: 0.5, transparent: true });
  for (let k = 0; k < 3; k++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 48), smat); d.position.y = -0.24 + k * 0.24; O.store.add(d); }
  O.sl = {};
  for (const [k, txt] of [['db', 'DATABASE'], ['rt', 'REFRESH TOKENS'], ['dl', 'DENYLIST']]) {
    const p = textPlane(txt, { h: 0.13, color: '#e9ddff' }); p.position.set(0, 0.0, 0.64); O.store.add(p); O.sl[k] = p;
  }
  O.store.userData = { mat: smat };
  O.rt = slab(0.6, 0.18, 0.12, 0x166534, { label: 'refresh', labelColor: '#ffffff', edge: 0x86efac, emissive: 0x166534, labelH: 0.1, mono: true }); scene.add(O.rt);
  O.rtX = textPlane('✖', { h: 0.42, color: '#ff5a5a' }); scene.add(O.rtX);
  O.dlE = slab(0.6, 0.18, 0.12, 0x7f1d1d, { label: 'token #9f2c', labelColor: '#ffffff', edge: 0xfca5a5, emissive: 0x7f1d1d, labelH: 0.1, mono: true }); scene.add(O.dlE);

  // packet (carries a token) + shatter fragments
  O.pk = tokenMesh(0.82, 0.26); scene.add(O.pk);
  O.frag = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: 0xd63aff }), 18); scene.add(O.frag);
  // expiry ring around the server (time left)
  O.clock = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 64, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, side: THREE.DoubleSide }));
  scene.add(O.clock);

  const cyan = '#5ee6ff', grn = '#4ade80', red = '#ff5a5a', yel = '#ffd84a', pur = '#b79cff';
  O.t = {
    ok0: tag('✓ 200 OK', V(SV.x, SV.y + 0.62, 0.5), { color: grn, cls: 'big' }),
    sig: tag('signature ✓', V(-0.05, 1.45, 0.9), { color: cyan, ay: 0 }),
    exp: tag('expiry ✓', V(-0.05, 1.12, 0.9), { color: yel, ay: 0 }),
    nodb: tag('no DB lookup', V(KS.x, KS.y - 0.25, 0.7), { color: pur, ay: 0 }),
    fast: tag('⚡ fast', V(-0.05, 0.62, 0.9), { color: yel, cls: 'big', ay: 0 }),
    del: tag('deleted on your device only', V(PH.x + 0.3, PH.y + 1.05, 0.5), { color: '#c9d4ea' }),
    copy: tag('copied token', V(AT.x, AT.y - 0.35, 0.6), { color: red, ay: 0 }),
    valid: tag('signature valid ✓', V(SV.x, SV.y + 0.62, 0.5), { color: grn }),
    inn: tag('attacker is in', V(-0.05, 1.12, 0.9), { color: red, cls: 'big', ay: 0 }),
    rtag: tag('tracked on the server', V(KS.x, KS.y - 0.25, 0.7), { color: grn, ay: 0 }),
    rev: tag('revoked on logout', V(KS.x, KS.y - 0.25, 0.7), { color: red, ay: 0 }),
    dchk: tag('on the denylist?', V(KS.x, KS.y - 0.25, 0.7), { color: pur, ay: 0 }),
    rej: tag('✖ 401 rejected', V(SV.x, SV.y + 0.62, 0.5), { color: red, cls: 'big' }),
  };
}
const lane = (k, from, to, out) => out.lerpVectors(from, to, k).setY(lerp(from.y, to.y, k) + Math.sin(k * Math.PI) * 0.45);

// ───────────────────────── per-frame
const _col = new THREE.Color(), _c2 = new THREE.Color();
const pulse = (t, a, d = 0.7) => P(t, a, 0.12) * (1 - P(t, a + 0.12, d));
let PK;

function frame(t) {
  const c = C;
  const [cp, cl] = camAt(t); camera.position.copy(cp); camera.lookAt(cl); camera.updateMatrixWorld(true);
  O.dust.rotation.y = t * 0.012;

  // ---------- browser
  const ph = P(t, 0.05, 0.5, back);
  O.phone.position.set(PH.x, PH.y + (1 - ph) * -0.5, PH.z); O.phone.rotation.y = 0.18 + Math.sin(t * 0.6) * 0.03; fade(O.phone, P(t, 0.05, 0.25));
  const signedOut = (t >= c.out && t < c.intro) || t >= c.deletes;
  O.who.visible = !signedOut; O.whoOut.visible = signedOut; O.outBtn.visible = !signedOut;
  O.outBtn.userData.mat.emissiveIntensity = 0.6 + 1.6 * (pulse(t, c.out - 0.15, 0.4) + pulse(t, c.deletes - 0.2, 0.4));
  let rip = 0; for (const a of [c.out - 0.15, c.deletes - 0.2]) if (t >= a && t < a + 0.5) rip = P(t, a, 0.5);
  O.ripple.visible = rip > 0 && rip < 1; O.ripple.scale.setScalar(1 + rip * 3.5); O.ripple.material.opacity = (1 - rip) * 0.9;

  // browser's token: sits on the phone screen; big & centred during the intro
  const big = win(t, c.intro + 0.1, c.req + 0.2, 0.6, 0.6);
  const tp = V(PH.x, PH.y + 0.05, PH.z + 0.12).lerp(V(-0.3, 2.25, 1.6), eio(big));
  O.tok.position.copy(tp); O.tok.scale.setScalar(1 + 0.45 * eio(big)); O.tok.rotation.set(0, Math.sin(t * 1.2) * 0.25 * big + 0.18 * (1 - big), 0);
  // separate the three parts a little while they are being named
  const spread = big * 0.07; O.tok.userData.parts.forEach((p, i) => { p.position.y = (i - 1) * 0 + (i === 0 ? 1 : i === 1 ? 0 : -1) * 0; p.position.z = 0; p.position.y = 0; p.scale.setScalar(1); });
  O.tok.userData.parts[0].position.x = -0.82 / 2 + 0.82 * 0.13 - spread;
  O.tok.userData.parts[2].position.x = 0.82 / 2 - 0.82 * 0.16 + spread;
  const hi = [pulse(t, c.jwt, 0.8), pulse(t, c.uid, 0.8) + pulse(t, c.expiry, 0.8), pulse(t, c.sig, 0.8)];
  O.tok.userData.parts.forEach((p, i) => { p.userData.mat.emissiveIntensity = 0.35 + 1.2 * hi[i]; });
  const gone0 = t >= c.out + 0.1 && t < c.intro; const gone1 = t >= c.deletes;
  fadeTok(O.tok, P(t, 0.15, 0.3) * (gone0 ? 0 : 1) * (gone1 ? 0 : 1) * (1 - win(t, PK.r1, PK.r1 + PK.r1d, 0.15, 0.15) * 0));

  // ---------- attacker + stolen copy
  const atOn = Math.max(win(t, c.stolen - 0.1, c.intro - 0.1, 0.4, 0.4), win(t, c.copied - 0.3, c.end - 0.2, 0.4, 0.4));
  const ai = P(t, c.stolen - 0.1, 0.45, back) * (t < c.intro ? 1 : 0) + P(t, c.copied - 0.3, 0.45, back) * (t >= c.intro ? 1 : 0);
  O.att.position.set(AT.x, AT.y + (1 - ai) * -0.4, AT.z); O.att.rotation.y = 0.2; fade(O.att, atOn);
  O.att.userData.mat.emissiveIntensity = 0.6 + 0.4 * Math.sin(t * 4);
  O.tokA.position.set(AT.x, AT.y + 0.42, AT.z + 0.1); O.tokA.rotation.y = 0.2; fadeTok(O.tokA, atOn);

  // ---------- server + store
  const sv = P(t, 0.3, 0.6, back);
  O.server.position.set(SV.x, SV.y + (1 - sv) * 1.2, SV.z); O.server.rotation.y = -0.18 + Math.sin(t * 0.5) * 0.03; fade(O.server, P(t, 0.3, 0.3));
  const ok = pulse(t, c.works + 0.2, 0.8) + pulse(t, c.sig2, 0.6) + pulse(t, c.exp2, 0.6) + pulse(t, c.valid, 0.8) + pulse(t, c.lets, 0.8);
  const bad = pulse(t, c.check + 0.2, 1.2);
  _col.set(0x0e3a5f).lerp(_c2.set(0x16a34a), clamp(ok)).lerp(_c2.set(0xb91c1c), clamp(bad)); O.server.userData.mat.emissive.copy(_col);
  O.server.userData.mat.emissiveIntensity = 0.6 + ok + bad; O.led.material.color.set(bad > 0.1 ? 0xff3b3b : 0x4ade80);
  const st = P(t, c.req + 0.2, 0.6, back);
  O.store.visible = st > 0.01; O.store.position.set(KS.x, KS.y + (1 - st) * -0.6, KS.z); O.store.scale.setScalar(Math.max(0.001, st)); O.store.rotation.y = -0.18;
  const dim = win(t, c.db - 0.1, c.catch, 0.3, 0.4);
  O.store.userData.mat.opacity = st * (1 - 0.65 * dim);
  O.store.userData.mat.emissiveIntensity = 0.5 + 1.2 * (pulse(t, c.tracks, 0.8) + pulse(t, c.check - 0.1, 0.9));
  const lab = t < c.refresh ? 'db' : t < c.deny ? 'rt' : 'dl';
  for (const k in O.sl) O.sl[k].material.opacity = k === lab ? st * (1 - 0.6 * dim) : 0;

  // refresh token stored, then revoked
  const rin = P(t, c.rtok, 0.8, eio), rout = P(t, c.deny - 0.2, 0.4);
  O.rt.position.set(lerp(-0.2, KS.x, rin), lerp(2.6, KS.y + 0.42, rin), 0.7); fade(O.rt, P(t, c.rtok - 0.1, 0.2) * (1 - rout));
  const rv = P(t, c.revoke + 0.1, 0.3, back);
  _col.set(0x166534).lerp(_c2.set(0x52525b), rv); O.rt.userData.mat.color.copy(_col); O.rt.userData.mat.emissive.copy(_col);
  O.rtX.position.set(KS.x, KS.y + 0.45, 0.82); O.rtX.scale.setScalar(Math.max(0.001, rv)); O.rtX.material.opacity = rv * (1 - rout); O.rtX.visible = rv > 0.01 && rout < 1;
  // denylist entry
  const di = P(t, c.denylist, 0.6, eio);
  O.dlE.position.set(lerp(-0.2, KS.x, di), lerp(2.6, KS.y + 0.42, di), 0.7); fade(O.dlE, P(t, c.denylist - 0.1, 0.2) * (1 - P(t, c.end - 0.3, 0.4)));
  O.dlE.userData.mat.emissiveIntensity = 0.6 + 1.4 * pulse(t, c.check, 0.9);

  // ---------- packets: [start, dur, from, to, rejectAt]
  let pk = null; for (const p of PK.list) if (t >= p[0] - 0.25 && t < p[0] + p[1] + 0.35) pk = p;
  if (pk) {
    const [a, d, from, to, rej] = pk; const k = eio(clamp((t - a) / d)); lane(k, from, to, O.pk.position); O.pk.rotation.set(0, 0, Math.sin(k * Math.PI) * 0.1);
    let o = P(t, a - 0.25, 0.25) * (1 - P(t, a + d, 0.3)); if (rej && t >= rej) o = 0; fadeTok(O.pk, o); O.pk.scale.setScalar(1 - 0.3 * P(t, a + d, 0.3));
  } else fadeTok(O.pk, 0);
  // fragments: browser token deleted, and the rejected attacker request
  O.frag.visible = false;
  for (const [t0, base, col] of [[c.deletes, V(PH.x, PH.y + 0.05, PH.z + 0.12), 0xd63aff], [PK.rej, B2.clone(), 0xff5a5a]]) {
    const sh = clamp((t - t0) / 1.2); if (t < t0 || sh >= 1) continue;
    O.frag.visible = true;
    for (let i = 0; i < 18; i++) {
      const dir = V(rnd(i) - 0.5, rnd(i + 40) - 0.2, rnd(i + 80) - 0.3).normalize();
      _p.copy(base).addScaledVector(dir, eout(sh) * 0.9); _p.y -= sh * sh * 1.2;
      _q.setFromEuler(new THREE.Euler(t * 4 + i, t * 3 + i * 2, 0)); _s.setScalar(Math.max(0.0001, 1 - sh));
      O.frag.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    O.frag.instanceMatrix.needsUpdate = true; O.frag.material.color.set(sh < 0.12 ? 0xffffff : col);
  }

  // expiry clock ring next to the attacker's token: a lot of time left → shrinks to minutes
  const ck = win(t, c.expires - 0.1, c.refresh - 0.1, 0.4, 0.4);
  O.clock.visible = ck > 0.01; O.clock.position.set(AT.x + 0.75, AT.y + 0.42, AT.z + 0.15); O.clock.scale.setScalar(Math.max(0.001, ck * 1.1));
  const left = t < c.minutes ? 0.92 : lerp(0.92, 0.08, P(t, c.minutes, 0.8, eio));
  O.clock.geometry.dispose(); O.clock.geometry = new THREE.RingGeometry(0.2, 0.27, 64, 1, Math.PI / 2, -Math.PI * 2 * left);
  O.clock.material.color.set(left > 0.5 ? 0xff5a5a : 0x4ade80); O.clock.material.opacity = ck;

  $('flash').style.opacity = pulse(t, c.works + 0.2, 0.5) * 0.14 + pulse(t, c.lets, 0.5) * 0.2 + pulse(t, c.check + 0.2, 0.6) * 0.12;

  // ---------- tags
  const g = O.t;
  pop(g.ok0, t, c.works + 0.2, c.intro - 0.15);
  pop(g.sig, t, c.sig2, c.catch - 0.2); pop(g.exp, t, c.exp2, c.catch - 0.2);
  pop(g.nodb, t, c.db, c.catch - 0.2); pop(g.fast, t, c.fast, c.catch - 0.2);
  pop(g.del, t, c.deletes + 0.1, c.att - 0.1); pop(g.copy, t, c.copied, c.valid - 0.1);
  pop(g.valid, t, c.valid, c.fix - 0.2); pop(g.inn, t, c.lets, c.fix - 0.2);
  pop(g.rtag, t, c.tracks, c.revoke - 0.05); pop(g.rev, t, c.revoke + 0.1, c.deny - 0.2);
  pop(g.dchk, t, c.check - 0.5, c.end - 0.2); pop(g.rej, t, c.check + 0.2, c.end - 0.2);
  for (const tg of tags) placeTag(tg);

  // ---------- headline (hook)
  $('head').style.opacity = win(t, 0.12, c.intro - 0.25, 0.25, 0.3);
  $('hk').style.opacity = P(t, c.out - 0.1, 0.3);
  const h1 = P(t, c.stolen - 0.05, 0.4, back); $('hl').style.transform = `scale(${0.6 + 0.4 * h1})`; $('hl').style.opacity = P(t, c.stolen - 0.05, 0.15);
  const h2 = P(t, c.works + 0.15, 0.35, back); $('hl2').style.opacity = P(t, c.works + 0.15, 0.12); $('hl2').style.transform = `scale(${0.5 + 0.5 * h2})`;

  // ---------- decoded token / denylist card
  let tv = 0, ttl = '', body = '';
  if (t >= c.intro && t < c.catch) {
    tv = win(t, c.jwt - 0.1, c.catch - 0.3); ttl = 'JWT · header.payload.signature';
    const raw = 'eyJhbGciOi…<b>.</b>eyJzdWIiOi…<b>.</b>SflKxwRJ…';
    body = `<span style="color:#fb015b">eyJhbGciOi…</span><span class="d">.</span><span style="color:#d63aff">eyJzdWIiOi…</span><span class="d">.</span><span style="color:#00b9f1">${t >= c.sig - 0.1 ? 'SflKxwRJSM…' : ''}</span>\n`;
    body += t >= c.uid - 0.1 ? `<span class="d">"sub":</span> <span class="ye">"user_42"</span>\n` : '\n';
    body += t >= c.expiry - 0.1 ? `<span class="d">"exp":</span> <span class="or">in 7 days</span>\n` : '\n';
    body += t >= c.sig ? `<span class="cy">signed with the server's key</span>` : '';
  } else if (t >= c.deny && t < c.end) {
    tv = win(t, c.deny + 0.15, c.end - 0.3); ttl = 'every request';
    body = `<span class="gr">1</span> verify signature + expiry\n`;
    body += t >= c.denylist ? `<span class="gr">2</span> token on the <span class="rd">denylist</span>?\n` : '\n';
    body += t >= c.check + 0.2 ? `   <span class="rd">yes → 401 Unauthorized</span>` : '';
  }
  const te = $('term'); te.style.opacity = tv; te.style.transform = `translateY(${(1 - tv) * -30}px) scale(${0.96 + 0.04 * tv})`;
  if (tv > 0) { $('tt').textContent = ttl; $('tp').innerHTML = body; }

  // ---------- stolen-token panel
  let lv = 0;
  const row = (n, on, ic, icc, nm, amt, ac) => {
    $('r' + n).style.opacity = on; $('r' + n).style.transform = `translateX(${(1 - on) * 40}px)`;
    $('i' + n).textContent = ic; $('i' + n).style.color = icc; $('n' + n).textContent = nm; $('a' + n).textContent = amt; $('a' + n).style.color = ac;
  };
  if (t >= c.att && t < c.refresh) {
    lv = win(t, c.valid - 0.2, c.refresh - 0.3);
    $('lh').textContent = t < c.fix ? 'Stolen access token' : 'Fix 1 · short-lived access tokens';
    const shortk = P(t, c.minutes, 0.3);
    row(1, P(t, c.valid, 0.3, back), '✓', '#4ade80', 'server accepts it', 'yes', '#ff5a5a');
    row(2, P(t, c.expires, 0.3, back), '⏱', shortk > 0.5 ? '#4ade80' : '#ffd84a', 'useful to attacker', shortk > 0.5 ? '≤ 15 min' : '7 days', shortk > 0.5 ? '#4ade80' : '#ff5a5a');
  }
  const le = $('cmp'); le.style.opacity = lv; le.style.transform = `translateY(${(1 - lv) * -30}px)`;

  // ---------- takeaway
  $('fin').style.opacity = P(t, c.end - 0.2, 0.3);
  const fa = P(t, c.end - 0.2, 0.4, back); $('fa').style.transform = `scale(${0.8 + 0.2 * fa})`;
  for (const [id, a2] of [['fp1', c.back + 0.3], ['fp2', c.expire - 0.05]]) { const k = P(t, a2, 0.35, back); $(id).style.opacity = P(t, a2, 0.12); $(id).style.transform = `scale(${0.6 + 0.4 * k})`; }
  $('fch').style.opacity = P(t, c.fastE + 0.4, 0.4);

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
  PK = {
    rej: c.check + 0.2, r1: 0, r1d: 0,
    list: [
      [c.works - 0.75, 0.9, A2, B2, 0],                         // hook: stolen token gets in
      [c.req + 0.25, c.sig2 - c.req - 0.25, A, B, 0],           // normal request
      [c.copied + 0.5, c.lets - c.copied - 0.5, A2, B2, 0],     // attacker request accepted
      [c.check - 0.8, 0.95, A2, B2, c.check + 0.2],             // attacker blocked by the denylist
    ],
  };
  const L = V(0, 1.6, 0);
  KEYS = [
    { t0: 0, t1: 0, pos: V(-0.4, 2.2, 8.3), look: V(-0.3, 1.5, 0) },
    { t0: 0, t1: c.intro, pos: V(0.3, 2.1, 8.9), look: L, e: (k) => k * (2 - k) },
    { t0: c.intro - 0.2, t1: c.intro + 1.2, pos: V(-0.2, 2.6, 8.7), look: V(0, 1.9, 0) },
    { t0: c.req - 0.2, t1: c.req + 1.2, pos: V(0.4, 2.3, 9.2), look: L },
    { t0: c.catch - 0.2, t1: c.catch + 1.2, pos: V(-0.45, 2.2, 8.9), look: L },
    { t0: c.att - 0.2, t1: c.att + 1.2, pos: V(-0.3, 2.0, 9.1), look: V(0, 1.4, 0) },
    { t0: c.fix - 0.2, t1: c.fix + 1.2, pos: V(0.4, 2.4, 9.2), look: V(0, 1.4, 0) },
    { t0: c.refresh - 0.2, t1: c.refresh + 1.2, pos: V(0.45, 2.1, 8.8), look: V(0.1, 1.4, 0) },
    { t0: c.deny - 0.2, t1: c.deny + 1.2, pos: V(-0.4, 2.3, 9.1), look: V(0, 1.4, 0) },
    { t0: c.end - 0.2, t1: c.end + 1.6, pos: V(0.4, 3.2, 10.1), look: V(0, 1.6, 0) },
  ];
  frame(0);
  return C.duration;
};
window.renderFrame = (t) => frame(t);
