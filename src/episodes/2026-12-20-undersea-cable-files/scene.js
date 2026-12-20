// Documentary "case file" short: atlas maps, a case-file book, an evidence board with red string.
// Deterministic, time-driven: window.renderFrame(t) draws the exact frame for time t.
import * as THREE from '/node_modules/three/build/three.module.js';

const EP = new URLSearchParams(location.search).get('ep');
const W = 1080, H = 1920, VOFF = 120;
const $ = (id) => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const eio = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const eout = (k) => 1 - Math.pow(1 - k, 3);
const back = (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const P = (t, a, d = 0.5, e = eout) => e(clamp((t - a) / d));
const win = (t, a, b, fi = 0.35, fo = 0.35) => Math.min(P(t, a, fi), 1 - P(t, b, fo));
const pulse = (t, a, d = 0.7) => P(t, a, 0.12) * (1 - P(t, a + 0.12, d));
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let C, T, GEO, renderer, scene, camera;
const O = {}, tags = [];

// ───────────────────────── canvas helpers
function canvasTex(cv) { const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; }
function planeFromCanvas(cv, w, h, { transparent = false } = {}) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTex(cv), transparent, fog: false }));
}
function woodCanvas(w, h, seed = 1, base = [74, 46, 28]) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d');
  cx.fillStyle = `rgb(${base})`; cx.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {                       // grain streaks
    const y = rnd(i * 3 + seed) * h, a = 0.04 + rnd(i * 7 + seed) * 0.12, dark = rnd(i + seed * 9) > 0.5;
    cx.strokeStyle = dark ? `rgba(20,10,4,${a})` : `rgba(255,220,170,${a * 0.5})`; cx.lineWidth = 1 + rnd(i * 5) * 4;
    cx.beginPath(); cx.moveTo(0, y);
    for (let x = 0; x <= w; x += 60) cx.lineTo(x, y + Math.sin(x * 0.004 + i) * 8 + Math.sin(x * 0.013 + i * 2) * 3);
    cx.stroke();
  }
  for (let i = 0; i < 14; i++) {                        // planks
    const y = (i / 14) * h; cx.fillStyle = 'rgba(10,5,2,.55)'; cx.fillRect(0, y, w, 3);
  }
  const g = cx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); cx.fillStyle = g; cx.fillRect(0, 0, w, h);
  return cv;
}
function paperCanvas(w, h, tint = '#efe6d2') {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d');
  cx.fillStyle = tint; cx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2500; i++) { cx.fillStyle = `rgba(90,70,40,${rnd(i) * 0.06})`; cx.fillRect(rnd(i + 5) * w, rnd(i + 9) * h, 2, 2); }
  const g = cx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.8); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(90,60,20,.25)');
  cx.fillStyle = g; cx.fillRect(0, 0, w, h); return cv;
}

// ───────────────────────── maps (equirectangular, lon scaled by cos(mid-latitude))
const REG = {
  world: { lon0: -180, lon1: 180, lat0: -62, lat1: 78, px: 4096, H: 14 },
  red: { lon0: 30, lon1: 49, lat0: 8.5, lat1: 31.5, px: 2048, H: 12 },
  bal: { lon0: 8, lon1: 31, lat0: 53, lat1: 66, px: 2048, H: 9 },
  hor: { lon0: 47, lon1: 62, lat0: 21, lat1: 31, px: 2048, H: 9 },
};
for (const r of Object.values(REG)) {
  r.k = r === REG.world ? 1 : Math.cos(((r.lat0 + r.lat1) / 2) * Math.PI / 180);
  r.aspect = ((r.lon1 - r.lon0) * r.k) / (r.lat1 - r.lat0); r.W = r.H * r.aspect;
}
const ll = (r, lon, lat, z = 0.02) => V(((lon - r.lon0) / (r.lon1 - r.lon0) - 0.5) * r.W, ((lat - r.lat0) / (r.lat1 - r.lat0) - 0.5) * r.H, z);

function mapCanvas(r, labels = []) {
  const pw = r.aspect >= 1 ? r.px : Math.round(r.px * r.aspect), ph = r.aspect >= 1 ? Math.round(r.px / r.aspect) : r.px;
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const cx = cv.getContext('2d');
  const X = (lon) => ((lon - r.lon0) / (r.lon1 - r.lon0)) * pw, Y = (lat) => (1 - (lat - r.lat0) / (r.lat1 - r.lat0)) * ph;
  // ocean
  const og = cx.createLinearGradient(0, 0, 0, ph); og.addColorStop(0, '#16384a'); og.addColorStop(1, '#0d2534');
  cx.fillStyle = og; cx.fillRect(0, 0, pw, ph);
  for (let i = 0; i < 6000; i++) { cx.fillStyle = `rgba(160,210,230,${rnd(i) * 0.05})`; cx.fillRect(rnd(i + 3) * pw, rnd(i + 7) * ph, 2, 2); }
  // graticule
  cx.strokeStyle = 'rgba(190,220,235,.10)'; cx.lineWidth = Math.max(1, pw / 1400);
  const step = r === REG.world ? 15 : 2;
  for (let lo = Math.ceil(r.lon0 / step) * step; lo <= r.lon1; lo += step) { cx.beginPath(); cx.moveTo(X(lo), 0); cx.lineTo(X(lo), ph); cx.stroke(); }
  for (let la = Math.ceil(r.lat0 / step) * step; la <= r.lat1; la += step) { cx.beginPath(); cx.moveTo(0, Y(la)); cx.lineTo(pw, Y(la)); cx.stroke(); }
  // land
  const path = (rings) => { for (const ring of rings) { ring.forEach(([lo, la], i) => (i ? cx.lineTo(X(lo), Y(la)) : cx.moveTo(X(lo), Y(la)))); cx.closePath(); } };
  cx.save(); cx.shadowColor = 'rgba(0,0,0,.55)'; cx.shadowBlur = pw / 120;
  cx.fillStyle = '#c8b68c'; cx.beginPath();
  for (const f of GEO.features) { const g = f.geometry; if (!g) continue; (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(path); }
  cx.fill('evenodd'); cx.restore();
  for (let i = 0; i < 9000; i++) { cx.fillStyle = `rgba(80,60,30,${rnd(i + 99) * 0.05})`; cx.fillRect(rnd(i + 13) * pw, rnd(i + 17) * ph, 3, 3); }
  cx.strokeStyle = 'rgba(70,52,28,.75)'; cx.lineWidth = Math.max(1.2, pw / 1100);
  for (const f of GEO.features) { const g = f.geometry; if (!g) continue; cx.beginPath(); (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(path); cx.stroke(); }
  // place names
  for (const [txt, lon, lat, size, col, ital] of labels) {
    cx.font = `${ital ? 'italic ' : ''}700 ${size}px Inter`; cx.fillStyle = col || 'rgba(60,44,22,.85)'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.save(); cx.letterSpacing = `${size * 0.12}px`; cx.fillText(txt, X(lon), Y(lat)); cx.restore();
  }
  return cv;
}
function line3(pts, color, width = 1) {
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, linewidth: width }));
  m.userData.n = pts.length; return m;
}
function tube(pts, r, color, emissive = 0) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
  const g = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 12), r, 8, false);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, fog: false }));
  m.userData.curve = curve; m.userData.count = g.index.count; return m;
}
const reveal = (m, k) => { m.geometry.setDrawRange(0, Math.floor(m.userData.count * clamp(k) / 6) * 6); m.visible = k > 0.001; };

