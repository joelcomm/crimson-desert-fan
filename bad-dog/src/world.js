import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { L, NAMES, SEG_LEN, segStart, slotZ } from './layout.js';

let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (a) => a[(rnd() * a.length) | 0];
export const groundY = (x, z) => {
  if (x < L.sand[1]) return L.curb + Math.min(0, (x - L.sand[1]) * 0.014);
  if (x < -L.roadHalf || x > L.collarX + L.roadHalf) return L.curb;
  if (Math.abs(z) > L.zEnd) return 0;
  if (x > L.blockA[0] && x < L.blockA[1]) return L.crossZ.some((c) => Math.abs(z - c) < L.crossHalf) ? 0 : L.curb;
  return 0;
};
export function noiseTex(size, fn, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), d = x.createImageData(size, size);
  for (let i = 0; i < size * size; i++) { const v = fn(i % size, (i / size) | 0); d.data.set([v[0], v[1], v[2], 255], i * 4); }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function signTex(text, color, vertical) {
  const c = document.createElement('canvas'), W = vertical ? 160 : 1024, H = vertical ? 1024 : 160; c.width = W; c.height = H;
  const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const put = (t, px, py, size) => {
    x.font = `800 ${size}px "Arial Rounded MT Bold","Avenir Next",Futura,"Trebuchet MS",sans-serif`;
    x.shadowColor = color; x.shadowBlur = 34; x.strokeStyle = color; x.lineWidth = 13; x.strokeText(t, px, py); x.strokeText(t, px, py);
    x.shadowBlur = 0; x.strokeStyle = '#fff'; x.lineWidth = 3.5; x.strokeText(t, px, py);
  };
  if (vertical) { const n = text.length, s = Math.min(120, 900 / n); [...text].forEach((ch, i) => put(ch, W / 2, H / 2 + (i - (n - 1) / 2) * s * 1.02, s * 0.92)); }
  else { let s = 112; x.font = `800 ${s}px sans-serif`; const w = x.measureText(text).width; if (w > 900) s *= 900 / w; put(text, W / 2, H / 2 + 4, s); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildWorld(scene, Q) {
  const boxes = [], posts = [], signs = [], parts = {}; // boxes/posts are the collision world
  const mats = {
    wall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.7 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0x14121c, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 }),
  };
  const col = new THREE.Color();
  const add = (mat, g, color, boost = 1) => {
    if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv');
    if (mat !== 'glass') { col.set(color).multiplyScalar(boost); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    (parts[mat] ||= []).push(g);
  };
  const box = (mat, x0, x1, y0, y1, z0, z1, color, boost) => add(mat, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color, boost);
  const wins = [], shops = [];
  const neon = [0xff2e88, 0x19e3ff, 0xffa21f, 0x9d4bff, 0x3dffa8, 0xff4438];
  const pastel = [0xf2a7a0, 0xf6d3a8, 0x9fd6cf, 0xf5e6d2, 0xc4b1e0, 0xf3b6cf, 0xa9c8e8, 0xf7efe0];

  // face: -1 looks west (the beach), +1 looks east
  function building({ x0, x1, zc, w, h, face, name, i }) {
    const z0 = zc - w / 2, z1 = zc + w / 2, wall = pastel[(i * 3 + (face > 0 ? 1 : 0)) % 8], tr = pastel[(i * 5 + 3) % 8], nc = neon[i % 6];
    boxes.push([x0, x1, z0, z1]);
    box('wall', x0, x1, 0, h, z0, z1, wall);
    const fx = face < 0 ? x0 : x1, out = (d) => face * d, B = (m, d0, d1, y0, y1, a, b, c, k) => box(m, Math.min(fx + out(d0), fx + out(d1)), Math.max(fx + out(d0), fx + out(d1)), y0, y1, a, b, c, k);
    // stepped deco parapet and centre bay
    const bay = w * 0.2;
    B('wall', -5, 0.7, 4.2, h + 2.6, zc - bay / 2, zc + bay / 2, tr); B('wall', -4, 0.35, h, h + 1.3, zc - bay * 1.3, zc + bay * 1.3, wall);
    B('wall', -0.3, 0.12, h, h + 0.7, z0, z1, tr);
    for (let k = -1; k <= 1; k++) B('glow', 0.7, 0.8, 4.6, h + 2.3, zc + k * bay * 0.33 - 0.05, zc + k * bay * 0.33 + 0.05, nc, 2.6);
    B('glow', 0.12, 0.22, h + 0.55, h + 0.68, z0, z1, nc, 2.6);
    // eyebrow ledges over each floor
    const floors = Math.max(1, Math.floor((h - 4.6) / 3.2));
    for (let f = 0; f < floors; f++) {
      const y = 5.4 + f * 3.2;
      for (const [a, b] of [[z0 + 0.8, zc - bay / 2 - 0.5], [zc + bay / 2 + 0.5, z1 - 0.8]]) {
        B('wall', 0, 0.7, y + 1.75, y + 1.9, a, b, tr);
        const n = Math.max(1, Math.round((b - a) / 2.7));
        for (let k = 0; k < n; k++) wins.push([fx + out(0.03), y + 0.8, a + (b - a) * (k + 0.5) / n, 0]);
      }
      const m = Math.round((x1 - x0) / 3.6);
      for (const zz of [z0 - 0.03, z1 + 0.03]) for (let k = 0; k < m; k++) wins.push([x0 + (x1 - x0) * (k + 0.5) / m, y + 0.8, zz, 1]);
    }
    // shopfront: glass, warm interior strip, awning, doors
    B('glass', -0.1, 0.06, 0.5, 3.3, z0 + 1, z1 - 1); B('glow', 0.05, 0.09, 3.05, 3.2, z0 + 1.2, z1 - 1.2, 0xffc27a, 1.5);
    for (let k = 0; k < 5; k++) { const a = z0 + 1.5 + (w - 3) * (k + 0.5) / 5, q = (rnd() * 4) | 0, g = new THREE.PlaneGeometry((w - 3) / 5 - 0.3, 2.35), uv = g.attributes.uv; for (let j = 0; j < 4; j++) uv.setX(j, (uv.getX(j) + q) / 4); g.rotateY(face * Math.PI / 2); g.translate(fx + out(0.07), 1.85, a); shops.push(g); }
    const aw = new THREE.BoxGeometry(1.9, 0.09, w - 3); aw.rotateZ(face * -0.28); aw.translate(fx + out(0.95), 3.65, zc); add('wall', aw, tr);
    B('glow', 1.82, 1.88, 3.32, 3.38, z0 + 1.5, z1 - 1.5, nc, 1.8);
    // sign above the awning
    const css = '#' + new THREE.Color(nc).getHexString(), long = name.length > 11, sw = Math.min(w - 4, 8 + name.length * 0.62);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 0.156), new THREE.MeshBasicMaterial({ map: signTex(name, css), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(2.1, 2.1, 2.1) }));
    s.position.set(fx + out(1.05), 4.75, zc); s.rotation.y = face * Math.PI / 2; scene.add(s);
    signs.push({ x: fx + out(3.2), y: 4.2, z: zc, color: nc });
    if (!long && h > 11) { // blade sign
      const v = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 7), new THREE.MeshBasicMaterial({ map: signTex(name.split(' ').pop(), css, true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(2, 2, 2), side: 2 }));
      v.position.set(fx + out(1.2), 8.4, z1 - 1); scene.add(v); B('metal', 0.55, 1.85, 4.8, 12, z1 - 1.07, z1 - 1.01, 0x18141f);
      const v2 = v.clone(); v2.rotation.y = Math.PI; v2.position.z -= 0.14; v.position.z += 0.01; scene.add(v2);
    }
    for (let k = 0; k < 4; k++) { const a = x0 + 3 + rnd() * (x1 - x0 - 6), b = z0 + 3 + rnd() * (w - 6); box('metal', a - 0.9, a + 0.9, h, h + 1.2, b - 0.7, b + 0.7, 0x77727a); }
  }
  let i = 0;
  for (let s = 0; s < 4; s++) for (let k = 0; k < 3; k++, i++) {
    building({ x0: L.strip[0], x1: L.strip[1], zc: slotZ(s, k), w: 22.5, h: [13.4, 10.2, 16.6][(i * 2 + s) % 3], face: -1, name: NAMES.strip[s][k], i });
    building({ x0: L.back[0], x1: L.back[1], zc: slotZ(s, k), w: 23, h: [10.2, 13.4, 7.4][(i + s) % 3], face: 1, name: NAMES.back[s][k], i: i + 2 });
  }
  // towers east of Collar Avenue, facing west
  for (let k = 0; k < 15; k++) {
    const zc = -203 + k * 29, h = 22 + rnd() * 38, w = 24, c = pick([0x5a5468, 0x6b5a66, 0x4b5266, 0x7a6a72]), [x0, x1] = L.towers;
    boxes.push([x0, x1, zc - w / 2, zc + w / 2]); box('wall', x0, x1, 0, h, zc - w / 2, zc + w / 2, c); box('wall', x0 + 3, x1 - 3, h, h + 4, zc - 7, zc + 7, c);
    box('glow', x0 - 0.12, x0 - 0.04, h - 0.4, h - 0.1, zc - w / 2, zc + w / 2, neon[k % 6], 2); box('glass', x0 - 0.08, x0, 0.4, 3.4, zc - w / 2 + 1, zc + w / 2 - 1);
    for (let y = 5.4; y < h - 2; y += 3.1) for (let q = 0; q < 8; q++) wins.push([x0 - 0.03, y + 0.4, zc - w / 2 + 1.5 + q * 3, 0]);
  }
  // ends of the strip: roadworks barriers, then more city behind them
  for (const e of [-1, 1]) {
    for (let x = -7; x < 75; x += 3.2) { if (x > 9 && x < 56) continue; const z = e * (L.zEnd + 3); box('wall', x, x + 2.6, 0, 1.0, z - 0.25, z + 0.25, ((x * 10) | 0) % 2 ? 0xe85a1c : 0xeeeae0); box('glow', x + 1.2, x + 1.4, 1.0, 1.2, z - 0.1, z + 0.1, 0xff8a1f, 3); }
    for (let k = 0; k < 11; k++) { const x = -4 + k * 11 + rnd() * 4, h = 14 + rnd() * 45, z = e * (L.zEnd + 24 + rnd() * 26), c = pick(pastel); box('wall', x - 5, x + 5, 0, h, z - 7, z + 7, new THREE.Color(c).multiplyScalar(0.5)); for (let y = 4; y < h - 2; y += 3.2) for (let q = 0; q < 4; q++) wins.push([x - 3.6 + q * 2.4, y, z - e * 7.03, 1]); }
  }
  for (let k = 0; k < 34; k++) { const z = -330 + k * 20, x = 135 + rnd() * 90, h = 40 + rnd() * 90; box('wall', x - 9, x + 9, 0, h, z - 8, z + 8, 0x3c3349); for (let y = 25; y < h - 2; y += 4.5) for (let q = 0; q < 5; q++) wins.push([x - 9.05, y, z - 6 + q * 3, 0]); }

  // ground
  box('wall', L.blockB[0], 240, -0.5, L.curb, -340, 340, 0x8f8689);
  for (let s = 0; s < 4; s++) { box('wall', L.blockA[0], L.blockA[1], -0.5, L.curb, L.crossZ[s] + L.crossHalf, L.crossZ[s + 1] - L.crossHalf, 0x9b9092); box('wall', 31.2, 34.8, L.curb, L.curb + 0.01, segStart(s) - 3, segStart(s) + SEG_LEN + 3, 0x5d565c); }
  box('wall', L.promenade[0], L.promenade[1], -0.5, L.curb, -340, 340, 0xb08a86); box('wall', L.promenade[0] - 0.5, L.promenade[0], -0.5, 0.65, -340, 340, 0xe9d8c4);
  for (let z = -210; z < 211; z += 6) box('wall', -21.9, -8.2, L.curb, L.curb + 0.006, z, z + 0.12, 0x8d6b69);
  const speck = noiseTex(256, () => { const v = 60 + Math.random() * 34; return [v, v, v + 4]; }, true); speck.repeat.set(20, 60);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(90, 700), new THREE.MeshStandardMaterial({ map: speck, color: 0x8b8690, roughness: 0.62, metalness: 0.05 })); road.rotation.x = -Math.PI / 2; road.position.set(33, 0, 0); road.receiveShadow = true; scene.add(road);
  const paint = (x0, x1, z0, z1, c = 0xcfc8bd) => box('wall', x0, x1, 0.004, 0.012, z0, z1, c);
  for (const X of [L.oceanX, L.collarX]) for (let z = -208; z < 208; z += 1) {
    const inX = L.crossZ.some((c) => Math.abs(z + 0.5 - c) < 10);
    if (!inX) { if (z % 2 === 0) { paint(X - 0.22, X - 0.08, z, z + 2, 0xd9a433); paint(X + 0.08, X + 0.22, z, z + 2, 0xd9a433); } if ((z + 300) % 6 < 1) { paint(X - 5.6, X - 5.45, z, z + 3); paint(X + 5.45, X + 5.6, z, z + 3); } }
  }
  for (const c of L.crossZ) { for (const X of [L.oceanX, L.collarX]) for (const e of [-1, 1]) for (let k = -7; k < 7; k += 1.3) if (Math.abs(c + e * 8.6) < 211) paint(X + k, X + k + 0.65, c + e * 8.6 - 1.2, c + e * 8.6 + 1.2); for (let x = 13; x < 53; x += 5) paint(x, x + 2.4, c - 0.08, c + 0.08, 0xd9a433); }

  // beach and sea
  const sandT = noiseTex(256, (x, y) => { const v = 214 + Math.sin((x + Math.sin(y * 0.1) * 6) * 0.35) * 8 + Math.random() * 22; return [v, v * 0.86, v * 0.68]; }, true); sandT.repeat.set(8, 60);
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(63, 700, 1, 1), new THREE.MeshStandardMaterial({ map: sandT, roughness: 1 })); sand.rotation.set(-Math.PI / 2, 0, 0); { const p = sand.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, p.getX(k) < 0 ? -0.75 : L.curb); sand.geometry.computeVertexNormals(); } sand.position.set(-53.5, 0, 0); sand.receiveShadow = true; scene.add(sand);
  const wave = noiseTex(256, () => [128, 128, 255]); { // tileable ripple normals
    const S2 = 256, c = wave.image.getContext('2d'), d = c.createImageData(S2, S2), H = (x, y) => { let v = 0; for (const [a, b, m, p] of [[1, 2, 1, 0], [3, 1, .6, 2], [2, -5, .45, 1], [7, 4, .25, 4], [-6, 9, .2, 3], [13, -7, .1, 5], [11, 17, .08, 1]]) v += m * Math.sin((a * x + b * y) / S2 * 6.28318 + p); return v; };
    for (let y = 0; y < S2; y++) for (let x = 0; x < S2; x++) { const a = (H(x - 1, y) - H(x + 1, y)) * 3.2, b = (H(x, y - 1) - H(x, y + 1)) * 3.2, l = Math.hypot(a, b, 1); d.data.set([(a / l + 1) * 127.5, (b / l + 1) * 127.5, (1 / l + 1) * 127.5, 255], (y * S2 + x) * 4); } c.putImageData(d, 0, 0); wave.repeat.set(70, 90); wave.needsUpdate = true; }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 1400), new THREE.MeshStandardMaterial({ color: 0x0b2a3a, roughness: 0.12, metalness: 0.55, normalMap: wave, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.5 })); sea.rotation.x = -Math.PI / 2; sea.position.set(-516, L.waterY, 0); scene.add(sea);
  const foamT = signTex('', '#fff'); foamT.dispose();
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 700, 1, 240), new THREE.MeshBasicMaterial({ color: 0xffd9c4, transparent: true, opacity: 0.5, depthWrite: false })); foam.rotation.x = -Math.PI / 2; foam.position.set(-66, L.waterY + 0.05, 0); scene.add(foam);
  const foamBase = foam.geometry.attributes.position.array.slice();

  // instanced dressing
  const inst = (geo, mat, list, shadow, colors) => { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((t, k) => { o.position.set(t[0], t[1], t[2]); o.rotation.set(0, t[3] || 0, 0); o.scale.setScalar(t[4] || 1); o.updateMatrix(); m.setMatrixAt(k, o.matrix); if (colors) m.setColorAt(k, colors(k)); }); m.castShadow = !!shadow; m.receiveShadow = !!shadow; m.frustumCulled = false; scene.add(m); return m; };
  const wg = new THREE.BoxGeometry(0.08, 1.55, 1.6), lit = wins.filter(() => rnd() < 0.42), litS = new Set(lit), rot = (w) => [w[0], w[1], w[2], w[3] ? Math.PI / 2 : 0];
  inst(wg, new THREE.MeshStandardMaterial({ color: 0x191722, roughness: 0.08, metalness: 0.85, envMapIntensity: 1.4 }), wins.filter((w) => !litS.has(w)).map(rot));
  inst(wg, new THREE.MeshBasicMaterial(), lit.map(rot), false, () => new THREE.Color(pick([0xffb765, 0xffcf8f, 0xff9b57, 0x8fd3ff, 0xff8fb4])).multiplyScalar(0.55 + rnd() * 0.75));
  // palms: curved ringed trunk, 13 feathered fronds
  const trunkPts = [0, 0.25, 0.5, 0.75, 1].map((t) => new THREE.Vector3(0.9 * t * t, 8.2 * t, 0)), trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trunkPts), 22, 0.17, 7);
  { const p = trunk.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k), s = (1.35 - 0.6 * y / 8.2) * (1 + 0.07 * ((k / 8 | 0) % 2)), cx = 0.9 * (y / 8.2) ** 2; p.setX(k, cx + (p.getX(k) - cx) * s); p.setZ(k, p.getZ(k) * s); } trunk.computeVertexNormals(); }
  const fr = [], fn = [], fc = [];
  for (let k = 0; k < 13; k++) {
    const a = k / 13 * 6.283 + (k % 2) * 0.2, up = 0.75 - (k % 3) * 0.38, len = 3.3 + (k % 4) * 0.25, ca = Math.cos(a), sa = Math.sin(a);
    const at = (t) => [0.9 + ca * len * t, 8.2 + up * len * t - 2.5 * t * t, sa * len * t];
    for (let q = 1; q < 17; q++) for (const e of [-1, 1]) {
      const t = q / 17, p = at(t), n = at(t + 0.035), l = 0.95 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) + 0.1, tip = at(Math.min(1.08, t + 0.13));
      const T = [tip[0] - sa * e * l, tip[1] - 0.38 * l, tip[2] + ca * e * l]; fr.push(...p, ...n, ...T);
      for (let r = 0; r < 3; r++) { fn.push(ca * 0.25, 0.95, sa * 0.25); } const g = 0.7 + 0.5 * t; fc.push(0.07 * g, 0.2 * g, 0.06 * g, 0.07 * g, 0.2 * g, 0.06 * g, 0.2 * g, 0.32 * g, 0.09 * g);
    }
  }
  const frond = new THREE.BufferGeometry(); for (const [n, a] of [['position', fr], ['normal', fn], ['color', fc]]) frond.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  const palms = []; for (let z = -206; z < 208; z += 11.5) { palms.push([-11 + rnd(), L.curb, z + rnd() * 2, rnd() * 6.28, 0.85 + rnd() * 0.4]); if (rnd() < 0.6) palms.push([-20, L.curb, z + 5 + rnd() * 3, rnd() * 6.28, 0.7 + rnd() * 0.5]); }
  for (let z = -190; z < 200; z += 26) { if (!L.crossZ.some((c) => Math.abs(z - c) < 12)) palms.push([9.2, L.curb, z, rnd() * 6, 0.8], [75.3, L.curb, z + 6, rnd() * 6, 0.85]); }
  palms.forEach((p) => posts.push([p[0], p[2], 0.28]));
  inst(trunk, new THREE.MeshStandardMaterial({ color: 0x7d6450, roughness: 0.95 }), palms, true);
  const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, side: 2, roughness: 0.6 }), tU = { value: 0 };
  leafM.onBeforeCompile = (s) => { s.uniforms.uT = tU; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
    float rr = length(position.xz - vec2(.9,0.)); float ph = instanceMatrix[3].z; transformed.y += sin(uT*1.6 + ph + position.x)*.07*rr; transformed.x += sin(uT*1.1 + ph)*.05*rr;`); };
  inst(frond, leafM, palms, true);
  // street lamps with a pool of light on the ground
  const lamps = []; for (let z = -195; z <= 200; z += 26) { lamps.push([-8.7, 0, z, 0], [57.3, 0, z + 9, 0], [74.7, 0, z, Math.PI]); }
  const good = lamps.filter((l) => !(l[0] > 0 && l[0] < 60 && L.crossZ.some((c) => Math.abs(l[2] - c) < 8.5)));
  good.forEach((l) => posts.push([l[0], l[2], 0.18]));
  inst(mergeGeometries([new THREE.CylinderGeometry(0.06, 0.1, 6.4, 8).translate(0, 3.3, 0), new THREE.CylinderGeometry(0.17, 0.2, 0.5, 8).translate(0, 0.35, 0), new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6).rotateZ(Math.PI / 2).translate(1.0, 6.45, 0)]), new THREE.MeshStandardMaterial({ color: 0x3e6f74, roughness: 0.4, metalness: 0.6 }), good, true);
  inst(new THREE.SphereGeometry(0.24, 12, 8).scale(1.4, 0.55, 1).translate(2, 6.35, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.3, 1.9) }), good);
  const pc = document.createElement('canvas'); pc.width = pc.height = 128; { const x = pc.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,190,120,.55)'); g.addColorStop(0.5, 'rgba(255,170,100,.16)'); g.addColorStop(1, 'rgba(255,160,90,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const glowTex = new THREE.CanvasTexture(pc);
  inst(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2).translate(2, 0.175, 0), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }), good);
  // beach furniture
  const umb = []; for (let z = -190; z < 195; z += 8.5) for (const x of [-32, -42]) if (rnd() < 0.62) umb.push([x + rnd() * 4, L.curb - 0.25, z + rnd() * 4, rnd() * 6, 1]);
  const uc = () => new THREE.Color(pick([0xff5a5f, 0x22b8c9, 0xffc53d, 0xf5f0e6, 0xff7fb0]));
  const cone = new THREE.ConeGeometry(1.5, 0.55, 10, 1, true).translate(0, 2.35, 0).toNonIndexed(); cone.computeVertexNormals();
  inst(cone, new THREE.MeshStandardMaterial({ side: 2, roughness: 0.8 }), umb, true, uc);
  inst(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6).translate(0, 1.2, 0), new THREE.MeshStandardMaterial({ color: 0xeeeeee }), umb, true);
  inst(new THREE.BoxGeometry(0.75, 0.12, 1.9).translate(1, 0.35, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), umb, true, uc);
  umb.forEach((u) => posts.push([u[0], u[2], 0.12]));
  // lifeguard towers
  for (const z of [-120, 30, 150]) { const x = -50, c = pick([0xffc53d, 0xff7fb0, 0x35c4c9]); for (const a of [-1.3, 1.3]) for (const b of [-1.3, 1.3]) box('wall', x + a - 0.1, x + a + 0.1, -1, 2, z + b - 0.1, z + b + 0.1, 0xf2ece0); box('wall', x - 2.1, x + 2.1, 2, 2.15, z - 2.1, z + 2.1, 0xf2ece0); box('wall', x - 1.4, x + 1.4, 2.15, 4.3, z - 1.4, z + 1.4, c); box('glass', x - 1.45, x - 1.4, 3, 3.9, z - 1.1, z + 1.1); box('wall', x - 1.9, x + 1.9, 4.3, 4.5, z - 1.9, z + 1.9, 0xf8f4ec); boxes.push([x - 1.5, x + 1.5, z - 1.5, z + 1.5]); }
  // hydrants, bins, benches
  const hyd = []; for (let z = -188; z < 200; z += 31) hyd.push([8.9, L.curb, z + 7]); hyd.forEach((h) => posts.push([h[0], h[2], 0.22]));
  inst(mergeGeometries([new THREE.CylinderGeometry(0.16, 0.19, 0.6, 10).translate(0, 0.3, 0), new THREE.SphereGeometry(0.17, 10, 6).translate(0, 0.62, 0), new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8).rotateX(Math.PI / 2).translate(0, 0.42, 0)]), new THREE.MeshStandardMaterial({ color: 0xd8262c, roughness: 0.4 }), hyd, true);
  for (let z = -200; z < 200; z += 23) { box('wall', -17.2, -16.6, 0.55, 0.65, z, z + 2, 0x9b6a48); box('wall', -17.25, -17.15, 0.65, 1.15, z, z + 2, 0x9b6a48); box('metal', -17.1, -16.7, 0.15, 0.55, z + 0.2, z + 0.3, 0x222222); box('metal', -17.1, -16.7, 0.15, 0.55, z + 1.7, z + 1.8, 0x222222); }

  // shop windows: four little lit interiors shared by every storefront
  { const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const x = c.getContext('2d');
    [['#ffbe78', '#7a3d22'], ['#ff9c86', '#6b2438'], ['#9fd4d6', '#1f4653'], ['#ffd79a', '#5c3a1c']].forEach(([a, b], q) => { const X = q * 512, g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, a); g.addColorStop(0.75, b); g.addColorStop(1, '#1a0f14'); x.fillStyle = g; x.fillRect(X, 0, 512, 512);
      for (const y of [150, 255, 360]) { x.fillStyle = '#2a171599'; x.fillRect(X + 30, y, 452, 9); for (let k = X + 42; k < X + 460;) { const w = 14 + rnd() * 30, h = 24 + rnd() * 56; x.fillStyle = `hsla(${(q * 70 + rnd() * 80) | 0},${35 + rnd() * 35}%,${22 + rnd() * 42}%,.9)`; if (rnd() < 0.5) x.fillRect(k, y - h, w, h); else { x.beginPath(); x.ellipse(k + w / 2, y - h / 2, w / 2, h / 2, 0, 0, 7); x.fill(); } k += w + 5 + rnd() * 16; } }
      x.fillStyle = '#1c0f12'; x.fillRect(X + 60, 405, 390, 107); for (let k = 0; k < 3; k++) { const lx = X + 110 + k * 146, r = x.createRadialGradient(lx, 46, 2, lx, 46, 90); r.addColorStop(0, '#fff4d8'); r.addColorStop(0.2, '#ffdf9daa'); r.addColorStop(1, '#ffdf9d00'); x.fillStyle = r; x.fillRect(lx - 90, 0, 180, 140); }
      x.fillStyle = '#ffffff16'; x.beginPath(); x.moveTo(X + 90, 0); x.lineTo(X + 200, 0); x.lineTo(X + 60, 512); x.lineTo(X, 512); x.lineTo(X, 330); x.fill(); x.fillStyle = '#0d0a10'; x.fillRect(X, 0, 9, 512); x.fillRect(X + 503, 0, 9, 512); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; scene.add(new THREE.Mesh(mergeGeometries(shops), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.95, 0.95, 0.95) }))); }
  for (const k in parts) { const m = new THREE.Mesh(mergeGeometries(parts[k]), mats[k]); m.castShadow = k === 'wall'; m.receiveShadow = k !== 'glow'; scene.add(m); }

  // wet asphalt: a soft planar mirror laid over the road
  let wet = null;
  if (Q.reflect) {
    wet = new Reflector(new THREE.PlaneGeometry(83, 424), { textureWidth: innerWidth * Q.reflect, textureHeight: innerHeight * Q.reflect, multisample: 0, clipBias: 0.003, shader: {
      name: 'Wet', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv = textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec4 vUv; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec2 u=vUv.xy/vUv.w; vec3 V=normalize(cameraPosition-vW); float dist=length(cameraPosition-vW);
          float pud = smoothstep(.42,.68, n(vW.xz*.16)*.65+n(vW.xz*.55)*.35);
          float r = mix(.02,.003,pud); u += (vec2(n(vW.xz*7.),n(vW.xz*7.+9.))-.5)*mix(.018,.003,pud);
          vec3 c=vec3(0.); float w=0.; for(int i=-4;i<=4;i++){ float k=exp(-float(i*i)*.12); c+=min(texture2D(tDiffuse,u+vec2(r*.25*float((i&1)*2-1),r*float(i))).rgb,vec3(4.))*k; w+=k; } c/=w;
          float F = .06+.94*pow(1.-max(V.y,0.),4.);
          gl_FragColor=vec4(c, clamp(F*mix(.38,.95,pud),0.,.85)*exp(-dist*.004));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` } });
    wet.material.transparent = true; wet.material.depthWrite = false; wet.rotation.x = -Math.PI / 2; wet.position.set(33, 0.02, 0); wet.renderOrder = 1; scene.add(wet);
  } else { road.material.roughness = 0.3; road.material.metalness = 0.25; }

  // neon light pool follows the player: the nearest signs get real lights
  const lights = Array.from({ length: Q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 24, 1.6); scene.add(l); return l; });
  function update(t, px, pz) {
    tU.value = t; wave.offset.set(t * 0.012, t * 0.02);
    const a = foam.geometry.attributes.position; for (let k = 0; k < a.count; k++) a.setX(k, foamBase[k * 3] + Math.sin(t * 0.5 + foamBase[k * 3 + 1] * 0.12) * 0.9 + Math.sin(foamBase[k * 3 + 1] * 0.9 + t) * 0.25); a.needsUpdate = true;
    if (lights.length) { signs.sort((p, q) => (p.x - px) ** 2 + (p.z - pz) ** 2 - (q.x - px) ** 2 - (q.z - pz) ** 2); lights.forEach((l, k) => { const s = signs[k]; l.position.set(s.x, s.y, s.z); l.color.set(s.color); const d = Math.hypot(s.x - px, s.z - pz); l.intensity = 26 * Math.max(0, 1 - d / 60); }); }
  }
  return { boxes, posts, wet, update, glowTex };
}