// ───────────────────────── text plane / stamp
function textCanvas(lines, { w = 1024, h = 256, bg = null, border = null, font = '900 120px Inter', color = '#fff', lh = 1.1, rot = 0 } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d');
  if (bg) { cx.fillStyle = bg; cx.fillRect(0, 0, w, h); }
  if (border) { cx.strokeStyle = border; cx.lineWidth = 16; cx.strokeRect(14, 14, w - 28, h - 28); cx.lineWidth = 5; cx.strokeRect(36, 36, w - 72, h - 72); }
  cx.fillStyle = color; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines]; const fs = parseInt(font.match(/(\d+)px/)[1], 10);
  arr.forEach((ln, i) => { const [txt, f, col] = Array.isArray(ln) ? ln : [ln]; cx.font = f || font; cx.fillStyle = col || color; cx.fillText(txt, w / 2, h / 2 + (i - (arr.length - 1) / 2) * fs * lh); });
  if (border) { // worn ink
    cx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 1400; i++) { cx.fillStyle = `rgba(0,0,0,${rnd(i + 3) * 0.7})`; cx.fillRect(rnd(i) * w, rnd(i + 1) * h, 3 + rnd(i + 2) * 6, 2 + rnd(i + 4) * 4); }
  }
  return cv;
}
function stamp(txt, w, color = '#c1121f', sub) {
  const lines = sub ? [[txt, "900 150px 'Inter'"], [sub, "800 64px 'JetBrains Mono'"]] : [[txt, "900 170px 'Inter'"]];
  const cv = textCanvas(lines, { w: 1400, h: sub ? 420 : 320, border: color, color });
  const m = planeFromCanvas(cv, w, w * cv.height / cv.width, { transparent: true }); m.material.depthWrite = false; m.renderOrder = 9; return m;
}

// ───────────────────────── DOM: tags + red marker
function tag(html, pos, { color = '#e11d2a', cls = '', ax = 0.5, ay = 1 } = {}) {
  const el = document.createElement('div'); el.className = 'tag ' + cls; el.style.setProperty('--c', color); el.innerHTML = html;
  $('tags').appendChild(el); const o = { el, pos, ax, ay, o: 0, s: 1, dy: 0, rot: 0 }; tags.push(o); return o;
}
const _v = new THREE.Vector3();
const proj = (p) => { _v.copy(p).project(camera); return [(_v.x * 0.5 + 0.5) * W, (-_v.y * 0.5 + 0.5) * H]; };
function placeTag(g) {
  if (g.o < 0.01) { g.el.style.opacity = 0; return; }
  const [x, y0] = proj(g.pos); const y = y0 + g.dy;
  const w = g.el.offsetWidth, h = g.el.offsetHeight; const px = clamp(x - w * g.ax * g.s, 24, W - w * g.s - 24);
  g.el.style.opacity = g.o; g.el.style.transform = `translate(${px.toFixed(1)}px,${(y - h * g.ay * g.s).toFixed(1)}px) scale(${g.s.toFixed(3)}) rotate(${g.rot}deg)`;
}
const pop = (g, t, a, b = 1e9) => { const k = P(t, a, 0.32, back); g.o = Math.min(P(t, a, 0.15), 1 - P(t, b, 0.25)); g.s = 0.6 + 0.4 * k; g.dy = (1 - P(t, a, 0.4)) * 22; };

const marks = [];                     // hand-drawn red circles / crosses anchored to 3D points
function mark(kind, pos, r, a, b, d = 0.45) {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); $('marks').appendChild(p);
  const m = { kind, pos, r, a, b, d, p }; marks.push(m); return m;
}
function drawMark(m, t) {
  const o = 1 - P(t, m.b, 0.25); const k = P(t, m.a, m.d, (x) => x);
  if (t < m.a || o <= 0) { m.p.style.opacity = 0; return; }
  const [x, y] = proj(m.pos); const r = m.r; let d = '';
  if (m.kind === 'circle') {                 // slightly overshooting hand-drawn loop
    const n = 48, end = Math.floor(n * 1.12 * k);
    for (let i = 0; i <= end; i++) { const u = (i / n) * Math.PI * 2 - 0.6; const rr = r * (1 + 0.06 * Math.sin(i * 0.7)) * (1 + i / n * 0.08);
      d += `${i ? 'L' : 'M'}${(x + Math.cos(u) * rr * 1.15).toFixed(1)},${(y + Math.sin(u) * rr * 0.85).toFixed(1)}`; }
  } else {                                   // cross: two strokes
    const k1 = clamp(k * 2), k2 = clamp(k * 2 - 1);
    d = `M${x - r},${y - r}L${x - r + 2 * r * k1},${y - r + 2 * r * k1}`;
    if (k2 > 0) d += `M${x + r},${y - r}L${x + r - 2 * r * k2},${y - r + 2 * r * k2}`;
  }
  m.p.setAttribute('d', d); m.p.style.opacity = o;
}

// ───────────────────────── world
const SET = { world: V(0, 0, 0), red: V(100, 0, 0), bal: V(200, 0, 0), hor: V(300, 0, 0), board: V(400, 0, 0), desk: V(500, 0, 0) };
const CABLES_WORLD = [   // illustrative routes (not exact cable paths)
  [[-5.6, 36], [3, 37.6], [11, 37.4], [22, 34.2], [32.3, 31.4], [32.6, 29.6], [35, 26], [38.5, 20], [42, 14.8], [43.4, 12.6], [46, 12.2], [52, 13], [60, 15.5], [72.8, 19]],
  [[72.8, 19], [76, 9], [80, 5.5], [92, 5.5], [100, 3], [104, 1.3], [110, 4], [114.2, 22.3]],
  [[114.2, 22.3], [122, 25], [130, 31], [139.8, 35.2]],
  [[-74, 40.5], [-55, 44], [-35, 48], [-15, 50.5], [-5.5, 50.1]],
  [[-74, 40.5], [-66, 30], [-60, 15], [-48, 0], [-38.5, -8], [-43.2, -22.9]],
  [[-5.5, 50.1], [-10, 44], [-10, 36], [-17.4, 14.7], [-8, 4.5], [3.4, 6.4], [9, 2], [12, -6], [13, -20], [18.4, -33.9]],
  [[18.4, -33.9], [30, -32], [40, -22], [42, -10], [39.7, -4], [43, 3], [45.3, 2], [49, 9], [43.4, 12.6]],
  [[104, 1.3], [107, -5], [115.2, -8.6], [115.8, -32]],
  [[-122.4, 37.8], [-140, 30], [-157.8, 21.3]],
  [[-180, 24], [-157.8, 21.3]], [[180, 24], [160, 30], [139.8, 35.2]],
  [[10.5, 54.4], [14, 55], [18.5, 57.5], [22, 59.3], [24.9, 60.2]],
  [[43.4, 12.6], [51, 15], [57, 22], [56.5, 26.4], [52, 26.2], [50.6, 26.2]],
];
const RED_C = [  // three cables down the Red Sea (illustrative), labelled after AAE-1 / EIG / Seacom
  [[32.55, 29.6], [33.9, 27.4], [35.9, 24.4], [38.2, 20.6], [40.2, 17.0], [41.6, 14.9], [42.85, 13.25], [43.35, 12.4], [43.9, 11.9], [46.5, 11.6], [49, 11.9]],
  [[32.45, 29.5], [33.7, 27.3], [35.6, 24.3], [37.95, 20.5], [39.95, 16.9], [41.4, 14.8], [42.7, 13.15], [43.2, 12.35], [43.6, 11.4], [44.5, 10.4], [46, 9]],
  [[32.65, 29.7], [34.1, 27.5], [36.2, 24.5], [38.45, 20.7], [40.45, 17.1], [41.8, 15.0], [43.0, 13.35], [43.5, 12.5], [44.7, 12.3], [47.5, 12.8], [49, 13.5]],
];
const BAL_C = {   // illustrative: C-Lion1 (Helsinki–Rostock), BCS East-West (Lithuania–Gotland), Gulf of Finland links
  clion: [[24.95, 60.17], [23.5, 59.75], [21.5, 59.3], [20.2, 58.6], [19.2, 57.6], [17.7, 56.6], [15.6, 55.6], [13.5, 55.0], [12.1, 54.18]],
  bcs: [[21.05, 56.03], [20.0, 56.5], [18.75, 57.25], [18.25, 57.6]],
  gulf: [[[24.55, 60.15], [24.75, 59.45]], [[24.75, 60.16], [24.9, 59.45]], [[24.95, 60.17], [25.1, 59.47]], [[25.15, 60.22], [25.3, 59.5]]],
  estlink: [[25.6, 60.32], [26.2, 59.95], [27.0, 59.37]],
};
const HOR_C = [[[49.8, 26.3], [52.4, 26.5], [54.8, 26.6], [56.15, 26.55], [56.6, 26.05], [57.4, 25.2], [58.7, 24.2], [60.5, 23.3], [62, 22.8]],
  [[51.6, 25.4], [53.5, 25.9], [55.5, 26.25], [56.35, 26.35], [56.95, 25.75], [57.8, 24.9], [59.3, 23.9], [62, 23.2]],
  [[48.4, 28.6], [50.0, 27.5], [52.5, 27.0], [55.2, 26.95], [56.25, 26.75], [56.8, 26.2], [58.2, 25.0], [62, 23.9]]];

const ptsOf = (r, arr, z = 0.03) => arr.map(([lo, la]) => ll(r, lo, la, z));