// circle against the building footprints and posts; returns the push-out and normal
export function collide(W, x, z, r, out) {
  out.hit = false; out.x = x; out.z = z;
  for (const b of W.boxes) {
    if (x < b[0] - r || x > b[1] + r || z < b[2] - r || z > b[3] + r) continue;
    const cx = Math.max(b[0], Math.min(x, b[1])), cz = Math.max(b[2], Math.min(z, b[3])); let dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d < 1e-6) { const e = [x - b[0], b[1] - x, z - b[2], b[3] - z], m = e.indexOf(Math.min(...e)); out.nx = [-1, 1, 0, 0][m]; out.nz = [0, 0, -1, 1][m]; x += out.nx * (e[m] + r); z += out.nz * (e[m] + r); }
    else { out.nx = dx / d; out.nz = dz / d; x = cx + out.nx * r; z = cz + out.nz * r; }
    out.hit = true;
  }
  for (const p of W.posts) { const dx = x - p[0], dz = z - p[1], R = r + p[2]; if (dx > R || dx < -R || dz > R || dz < -R) continue; const d = Math.hypot(dx, dz); if (d < R && d > 1e-6) { out.nx = dx / d; out.nz = dz / d; x = p[0] + out.nx * R; z = p[1] + out.nz * R; out.hit = true; } }
  const lim = (v, a, b, k) => { if (v < a) { out.hit = true; out.nx = k ? 0 : 1; out.nz = k ? 1 : 0; return a; } if (v > b) { out.hit = true; out.nx = k ? 0 : -1; out.nz = k ? -1 : 0; return b; } return v; };
  x = lim(x, L.playerMinX, L.playerMaxX, 0); z = lim(z, -L.zEnd - 2 + r, L.zEnd + 2 - r, 1);
  out.x = x; out.z = z; return out;
}