function build() {
  renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a0806);
  camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 400); camera.setViewOffset(W, H, 0, VOFF, W, H);
  scene.add(new THREE.AmbientLight(0xffffff, 1.4)); const key = new THREE.DirectionalLight(0xfff1dc, 1.6); key.position.set(3, 6, 10); scene.add(key);
  const grp = (k) => { const g = new THREE.Group(); g.position.copy(SET[k]); scene.add(g); O[k] = g; return g; };

  // world map + cables + travelling data pulses
  const wm = grp('world');
  wm.add(planeFromCanvas(mapCanvas(REG.world, [['ATLANTIC OCEAN', -35, 25, 56, 'rgba(190,225,240,.35)', 1], ['INDIAN OCEAN', 78, -18, 56, 'rgba(190,225,240,.35)', 1], ['PACIFIC OCEAN', -150, 5, 56, 'rgba(190,225,240,.35)', 1]]), REG.world.W, REG.world.H));
  O.wc = CABLES_WORLD.map((c) => { const m = tube(ptsOf(REG.world, c), 0.022, 0x5ee6ff); wm.add(m); return m; });
  O.wpulse = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), 40); wm.add(O.wpulse);
  O.sat = new THREE.Group(); wm.add(O.sat);
  const sb = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), new THREE.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.7, roughness: 0.3 })); O.sat.add(sb);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.3, 0.03), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, emissive: 0x1e3a8a, emissiveIntensity: 0.4 })); p.position.x = s * 0.58; O.sat.add(p); }

  // Red Sea
  const rs = grp('red');
  rs.add(planeFromCanvas(mapCanvas(REG.red, [['EGYPT', 31.5, 26.5, 62], ['SAUDI ARABIA', 43.5, 22.5, 62], ['SUDAN', 33.5, 18.5, 62], ['ERITREA', 38.2, 15.6, 46], ['YEMEN', 45.6, 15.4, 58], ['DJIBOUTI', 42.1, 11.4, 34], ['RED SEA', 37.8, 21.9, 52, 'rgba(190,225,240,.55)', 1], ['GULF OF ADEN', 47.5, 12.7, 40, 'rgba(190,225,240,.55)', 1]]), REG.red.W, REG.red.H));
  O.rc = RED_C.map((c) => { const m = tube(ptsOf(REG.red, c), 0.035, 0x5ee6ff); rs.add(m); return m; });
  O.rcut = RED_C.map((c) => { const m = tube(ptsOf(REG.red, c.slice(6), 0.04), 0.045, 0xff2a2a); rs.add(m); return m; });
  O.ship = new THREE.Group(); rs.add(O.ship);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.14), new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.6 })); O.ship.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.16), new THREE.MeshStandardMaterial({ color: 0xe5e7eb })); deck.position.set(-0.18, 0.02, 0.1); O.ship.add(deck);
  O.chain = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x111111 })); rs.add(O.chain);
  O.boom = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true })); rs.add(O.boom);

  // Baltic
  const bs = grp('bal');
  bs.add(planeFromCanvas(mapCanvas(REG.bal, [['SWEDEN', 15.2, 61.5, 60], ['FINLAND', 26.5, 62.8, 60], ['ESTONIA', 26.0, 58.7, 40], ['LATVIA', 25.5, 56.9, 40], ['LITHUANIA', 23.8, 55.4, 36], ['GERMANY', 11.5, 53.4, 40], ['GOTLAND', 18.5, 57.45, 24], ['BALTIC SEA', 19.4, 55.6, 48, 'rgba(190,225,240,.55)', 1], ['GULF OF FINLAND', 26.6, 60.0, 26, 'rgba(190,225,240,.55)', 1]]), REG.bal.W, REG.bal.H));
  O.clion = tube(ptsOf(REG.bal, BAL_C.clion), 0.03, 0x5ee6ff); bs.add(O.clion);
  O.bcs = tube(ptsOf(REG.bal, BAL_C.bcs), 0.03, 0x5ee6ff); bs.add(O.bcs);
  O.gulf = BAL_C.gulf.map((c) => { const m = tube(ptsOf(REG.bal, c), 0.022, 0x5ee6ff); bs.add(m); return m; });
  O.estlink = tube(ptsOf(REG.bal, BAL_C.estlink), 0.03, 0xffb347); bs.add(O.estlink);
  O.yp = new THREE.Group(); bs.add(O.yp);
  O.yp.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.1), new THREE.MeshStandardMaterial({ color: 0x3f2a1d })));
  O.es = new THREE.Group(); bs.add(O.es);
  O.es.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.1), new THREE.MeshStandardMaterial({ color: 0x7f1d1d })));
  O.drag = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x111111 })); bs.add(O.drag);

  // Hormuz
  const hs = grp('hor');
  hs.add(planeFromCanvas(mapCanvas(REG.hor, [['IRAN', 55.5, 29.3, 70], ['SAUDI ARABIA', 49.2, 23.2, 42], ['UAE', 54.0, 23.6, 46], ['OMAN', 58.2, 22.4, 50], ['QATAR', 51.2, 24.85, 28], ['PERSIAN GULF', 51.8, 27.4, 40, 'rgba(190,225,240,.55)', 1], ['GULF OF OMAN', 59.6, 24.9, 36, 'rgba(190,225,240,.55)', 1]]), REG.hor.W, REG.hor.H));
  O.hc = HOR_C.map((c) => { const m = tube(ptsOf(REG.hor, c), 0.03, 0x5ee6ff); hs.add(m); return m; });
  O.gate = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 12, 60), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true })); hs.add(O.gate);

  // case-file book on a desk (series title card)
  const dk = grp('desk');
  dk.add(planeFromCanvas(woodCanvas(1024, 1820, 7, [52, 33, 20]), 9, 16));
  const papers = [[-2.5, 4.4, 0.25, 'MARITIME LOG'], [2.6, 3.6, -0.18, 'CABLE MAP'], [-2.4, -4.6, -0.12, 'INCIDENTS'], [2.7, -4.0, 0.2, 'PERMITS']];
  for (const [x, y, r, txt] of papers) {
    const cv = paperCanvas(600, 760); const cx = cv.getContext('2d'); cx.fillStyle = '#2a2016'; cx.font = "700 46px 'JetBrains Mono'"; cx.fillText(txt, 40, 80);
    cx.font = "500 24px 'JetBrains Mono'"; for (let i = 0; i < 18; i++) { cx.fillStyle = 'rgba(40,30,20,.55)'; cx.fillRect(40, 130 + i * 32, 200 + rnd(i + x) * 300, 12); }
    const p = planeFromCanvas(cv, 3.0, 3.8); p.position.set(x, y, 0.01); p.rotation.z = r; dk.add(p);
  }
  const cup = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 16, 40), new THREE.MeshStandardMaterial({ color: 0xe7e5e4 })); cup.position.set(2.9, -1.0, 0.15); dk.add(cup);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), new THREE.MeshBasicMaterial({ color: 0x2b1608 })); coffee.position.set(2.9, -1.0, 0.12); dk.add(coffee);
  const cover = textCanvas([['BYTELINK', "900 150px 'Inter'", '#e8e2d4'], ['FILES', "900 150px 'Inter'", '#e8e2d4'], ['', "400 40px Inter"], ['E P I S O D E  ·  1', "700 54px 'JetBrains Mono'", '#c9bfa8'], ['', "400 40px Inter"], ['THE UNDERSEA WAR', "800 62px 'Inter'", '#e11d2a']], { w: 900, h: 1280, bg: '#1f2a44', lh: 1.0 });
  O.book = new THREE.Mesh(new THREE.BoxGeometry(3.5, 4.98, 0.4), [0, 0, 0, 0, 0, 0].map((_, i) => i === 4 ? new THREE.MeshStandardMaterial({ map: canvasTex(cover), roughness: 0.7 }) : new THREE.MeshStandardMaterial({ color: 0x18213a })));
  O.book.position.set(0, 0, 0.3); dk.add(O.book);
  O.bookStamp = stamp('CASE OPEN', 2.2); O.bookStamp.position.set(0.7, -1.9, 0.55); O.bookStamp.rotation.z = 0.2; dk.add(O.bookStamp);

  // evidence board
  const bd = grp('board');
  bd.add(planeFromCanvas(woodCanvas(1400, 1800, 3), 14, 18));
  O.cards = {}; O.pins = {};
  const crop = (src, sx, sy, sw, sh) => { const cv = document.createElement('canvas'); cv.width = 620; cv.height = 520; cv.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, 620, 520); return cv; };
  const card = (k, img, title, sub, x, y, rot) => {
    const cv = paperCanvas(700, 860, '#f1ece0'); const cx = cv.getContext('2d');
    cx.drawImage(img, 40, 40, 620, 520); cx.strokeStyle = 'rgba(0,0,0,.25)'; cx.strokeRect(40, 40, 620, 520);
    cx.fillStyle = '#1b1510'; cx.textAlign = 'center'; cx.font = "900 64px 'Inter'"; cx.fillText(title, 350, 660); cx.font = "700 38px 'JetBrains Mono'"; cx.fillStyle = '#5a4630'; cx.fillText(sub, 350, 740);
    const m = planeFromCanvas(cv, 3.3, 4.05, { transparent: true }); m.position.set(x, y, 0.02); m.rotation.z = rot; bd.add(m); O.cards[k] = m;
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 16), new THREE.MeshStandardMaterial({ color: 0xd90429, roughness: 0.3, metalness: 0.2 }));
    pin.position.set(x + Math.sin(rot) * -1.7, y + Math.cos(rot) * 1.7, 0.2); bd.add(pin); O.pins[k] = pin;
  };
  const cropLL = (src, r, lo0, lo1, la0, la1) => { const X = (lo) => (lo - r.lon0) / (r.lon1 - r.lon0) * src.width, Y = (la) => (1 - (la - r.lat0) / (r.lat1 - r.lat0)) * src.height;
    const sw = X(lo1) - X(lo0), sh = Y(la0) - Y(la1); const k = Math.max(620 / sw, 520 / sh); const cw = 620 / k, ch = 520 / k; const cx0 = (X(lo0) + X(lo1)) / 2, cy0 = (Y(la0) + Y(la1)) / 2;
    return crop(src, cx0 - cw / 2, cy0 - ch / 2, cw, ch); };
  const RC = mapCanvas(REG.red), BC = mapCanvas(REG.bal), HC = mapCanvas(REG.hor);
  card('red', cropLL(RC, REG.red, 36, 47, 10, 19), 'RED SEA', 'FEB 2024 · 3 CABLES', -2.9, 4.5, -0.05);
  card('nov', cropLL(BC, REG.bal, 13, 24, 54.5, 60), 'BALTIC', 'NOV 2024 · YI PENG 3', 2.8, 3.9, 0.06);
  card('xmas', cropLL(BC, REG.bal, 22, 28.5, 58.6, 61.2), 'EAGLE S', 'DEC 25 2024 · 5 CABLES', -2.6, -1.4, 0.04);
  card('hor', cropLL(HC, REG.hor, 52, 60, 23.5, 28.5), 'HORMUZ', '2026 · PERMITS + FEES', 3.0, -2.0, -0.07);
  O.strings = [['red', 'nov'], ['nov', 'xmas'], ['xmas', 'hor'], ['red', 'xmas'], ['nov', 'hor']].map(([a, b]) => {
    const pa = O.pins[a].position, pb = O.pins[b].position; const len = pa.distanceTo(pb);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), new THREE.MeshBasicMaterial({ color: 0xc1121f }));
    m.geometry.translate(0, 0.5, 0); m.position.copy(pa).setZ(0.18); m.rotation.z = Math.atan2(pb.y - pa.y, pb.x - pa.x) - Math.PI / 2;
    m.userData = { len }; bd.add(m); return m;
  });
  O.seized = stamp('SEIZED', 2.3); O.seized.position.set(-2.4, -0.7, 0.3); O.seized.rotation.z = -0.18; bd.add(O.seized);
  O.dismissed = stamp('CHARGES', 3.0, '#c1121f', 'DISMISSED'); O.dismissed.position.set(-2.7, -2.4, 0.32); O.dismissed.rotation.z = 0.14; bd.add(O.dismissed);
  O.quarter = stamp('~25%', 2.0, '#c1121f', 'OF RED SEA TRAFFIC'); O.quarter.position.set(-2.4, 5.2, 0.3); O.quarter.rotation.z = -0.08; bd.add(O.quarter);
  O.open = stamp('CASE OPEN', 6.0); O.open.position.set(0, 1.0, 0.6); O.open.rotation.z = -0.12; bd.add(O.open);
  O.words = ['ANCHORS', 'PERMITS', 'DENIABILITY'].map((w, i) => {
    const cv = textCanvas([[w, "900 120px 'JetBrains Mono'", '#1b1510']], { w: 1100, h: 220, bg: '#efe4c8' });
    const m = planeFromCanvas(cv, 4.6, 0.92); m.position.set(0, 1.9 - i * 1.25, 0.45); m.rotation.z = (i - 1) * 0.04; bd.add(m); return m;
  });

  // DOM labels
  const R = '#e11d2a', Y = '#ffd84a', Cy = '#5ee6ff';
  const g = (k, ...a) => (O[k] = tag(...a));
  O.t = {};
  O.t.weak = tag('the weak spot', V(0, 0, 0), { color: R });
  O.t.sat = tag('satellites<small>a tiny share of traffic</small>', V(0, 0, 0), { color: R, ay: 0 });
  O.t.under = tag('undersea cables<small>almost all data between continents</small>', V(0, 0, 0), { color: Cy });
  O.t.red = tag('RED SEA · FEB 2024', V(0, 0, 0), { color: R });
  O.t.ship = tag('cargo ship, hit by Houthi missiles', V(0, 0, 0), { color: R });
  O.t.anchor = tag('anchor down', V(0, 0, 0), { color: Y });
  O.t.three = tag('3 cables cut', V(0, 0, 0), { color: R, cls: 'big' });
  O.t.bal = tag('BALTIC SEA · NOV 2024', V(0, 0, 0), { color: R });
  O.t.yp = tag('Yi Peng 3<small>Chinese bulk carrier · suspected</small>', V(0, 0, 0), { color: R });
  O.t.es = tag('Eagle S · Dec 25, 2024', V(0, 0, 0), { color: R, ay: 0 });
  O.t.pow = tag('1 power + 4 data cables', V(0, 0, 0), { color: Y });
  O.t.hor = tag('STRAIT OF HORMUZ', V(0, 0, 0), { color: R });
  O.t.perm = tag('permits?', V(0, 0, 0), { color: Y, cls: 'tape' });
  O.t.fee = tag('fees?', V(0, 0, 0), { color: Y, cls: 'tape' });
  O.t.threat = tag('Iran: threats, not cuts (so far)', V(0, 0, 0), { color: R });
  // red marker
  O.m = {
    floor: mark('circle', V(0, 0, 0), 150, 0, 0, 0.5),
    sat: mark('cross', V(0, 0, 0), 70, 0, 0, 0.35),
    cut: mark('circle', V(0, 0, 0), 120, 0, 0, 0.45),
    bal: mark('cross', V(0, 0, 0), 50, 0, 0, 0.3), bal2: mark('cross', V(0, 0, 0), 50, 0, 0, 0.3),
    gulf: mark('circle', V(0, 0, 0), 150, 0, 0, 0.45),
    hor: mark('circle', V(0, 0, 0), 170, 0, 0, 0.5),
  };
}

// ───────────────────────── shots / camera
let SHOTS;      // [t0, set, fromPos(local), toPos(local), lookFrom(local), lookTo(local)]
function camAt(t) {
  let s = SHOTS[0]; for (const x of SHOTS) if (t >= x[0]) s = x;
  const i = SHOTS.indexOf(s), t1 = i + 1 < SHOTS.length ? SHOTS[i + 1][0] : C.duration;
  const k = eio(clamp((t - s[0]) / Math.max(0.5, Math.min(s[6] || 99, t1 - s[0]))));
  const o = SET[s[1]];
  const p = s[2].clone().lerp(s[3], k).add(o), l = s[4].clone().lerp(s[5], k).add(o);
  p.x += Math.sin(t * 0.7) * 0.03; p.y += Math.sin(t * 0.53 + 1) * 0.03;      // handheld drift
  return [p, l, s[1]];
}

// ───────────────────────── captions
let capIdx = -2, capEls = [];
function captions(t) {
  const caps = T.captions; let idx = -1;
  for (let i = 0; i < caps.length; i++) if (t >= caps[i].start - 0.03 && t < caps[i].end) idx = i;
  const el = $('cap');
  if (idx !== capIdx) {
    capIdx = idx; el.innerHTML = ''; capEls = [];
    if (idx >= 0) for (const wi of caps[idx].words) {
      const w = T.words[wi]; const s = document.createElement('span'); s.textContent = w.text.replace(/[.,:]+$/, '');
      if (s.textContent.length > 16) s.style.fontSize = Math.floor(88 * 16 / s.textContent.length) + 'px'; el.appendChild(s); capEls.push([s, w]);
    }
  }
  for (const [s, w] of capEls) {
    const a = P(t, w.start - 0.03, 0.14, back), on = t >= w.start - 0.03 && t < w.end;
    s.style.opacity = P(t, w.start - 0.03, 0.07);
    s.style.transform = `translateY(${((1 - a) * 26).toFixed(1)}px) scale(${(0.82 + 0.18 * a + (on ? 0.05 : 0)).toFixed(3)})`;
    s.style.color = w.kw ? '#ffd84a' : (on ? '#ffffff' : '#e8dfcf');
  }
}
let gcx, gimg;
function grain(t) {
  if (!gcx) { gcx = $('grain').getContext('2d'); gimg = gcx.createImageData(540, 960); }
  const d = gimg.data; let s = Math.floor(t * 60) * 7919 + 1;
  for (let i = 0; i < d.length; i += 4) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = (s >> 16) & 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  gcx.putImageData(gimg, 0, 0);
}

// ───────────────────────── per-frame
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const setPos = (tg, set, local) => { tg.set = set; tg.pos.copy(local).add(SET[set]); };
function frame(t) {
  const c = C;
  const [cp, cl, cur] = camAt(t); camera.position.copy(cp); camera.lookAt(cl); camera.updateMatrixWorld(true);
  for (const k of Object.keys(SET)) O[k].visible = k === cur;

  // ---- world: cables light up at "ocean floor", data pulses run along them
  const wk = P(t, c.floor - 0.1, 1.2, eio);
  O.wc.forEach((m, i) => { reveal(m, clamp(wk * 1.4 - i * 0.03)); m.material.color.set(0x5ee6ff); });
  for (let j = 0; j < 40; j++) {
    const m = O.wc[j % O.wc.length]; const u = (t * 0.12 + rnd(j) * 3) % 1;
    _p.copy(m.userData.curve.getPointAt(u)); _p.z = 0.06; _s.setScalar(wk > 0.9 ? 1 : 0.0001); O.wpulse.setMatrixAt(j, _m.compose(_p, _q, _s));
  }
  O.wpulse.instanceMatrix.needsUpdate = true;
  const sv = win(t, c.sat - 0.2, c.sat + 1.0, 0.3, 0.2);
  O.sat.visible = sv > 0.01; O.sat.position.copy(ll(REG.world, 70, 32, 0.8)); O.sat.rotation.set(0.4, t * 0.8, 0.2); O.sat.scale.setScalar(Math.max(0.001, sv * 1.4));

  // ---- Red Sea: ship drifts north with anchor down, cables cut
  const sp = ll(REG.red, lerp(43.35, 42.95, P(t, c.drifts - 0.2, 3.5, eio)), lerp(12.75, 13.35, P(t, c.drifts - 0.2, 3.5, eio)), 0.12);
  O.ship.position.copy(sp); O.ship.rotation.z = 1.05 + Math.sin(t * 1.3) * 0.05; O.ship.scale.setScalar(0.7);
  const hitK = pulse(t, c.missiles, 0.7); O.boom.position.copy(sp).setZ(0.3); O.boom.scale.setScalar(0.2 + hitK * 1.2); O.boom.material.opacity = hitK * 0.9; O.boom.visible = hitK > 0.01;
  O.ship.children[0].material.color.set(t > c.missiles ? 0x1c1410 : 0x3f2a1d);
  const anc = P(t, c.anchor - 0.1, 0.4);
  if (anc > 0) {
    const a0 = ll(REG.red, 43.35, 12.75, 0.08), pts = [sp.clone().setZ(0.08), a0.clone().lerp(sp, 0.25).setZ(0.05), a0];
    O.chain.geometry.dispose(); O.chain.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.015 * anc, 6, false);
  }
  O.chain.visible = anc > 0;
  const rcut = P(t, c.cut - 0.05, 0.25);
  O.rc.forEach((m) => { reveal(m, P(t, c.s2 + 0.2, 1.0, eio)); });
  O.rcut.forEach((m) => { reveal(m, rcut); m.material.color.set(Math.sin(t * 14) > 0 ? 0xff2a2a : 0x7f1010); });

  // ---- Baltic: November cuts (C-Lion1 + BCS), then Christmas Day drag across the Gulf of Finland
  reveal(O.clion, P(t, c.s4 + 0.1, 0.9, eio)); reveal(O.bcs, P(t, c.s4 + 0.3, 0.7, eio));
  const nd = P(t, c.dark, 0.25); O.clion.material.color.set(nd > 0.5 ? 0xff2a2a : 0x5ee6ff); O.bcs.material.color.set(nd > 0.5 ? 0xff2a2a : 0x5ee6ff);
  O.yp.position.copy(ll(REG.bal, lerp(17.0, 19.5, P(t, c.s4, 5.5, (x) => x)), lerp(56.2, 57.4, P(t, c.s4, 5.5, (x) => x)), 0.1)); O.yp.rotation.z = 0.55; O.yp.visible = t >= c.chinese - 0.3;
  O.yp.scale.setScalar(P(t, c.chinese - 0.3, 0.3, back));
  O.gulf.forEach((m) => reveal(m, P(t, c.s5, 0.6, eio))); reveal(O.estlink, P(t, c.s5 + 0.2, 0.6, eio));
  const dragK = P(t, c.drags - 0.1, c.data + 0.4 - c.drags, (x) => x);
  const esLon = lerp(27.2, 24.3, dragK), esLat = lerp(59.85, 59.78, dragK);
  O.es.position.copy(ll(REG.bal, esLon, esLat, 0.1)); O.es.rotation.z = -0.03; O.es.visible = t >= c.tanker - 0.2; O.es.scale.setScalar(P(t, c.tanker - 0.2, 0.3, back));
  if (dragK > 0) {
    const a = ll(REG.bal, Math.min(27.2, esLon + 0.35), esLat - 0.02, 0.06), b = ll(REG.bal, esLon, esLat, 0.06);
    O.drag.geometry.dispose(); O.drag.geometry = new THREE.TubeGeometry(new THREE.LineCurve3(b, a), 4, 0.012, 6, false);
  }
  O.drag.visible = dragK > 0;
  const crossed = (lon) => t > c.drags && esLon < lon;
  O.estlink.material.color.set(crossed(26.1) ? 0xff2a2a : 0xffb347);
  O.gulf.forEach((m, i) => m.material.color.set(crossed(BAL_C.gulf[i][0][0] + 0.12) ? 0xff2a2a : 0x5ee6ff));

  // ---- Hormuz
  O.hc.forEach((m, i) => reveal(m, P(t, c.s7 + 0.2 + i * 0.12, 0.8, eio)));
  const gk = P(t, c.permits, 0.4, back); O.gate.position.copy(ll(REG.hor, 56.4, 26.4, 0.1)); O.gate.scale.setScalar(Math.max(0.001, gk));
  O.gate.material.opacity = gk * (0.6 + 0.4 * Math.sin(t * 6)); O.gate.visible = gk > 0.01;

  // ---- desk / book
  const bk = P(t, c.sat + 1.0, 0.5, back); O.book.position.z = 0.3 + (1 - bk) * 2.5; O.book.rotation.z = -0.04 + (1 - bk) * 0.3;
  const stK = P(t, c.sat + 1.9, 0.25, (x) => x * x); O.bookStamp.scale.setScalar(Math.max(0.001, 1.8 - 0.8 * stK)); O.bookStamp.material.opacity = stK; O.bookStamp.visible = stK > 0.01;

  // ---- board: cards pinned, strings drawn, stamps slam
  const pinT = { red: c.s3 + 1.0, nov: c.s6 - 0.2, xmas: c.s6 - 0.05, hor: c.s8 - 0.3 };
  for (const k in O.cards) {
    const a = pinT[k]; const kk = P(t, a, 0.35, back); const cd = O.cards[k];
    cd.visible = t >= a; cd.scale.setScalar(Math.max(0.001, 1.15 - 0.15 * kk)); cd.material.opacity = P(t, a, 0.15); O.pins[k].visible = t >= a + 0.2;
  }
  const strT = [c.s6 + 0.0, c.s6 + 0.3, c.s8 - 0.1, c.s8, c.s8 + 0.15];
  O.strings.forEach((m, i) => { const k = P(t, strT[i], 0.5, eio); m.visible = k > 0.01; m.scale.set(1, Math.max(0.001, k * m.userData.len), 1); });
  const slam = (m, a, base = 1) => { const k = P(t, a, 0.18, (x) => x * x); m.visible = t >= a; m.material.opacity = k; m.scale.setScalar(base * (1.7 - 0.7 * k)); };
  slam(O.quarter, c.quarter); slam(O.seized, c.seizes + 0.1); slam(O.dismissed, c.dismisses + 0.2);
  O.quarter.visible = O.quarter.visible && t < c.s6; O.seized.visible = O.seized.visible && t < c.s8; O.dismissed.visible = O.dismissed.visible && t < c.s8;
  slam(O.open, c.open);
  O.words.forEach((m, i) => { const a = [c.anchors, c.permits2, c.deny][i]; const k = P(t, a, 0.3, back); m.visible = t >= a && t < c.open; m.scale.setScalar(Math.max(0.001, k)); });

  // ---- labels (positions per set)
  const tg = O.t;
  setPos(tg.weak, 'world', ll(REG.world, 60, 2, 0)); pop(tg.weak, t, c.weak, c.s1 - 0.1);
  setPos(tg.under, 'world', ll(REG.world, 32, 19, 0)); pop(tg.under, t, c.cables, c.sat + 1.0);
  setPos(tg.sat, 'world', ll(REG.world, 70, 26, 0)); pop(tg.sat, t, c.tiny - 0.1, c.sat + 1.0);
  setPos(tg.red, 'red', ll(REG.red, 36.8, 23.2, 0)); pop(tg.red, t, c.red, c.s3 + 0.9);
  setPos(tg.ship, 'red', ll(REG.red, 41.2, 14.6, 0)); pop(tg.ship, t, c.ship, c.anchor - 0.1);
  setPos(tg.anchor, 'red', ll(REG.red, 41.2, 14.6, 0)); pop(tg.anchor, t, c.anchor, c.cut - 0.1);
  setPos(tg.three, 'red', ll(REG.red, 41.0, 16.2, 0)); pop(tg.three, t, c.cut, c.s3 + 0.9);
  setPos(tg.bal, 'bal', ll(REG.bal, 19.5, 63.2, 0)); pop(tg.bal, t, c.baltic, c.s5 - 0.1);
  setPos(tg.yp, 'bal', ll(REG.bal, 16.0, 57.2, 0)); pop(tg.yp, t, c.yi, c.s5 - 0.1);
  setPos(tg.es, 'bal', ll(REG.bal, 26.0, 59.2, 0)); pop(tg.es, t, c.eagle, c.s6 - 0.1);
  setPos(tg.pow, 'bal', ll(REG.bal, 25.6, 60.7, 0)); pop(tg.pow, t, c.power, c.s6 - 0.1);
  setPos(tg.hor, 'hor', ll(REG.hor, 55.0, 29.0, 0)); pop(tg.hor, t, c.hormuz, c.s8 - 0.1);
  setPos(tg.perm, 'hor', ll(REG.hor, 53.6, 25.3, 0)); pop(tg.perm, t, c.permits, c.s8 - 0.1); tg.perm.rot = -4;
  setPos(tg.fee, 'hor', ll(REG.hor, 59.2, 26.3, 0)); pop(tg.fee, t, c.fees, c.s8 - 0.1); tg.fee.rot = 5;
  setPos(tg.threat, 'hor', ll(REG.hor, 55.6, 27.7, 0)); pop(tg.threat, t, c.fees + 0.7, c.s8 - 0.1);
  for (const x of tags) { if (x.set && x.set !== cur) x.o = 0; placeTag(x); }

  // ---- red marker
  const M = O.m;
  M.floor.pos.copy(ll(REG.world, 63, -8, 0)).add(SET.world); M.floor.a = c.weak + 0.1; M.floor.b = c.s1 - 0.1;
  M.sat.pos.copy(ll(REG.world, 70, 32, 0.8)).add(SET.world); M.sat.a = c.tiny + 0.2; M.sat.b = c.sat + 1.0;
  M.cut.pos.copy(ll(REG.red, 42.9, 13.2, 0)).add(SET.red); M.cut.a = c.cut; M.cut.b = c.s3 + 0.9;
  M.bal.pos.copy(ll(REG.bal, 19.5, 57.8, 0)).add(SET.bal); M.bal.a = c.dark; M.bal.b = c.s5 - 0.1;
  M.bal2.pos.copy(ll(REG.bal, 19.3, 57.1, 0)).add(SET.bal); M.bal2.a = c.dark + 0.15; M.bal2.b = c.s5 - 0.1;
  M.gulf.pos.copy(ll(REG.bal, 25.2, 59.85, 0)).add(SET.bal); M.gulf.a = c.data + 0.1; M.gulf.b = c.s6 - 0.1;
  M.hor.pos.copy(ll(REG.hor, 56.4, 26.4, 0)).add(SET.hor); M.hor.a = c.hormuz + 0.1; M.hor.b = c.s8 - 0.1;
  for (const m of marks) drawMark(m, t);

  // ---- cuts: short dip to black between scenes, a flash on impacts
  let dip = 0; for (const s of SHOTS) if (s[0] > 0.1) dip = Math.max(dip, 1 - clamp(Math.abs(t - s[0]) / 0.12));
  $('black').style.opacity = dip * 0.85;
  $('flash').style.opacity = pulse(t, c.missiles, 0.4) * 0.35 + pulse(t, c.open, 0.35) * 0.2 + pulse(t, c.seizes + 0.1, 0.3) * 0.12;
  $('prog').style.width = (t / c.duration * 100) + '%';
  grain(t); captions(t);
  renderer.render(scene, camera);
}

// ───────────────────────── boot
window.init = async () => {
  const [tm, cu, geo] = await Promise.all(['../../../episodes/' + EP + '/timings.json', '../../../episodes/' + EP + '/cues.json', '../../assets/countries.geo.json'].map((u) => fetch(u).then((r) => r.json())));
  T = tm; C = cu.c; GEO = geo;
  await Promise.all(["900 88px Inter", "800 40px Inter", "700 46px 'JetBrains Mono'", "italic 700 56px Inter", "900 120px 'JetBrains Mono'"].map((f) => document.fonts.load(f)));
  build();
  const c = C, w = REG.world;
  const at = (r, lon, lat, d) => { const p = ll(r, lon, lat, 0); return [V(p.x, p.y, d), p]; };
  const [wA, wAl] = at(w, 50, 8, 15), [wB, wBl] = at(w, 55, 10, 12);
  const [rA, rAl] = at(REG.red, 39, 20, 15), [rB, rBl] = at(REG.red, 41.6, 15.0, 9.5);
  const [bA, bAl] = at(REG.bal, 18.5, 58.5, 12.5), [bB, bBl] = at(REG.bal, 19.5, 58.0, 10.5), [bC, bCl] = at(REG.bal, 25.4, 59.9, 8);
  const [hA, hAl] = at(REG.hor, 55, 26.5, 12.5), [hB, hBl] = at(REG.hor, 56, 26.2, 10.5);
  const S = (t0, set, p0, p1, l0, l1, d) => [t0, set, p0, p1, l0, l1, d];
  SHOTS = [
    S(0, 'world', V(wA.x, wA.y + 1, 19), wA, V(wAl.x, wAl.y + 1, 0), wAl, 3.6),          // the planet → Indian Ocean
    S(c.s1, 'world', wA, wB, wAl, wBl),                                                                // cables + satellites
    S(c.sat + 0.95, 'desk', V(0, -0.3, 13), V(0, 0, 9.5), V(0, 0, 0), V(0, 0, 0)),                   // series title card
    S(c.s2, 'red', rA, rB, rAl, rBl, 6.5),                                                              // Red Sea
    S(c.s3 + 0.9, 'board', V(-2.9, 3.4, 9), V(-2.7, 3.2, 7.6), V(-2.9, 3.6, 0), V(-2.8, 3.4, 0)),    // card #1 + 25%
    S(c.s4, 'bal', bA, bB, bAl, bBl, 4),                                                                // Baltic, November
    S(c.s5, 'bal', bB, bC, bBl, bCl, 1.8),                                                              // Christmas Day
    S(c.s6, 'board', V(-0.2, 1.4, 13.5), V(-2.3, -1.4, 9.5), V(0, 1.4, 0), V(-2.4, -1.8, 0)),         // Eagle S card + stamps
    S(c.s7, 'hor', hA, hB, hAl, hBl, 3),                                                                // Hormuz
    S(c.s8, 'board', V(0, 0.4, 25), V(0, 0.6, 22.5), V(0, 0.6, 0), V(0, 0.8, 0)),                   // the whole board
  ];
  frame(0);
  return C.duration;
};
window.renderFrame = (t) => frame(t);
