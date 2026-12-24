import * as THREE from 'three';
import { makeShells, furMaterial, furUniforms } from './fur.js';
import { HairBuilder, hairMaterial } from './hair.js';
// Rufus: a 13 lb Yorkie-poo. One smooth organic surface sculpted over a dog skeleton.
// Sculpt space: x = side, u = up, f = forward. The skeleton's bind space is (x, -f, u).
const S = (b, a, ra, c = a, rc = ra, k = 0.09) => ({ b, a, c, ra, rc, k });           // capsule on a bone
const E = (b, a, r, k = 0.07) => ({ b, a, r, k, ell: true });                          // ellipsoid
const both = (fn) => [fn(1, 'L'), fn(-1, 'R')].flat();
const HEAD = [0, 0.66, 0.66];
// The head is sculpted at HEAD, then enlarged and dropped to give him a puppy's short neck.
const SQUAT = 0.78, HS = 1.3, HV = [HS, HS / SQUAT, HS], HO = [0, 0.6, 0.56]; // the whole dog is squashed to SQUAT for short legs; the head is pre-stretched to cancel it
const toHead = (x, u, f) => [(x - HO[0]) / HV[0] + HEAD[0], (u - HO[1]) / HV[1] + HEAD[1], (f - HO[2]) / HV[2] + HEAD[2]];
const fromHead = (p) => p.map((v, i) => (v - HEAD[i]) * HV[i] + HO[i]);
const isHead = (b) => /Head|Ear/.test(b);
const PARTS = [
  S('Torso2', [0, -0.03, 0.17], 0.285, [0, -0.03, -0.2], 0.275, 0.12),
  S('Torso', [0, -0.03, -0.2], 0.275, [0, -0.01, -0.38], 0.265, 0.12),
  S('Back', [0, -0.01, -0.38], 0.265, [0, 0, -0.55], 0.245, 0.12),
  S('Torso3', [0, 0.06, 0.24], 0.23, [0, 0.2, 0.37], 0.19, 0.12),
  S('Neck1', [0, 0.2, 0.37], 0.185, [0, 0.33, 0.45], 0.165),
  S('Neck2', [0, 0.33, 0.45], 0.165, [0, 0.4, 0.5], 0.15),
  S('Tail1', [0, 0.14, -0.72], 0.06, [0, 0.27, -0.83], 0.065),
  S('Tail2', [0, 0.27, -0.83], 0.07, [0, 0.38, -0.84], 0.075),
  S('Tail3', [0, 0.38, -0.84], 0.075, [0, 0.46, -0.78], 0.06),
  ...both((s, n) => [
    S('FrontUpperLeg.' + n, [s * 0.15, -0.02, 0.23], 0.12, [s * 0.165, -0.245, 0.19], 0.092),
    S('FrontLowerLeg.' + n, [s * 0.165, -0.245, 0.19], 0.09, [s * 0.165, -0.66, 0.265], 0.075),
    S('FF.' + n, [s * 0.165, -0.71, 0.27], 0.078, [s * 0.165, -0.725, 0.34], 0.066),
    S('BackLeg.' + n, [s * 0.14, 0.02, -0.56], 0.17, [s * 0.18, -0.16, -0.45], 0.125),
    S('BackUpperLeg.' + n, [s * 0.185, -0.16, -0.45], 0.115, [s * 0.189, -0.47, -0.84], 0.075),
    S('BackLowerLeg.' + n, [s * 0.189, -0.47, -0.84], 0.074, [s * 0.189, -0.67, -0.79], 0.072),
    S('FFB.' + n, [s * 0.189, -0.71, -0.78], 0.078, [s * 0.189, -0.725, -0.7], 0.066),
  ]),
  // head: broad round skull, short deep muzzle, full cheeks, small open jaw
  E('Head', [0, 0.675, 0.645], [0.258, 0.222, 0.235], 0.08),
  E('Head', [0, 0.59, 0.865], [0.108, 0.082, 0.125], 0.08),
  E('Head', [0, 0.468, 0.815], [0.092, 0.05, 0.105], 0.05),
  ...both((s) => [
    E('Head', [s * 0.085, 0.552, 0.85], [0.092, 0.075, 0.095], 0.05),
    E('Head', [s * 0.145, 0.585, 0.71], [0.09, 0.105, 0.115], 0.08),
    E('Head', [s * 0.115, 0.772, 0.81], [0.075, 0.03, 0.05], 0.06),
  ]),
  ...both((s, n) => [
    S('EarA.' + n, [s * 0.2, 0.815, 0.61], 0.04, [s * 0.305, 0.74, 0.625], 0.046, 0.03),
    { ...E('EarB.' + n, [s * 0.338, 0.605, 0.635], [0.036, 0.135, 0.095], 0.025) },
  ]),
];
function sdPart(p, x, u, f) {
  if (isHead(p.b)) { const q = toHead(x, u, f); return sdRaw(p, ...q) * HS; }
  return sdRaw(p, x, u, f);
}
function sdRaw(p, x, u, f) {
  if (p.ell) {
    const X = (x - p.a[0]) / p.r[0], U = (u - p.a[1]) / p.r[1], F = (f - p.a[2]) / p.r[2];
    const k0 = Math.hypot(X, U, F), k1 = Math.hypot(X / p.r[0], U / p.r[1], F / p.r[2]);
    return k1 < 1e-6 ? -Math.min(...p.r) : k0 * (k0 - 1) / k1;
  }
  const { a, c } = p, bx = c[0] - a[0], bu = c[1] - a[1], bf = c[2] - a[2];
  const l = bx * bx + bu * bu + bf * bf;
  const t = l ? Math.min(1, Math.max(0, ((x - a[0]) * bx + (u - a[1]) * bu + (f - a[2]) * bf) / l)) : 0;
  return Math.hypot(x - a[0] - bx * t, u - a[1] - bu * t, f - a[2] - bf * t) - (p.ra + (p.rc - p.ra) * t);
}
const CO = [0, 0.215, 0.375], CT = 0.72; // collar centre and tilt
const EYES = [[0.112, 0.69, 0.842], [-0.112, 0.69, 0.842]];
const mouth = (x, u, f) => Math.hypot(x / 0.074, (u - 0.5 - x * x * 5) / 0.027, (f - 0.93) / 0.12);
function sdf(x, u, f) {
  let d = 9;
  for (const p of PARTS) {
    const e = sdPart(p, x, u, f), h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
    d = Math.min(d, e) - h * h * p.k * 0.25;
  }
  [x, u, f] = toHead(x, u, f);
  for (const e of EYES) d = Math.max(d, 0.0462 - Math.hypot(x - e[0], u - e[1], f - e[2])); // sockets
  const mo = Math.hypot(x / 0.074, (u - 0.5 - x * x * 5) / 0.027, (f - 0.93) / 0.12);                  // open mouth
  return Math.max(d, (1 - mo) * 0.04);
}

function surfaceNets(cell) {
  const lo = [-0.56, -0.84, -1.0], hi = [0.56, 1.08, 1.1];
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1), [nx, nu, nf] = n;
  const v = new Float32Array(nx * nu * nf), at = (i, j, k) => i + nx * (j + nu * k);
  for (let k = 0; k < nf; k++) for (let j = 0; j < nu; j++) for (let i = 0; i < nx; i++)
    v[at(i, j, k)] = sdf(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nf - 1; k++) for (let j = 0; j < nu - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let c = 0, X = 0, U = 0, F = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, o = [0, 0, 0]; o[(ax + 1) % 3] = e & 1; o[(ax + 2) % 3] = (e >> 1) & 1;
      const q = [...o]; q[ax] = 1;
      const A = v[at(i + o[0], j + o[1], k + o[2])], B = v[at(i + q[0], j + q[1], k + q[2])];
      if (A < 0 === B < 0) continue;
      const t = A / (A - B); c++; X += o[0] + (q[0] - o[0]) * t; U += o[1] + (q[1] - o[1]) * t; F += o[2] + (q[2] - o[2]) * t;
    }
    if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + X / c) * cell, lo[1] + (j + U / c) * cell, lo[2] + (k + F / c) * cell); }
  }
  const st = [1, nx, nx * nu];
  for (let k = 1; k < nf - 1; k++) for (let j = 1; j < nu - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k);
    for (let ax = 0; ax < 3; ax++) {
      const A = v[o] < 0, B = v[o + st[ax]] < 0; if (A === B) continue;
      const s1 = st[(ax + 1) % 3], s2 = st[(ax + 2) % 3];
      const a = id[o], b = id[o - s1], c = id[o - s1 - s2], d = id[o - s2];
      // (x,u,f)->(x,-f,u) is a proper rotation, so winding carries over
      if (A) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
    }
  }
  return { pos, idx };
}
function irisCanvas() { // equirectangular eyeball: dark chestnut iris, big soft pupil, a sliver of white
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#2a1a15'; x.fillRect(0, 0, 512, 256);
  const g = x.createRadialGradient(256, 128, 8, 256, 128, 82); g.addColorStop(0, '#020101'); g.addColorStop(0.52, '#040202'); g.addColorStop(0.62, '#38200f'); g.addColorStop(0.8, '#5e3a1c'); g.addColorStop(0.93, '#2a1207'); g.addColorStop(1, '#120806'); x.fillStyle = g; x.beginPath(); x.arc(256, 128, 82, 0, 7); x.fill();
  x.globalAlpha = 0.25; x.strokeStyle = '#94683a'; for (let i = 0; i < 70; i++) { const a = i / 70 * 6.283; x.beginPath(); x.moveTo(256 + Math.cos(a) * 50, 128 + Math.sin(a) * 50); x.lineTo(256 + Math.cos(a) * 68, 128 + Math.sin(a) * 68); x.stroke(); } return c;
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function buildRufus(gltf, { cell = 0.025, shells = 5, hairs = 62000, dense = 1 } = {}) {
  const root = gltf.scene, meshes = []; root.scale.y *= SQUAT;
  root.traverse((o) => o.isSkinnedMesh && meshes.push(o));
  const mesh = meshes[0], old = mesh.skeleton;
  meshes.slice(1).forEach((m) => m.removeFromParent());
  const bones = [...old.bones], inv = old.boneInverses.map((m) => m.clone());
  const clean = (s) => s.replace(/[.\s]/g, '');
  const index = Object.fromEntries(bones.map((b, i) => [clean(b.name), i]));
  const head = bones[index.Head], headInv = inv[index.Head];
  const bind = (p) => new THREE.Vector3(p[0], -p[2], p[1]);
  // floppy ears get their own two-joint chains, swung by springs instead of the clips
  const ears = [];
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    let parentInv = headInv, parent = head; const chain = [];
    for (const [name, p] of [['EarA', fromHead([s * 0.2, 0.81, 0.62])], ['EarB', fromHead([s * 0.325, 0.72, 0.63])]]) {
      const T = new THREE.Matrix4().setPosition(bind(p)), b = new THREE.Bone();
      b.name = name + n; new THREE.Matrix4().multiplyMatrices(parentInv, T).decompose(b.position, b.quaternion, b.scale);
      parent.add(b); index[name + n] = bones.length; bones.push(b);
      parentInv = T.clone().invert(); inv.push(parentInv); parent = b; chain.push({ b, rest: b.quaternion.clone() });
    }
    ears.push({ s, chain, a: 0, v: 0, sw: 0, sv: 0 });
  }
  // skin
  const { pos, idx } = surfaceNets(cell), n = pos.length / 3;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
  const len = new Float32Array(n), sil = new Float32Array(n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const HP = PARTS.filter((p) => isHead(p.b));
  const skinAt = (x, u, f, inHead) => {
    const w = {}; for (const p of PARTS) { if (inHead && !/Head|Ear|Neck2/.test(p.b)) continue; const k = clean(p.b); w[k] = Math.max(w[k] || 0, Math.exp(-Math.max(-0.1, sdPart(p, x, u, f)) * 26)); }
    const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4); while (top.length < 4) top.push(['Head', 0]); const sum = top.reduce((a, b) => a + b[1], 0);
    return { i: top.map((q) => index[q[0]]), w: top.map((q) => q[1] / sum) };
  };
  const charcoal = new THREE.Color(0x131010), brown = new THREE.Color(0x1d1613), white = new THREE.Color(0xd9d2c8), grey = new THREE.Color(0x6d6864), skin = new THREE.Color(0x120d0d), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], u = pos[i * 3 + 1], f = pos[i * 3 + 2], ax = Math.abs(x), e = 0.012;
    P.set([x, -f, u], i * 3);
    const g = new THREE.Vector3(sdf(x + e, u, f) - sdf(x - e, u, f), -(sdf(x, u, f + e) - sdf(x, u, f - e)), sdf(x, u + e, f) - sdf(x, u - e, f)).normalize();
    N.set([g.x, g.y, g.z], i * 3);
    const inHead = f > 0.3 && Math.min(...HP.map((p) => sdPart(p, x, u, f))) < 0.02;
    const sk = skinAt(x, u, f, inHead); si.set(sk.i, i * 4); sw.set(sk.w, i * 4);
    // coat map, read off the photos (head features use head coordinates)
    const body = [x, u, f]; const [hx, hu, hf] = toHead(x, u, f);
    const blaze = 0.85 * ss(0.075, 0.03, Math.abs(x - 0.015)) * ss(0.24, 0.3, f) * ss(0.02, 0.1, u) * ss(0.36, 0.26, u) * (inHead ? 0 : 1);
    const leg = ss(-0.2, -0.4, u);
    const H = inHead ? 1 : 0, hax = Math.abs(hx);
    const ear = H * ss(0.255, 0.3, hax);
    const muzzle = H * ss(0.79, 0.88, hf) * ss(0.70, 0.62, hu) * (1 - ear);
    const beard = H * ss(0.6, 0.5, hu) * ss(0.7, 0.82, hf) * (1 - ear);
    const brow = H * ss(0.7, 0.75, hu) * ss(0.78, 0.86, hf) * ss(0.03, 0.07, hax);
    const bridge = H * ss(0.05, 0.02, hax) * ss(0.82, 0.9, hf) * ss(0.6, 0.64, hu);
    c.copy(charcoal).lerp(brown, 0.45 * ss(0.1, -0.3, f) + 0.25 * leg).lerp(grey, 0.3 * Math.max(muzzle, beard * 0.9)).lerp(white, Math.max(blaze * 0.5, 0)).lerp(charcoal, bridge * 0.5);
    let L = 0.004;
    // keep the eyes, nose and mouth clear of hair
    for (const q of EYES) { const d = Math.hypot(hx - q[0], hu - q[1], hf - q[2]); L *= ss(0.052, 0.125, d); if (d < 0.056) c.copy(skin); }
    L *= ss(0.045, 0.12, Math.hypot(hx, hu - 0.63, hf - 1.0));
    const mo = mouth(hx, hu, hf); L *= ss(1.35, 1.8, mo); if (mo < 1.35) c.copy(skin);
    if (u < -0.76) L *= 0.3;
    if (!inHead) L *= 0.2 + 0.8 * ss(0.035, 0.075, Math.abs((u - CO[1]) * Math.cos(CT) + (f - CO[2]) * Math.sin(CT)));
    len[i] = L; sil[i] = 0;
    C.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s));
  A('position', P, 3); A('normal', N, 3); A('color', C, 3); A('aLen', len, 1); A('aSilver', sil, 1); A('skinIndex', si, 4); A('skinWeight', sw, 4);
  g.setIndex(idx);
  mesh.geometry = makeShells(g, shells);
  mesh.material = furMaterial({ density: 120, curl: 0.012, droop: 0.6, silver: 0x77716c });
  mesh.bind(new THREE.Skeleton(bones, inv), mesh.bindMatrix);
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  // one cheap skin-only copy casts the shadow instead of every fur layer
  const caster = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  mesh.parent.add(caster); caster.position.copy(mesh.position); caster.quaternion.copy(mesh.quaternion); caster.scale.copy(mesh.scale);
  caster.bind(mesh.skeleton, mesh.bindMatrix); caster.castShadow = true; caster.frustumCulled = false;

  // ---- strand hair
  const H = new HairBuilder(), R = (() => { let q = 11; return () => (q = (q * 16807) % 2147483647) / 2147483647; })();
  const grad = (x, u, f, e = 0.008) => { const g = [sdf(x + e, u, f) - sdf(x - e, u, f), sdf(x, u + e, f) - sdf(x, u - e, f), sdf(x, u, f + e) - sdf(x, u, f - e)], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  const area = new Float32Array(idx.length / 3); let tot = 0;
  const want = (hx, hu, hf, hd, u) => (hd ? 3 : u < -0.3 ? 0.75 : 1);
  for (let k = 0; k < area.length; k++) { const [a, b, d] = [idx[k * 3], idx[k * 3 + 1], idx[k * 3 + 2]], A3 = (q) => [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]], pa = A3(a), pb = A3(b), pd = A3(d), e1 = pb.map((v, i) => v - pa[i]), e2 = pd.map((v, i) => v - pa[i]); const cr = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]); tot += cr * want(0, 0, 0, pa[1] > 0.33 && pa[2] > 0.25, pa[1]); area[k] = tot; }
  const palette = { coal: [0.0125, 0.0112, 0.011], ash: [0.036, 0.0325, 0.031], silver: [0.185, 0.172, 0.16], grey: [0.085, 0.078, 0.073], cream: [0.5, 0.45, 0.4], rust: [0.042, 0.027, 0.018] };
  // Guides first: one wavy curve per lock. Then a bundle of hairs that start apart and meet at the tip.
  const per = 13, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((q) => q / l); };
  for (let h = 0; h < hairs / per; h++) {
    let lo = 0, hi = area.length - 1; const pickA = ((h + R()) / (hairs / per)) * tot; while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < pickA) lo = m + 1; else hi = m; }
    let r1 = R(), r2 = R(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } const v = [0, 1, 2].map((q) => idx[lo * 3 + q]);
    let [x, u, f] = [0, 1, 2].map((q) => pos[v[0] * 3 + q] * (1 - r1 - r2) + pos[v[1] * 3 + q] * r1 + pos[v[2] * 3 + q] * r2);
    const P0 = [x, u, f], [hx, hu, hf] = toHead(x, u, f), hax = Math.abs(hx), sgn = Math.sign(hx) || 1;
    const hd = f > 0.3 && Math.min(...HP.map((p) => sdPart(p, x, u, f))) < 0.02, N0 = grad(x, u, f);
    const ear = hd ? ss(0.235, 0.265, hax) * ss(0.43, 0.48, hu) : 0, muz = hd ? ss(0.79, 0.87, hf) * ss(0.7, 0.63, hu) * (1 - ear) : 0, beard = hd ? ss(0.545, 0.5, hu) * ss(0.68, 0.78, hf) * (1 - ear) : 0;
    const eyeD = Math.min(...EYES.map((e) => Math.hypot(hx - e[0], hu - e[1], hf - e[2]))), brow = hd ? ss(0.725, 0.75, hu) * ss(0.83, 0.79, hu) * ss(0.72, 0.79, hf) * ss(0.03, 0.07, hax) * (1 - ear) : 0, top = hd ? ss(0.77, 0.83, hu) * (1 - ear) : 0, cheek = hd ? ss(0.15, 0.2, hax) * (1 - ear) * ss(0.72, 0.62, hu) : 0;
    const noseD = Math.hypot(hx / 1.25, hu - 0.617, hf - 0.99), mo = hd ? mouth(hx, hu, hf) : 9; if (hd && (eyeD < 0.0465 || noseD < 0.042 || mo < 1.15)) continue; if (u < -0.75) continue;
    let F, L, amp, turns, lift, W = 0.0052, sp = 0.03, soft = 0.86; // comb direction, length, curl radius, curl turns, lift off the skin, hair width, lock width
    if (!hd) {
      F = [0.35 * Math.sign(x) * ss(0.02, 0.15, Math.abs(x)), -0.8, -0.4]; L = 0.1 + 0.05 * R(); amp = 0.02; turns = 1.15; lift = 0.6; sp = 0.034;
      if (f > 0.25) { F = [x * 1.5, -1, 0.1]; L *= 1.15; } if (u < -0.3) { F = [0, -1, 0.05]; L *= 0.75; amp *= 0.8; } if (f < -0.7 && u > 0.08) { F = [Math.sign(x) * 0.3, 0.3, -0.7]; L *= 1.45; }
      L *= 0.12 + 0.88 * ss(0.05, 0.15, Math.abs((u - CO[1]) * Math.cos(CT) + (f - CO[2]) * Math.sin(CT) - 0.03));
    } else {
      if (ear > 0.4) { F = [sgn * 0.12, -1, 0.02]; L = 0.085 + 0.035 * R(); amp = 0.016; turns = 1.4; lift = 0.5; W = 0.0046; soft = 0.85; }
      else if (beard > 0.35) { F = [hx * 3, -1, 0.3]; L = 0.045 + 0.018 * R(); amp = 0.005; turns = 0.5; lift = 0.5; W = 0.0036; sp = 0.026; soft = 0.55; }
      else if (muz > 0.3) { const o = unit([hx, hu - 0.66, 0]); F = [o[0] * 1.2, o[1] * 0.7 - 0.5, -0.12]; L = 0.03 + 0.05 * ss(0.05, 0.13, noseD) * (0.85 + 0.25 * R()); amp = 0.004; turns = 0.5; lift = 0.42; W = 0.0033; sp = 0.024; soft = 0.55; if (hu > 0.635 && hax < 0.09) { F = [sgn * 0.55, 0.75, -0.55]; L = 0.045; } if (hax < 0.08 && hu < 0.575 && hu > 0.52) L *= 0.72; }
      else if (brow > 0.3) { F = [sgn * 1, 0.1, 0.12]; L = 0.05 + 0.02 * R(); amp = 0.005; turns = 0.6; lift = 0.5; W = 0.0038; sp = 0.024; soft = 0.6; }
      else if (top > 0.3) { const pt = ss(0, 0.06, hax); F = [sgn * pt + 0.25 * Math.sin(hf * 40), 0.35 - hax * 2.5, hf > 0.72 ? 0.3 : -0.35]; L = (0.07 + 0.035 * R()) * (1 - 0.45 * ss(0.1, 0.2, hax)); amp = 0.012; turns = 0.8; lift = 0.62; W = 0.0044; soft = 0.75; }
      else { F = [sgn * 0.5, -0.75, hf > 0.7 ? -0.25 : -0.6]; L = 0.05 + 0.02 * R(); amp = 0.007; turns = 0.7; lift = 0.4; W = 0.0038; sp = 0.025; soft = 0.65; if (eyeD < 0.12) { const o = EYES[hx > 0 ? 0 : 1], q = unit([hx - o[0], hu - o[1], 0]); F = [q[0], q[1], -0.4]; } }
      L *= HS * 0.92 * (0.5 + 0.5 * ss(0.05, 0.1, eyeD));
    }
    const seg = L > 0.075 ? 8 : 6, st = L / (seg - 1), Fu = unit(F), lk = (a, b, c) => Math.sin(x * a + 1.7 * Math.sin(u * b)) + Math.sin(u * c + 1.3 * Math.sin(f * a)), ph = lk(19, 13, 17) * 1.6 + R() * 1.6, hand = R() < 0.5 ? -1 : 1, tier = 0.35 + 0.65 * R();
    let D = unit([0, 1, 2].map((q) => N0[q] * lift + Fu[q] + (R() - 0.5) * 0.35)); const base = [], G2 = []; let c0 = [x - N0[0] * 0.008, u - N0[1] * 0.008, f - N0[2] * 0.008];
    for (let k = 0; k < seg; k++) {
      const a = k / (seg - 1), s1 = unit(cross(D, N0)), s2 = cross(s1, D), th = ph + hand * turns * 6.283 * a, am = amp * Math.sqrt(a) * (0.8 + 0.4 * R() * 0);
      let g = [0, 1, 2].map((q) => c0[q] + (s1[q] * Math.cos(th) + s2[q] * (0.4 + 0.6 * Math.sin(th))) * am); const d = sdf(...g); const clear = 0.008 + (hd ? 0.022 : 0.034) * a * tier; if (k && d < clear) { const n = grad(...g); g = g.map((q, i) => q + n[i] * (clear - d)); }
      G2.push(g); base.push([s1, s2]); c0 = c0.map((q, i) => q + D[i] * st); D = unit([D[0], D[1] - (hd ? 0.16 : 0.12), D[2]]); const d2 = sdf(...c0); if (d2 < 0.008) { const n = grad(...c0); c0 = c0.map((q, i) => q + n[i] * (0.012 - d2)); }
    }
    const rootS = skinAt(...P0, hd), sk = G2.map((g, k) => (ear > 0.4 ? skinAt(P0[0], P0[1] - st * k, P0[2], true) : rootS));
    const blaze = hd ? 0 : ss(0.11, 0.05, Math.abs(P0[0] - 0.015)) * ss(0.22, 0.3, P0[2]) * ss(-0.16, -0.04, P0[1]);
    const under = hd ? ss(0.5, 0.43, hu) * ss(0.7, 0.8, hf) : 0, sPr = (hd ? 0.08 + 0.78 * Math.max(muz, beard) + 0.42 * brow + 0.05 * ear + 0.13 * top + 0.12 * cheek : 0.035 + 0.85 * blaze) * (0.35 + 1.3 * R()), lockV = 0.7 + 0.6 * R(), rusty = !hd && R() < 0.14;
    const nn0 = N0.map((q) => q * 0.85);
    for (let q = 0; q < per; q++) {
      const ra = R() * 6.283, rr = Math.sqrt(R()) * sp, ox = Math.cos(ra) * rr, oy = Math.sin(ra) * rr, stray = R() < 0.1 ? 0.5 : 1, cut = 0.82 + 0.18 * R();
      const pts = G2.map((g, k) => { const a = k / (seg - 1), i = a * cut * (seg - 1), j = Math.min(seg - 2, i | 0), t = i - j, keep = 1 - stray * soft * a ** 0.75, [s1, s2] = base[0]; const e = [0, 1, 2].map((w) => G2[j][w] * (1 - t) + G2[j + 1][w] * t + (s1[w] * ox + s2[w] * oy * 0.35) * keep); return [e[0], -e[2], e[1]]; });
      const isS = R() < sPr, tc = isS ? (blaze > 0.4 || under > R() * 1.5 ? palette.cream : palette.silver) : rusty ? palette.rust : R() < (hd ? 0.3 + 0.6 * Math.max(muz, beard, brow, 0.5 * cheek * (1 - ear)) : 0.5) ? (R() < Math.max(muz, beard) * 0.7 ? palette.grey : palette.ash) : palette.coal, v2 = lockV * (0.75 + 0.5 * R()), rc = isS ? tc.map((w) => w * 0.4 * v2) : [0.006, 0.005, 0.005];
      const nn = unit([nn0[0] + (R() - 0.5) * 0.45, nn0[1] + (R() - 0.5) * 0.45, nn0[2] + (R() - 0.5) * 0.45]);
      H.strand(pts, [nn[0], -nn[2], nn[1]], sk, W * 0.42 * dense * (0.7 + 0.6 * R()), rc, tc.map((w) => w * v2));
    }
  }
  const hair = new THREE.SkinnedMesh(H.build(), hairMaterial({})); mesh.parent.add(hair); hair.position.copy(mesh.position); hair.quaternion.copy(mesh.quaternion); hair.scale.copy(mesh.scale); hair.bind(mesh.skeleton, mesh.bindMatrix); hair.frustumCulled = false; hair.layers.set(1); /* skipped by the puddle mirror */ hair.receiveShadow = true;

  // rigid pieces, placed in sculpt space and carried by a bone
  const carry = (bone) => {
    const o = new THREE.Group(); inv[index[bone]].decompose(o.position, o.quaternion, o.scale);
    const r = new THREE.Group(); r.rotation.x = Math.PI / 2; o.add(r); bones[index[bone]].add(o); return r; // r: (x, u, f)
  };
  const put = (par, geo, mat, p, r = [0, 0, 0], s = [1, 1, 1]) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); m.castShadow = true; par.add(m); return m; };
  const face = new THREE.Group(); face.scale.set(...HV); face.position.set(...HEAD.map((v, i) => HO[i] - v * HV[i])); carry('Head').add(face); const ball = new THREE.SphereGeometry(1, 28, 20);
  const gloss = (color, rough = 0.12) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.05 });
  const lids = [], lidM = new THREE.MeshStandardMaterial({ color: 0x0b0808, roughness: 0.85, side: 2 });
  const upper = new THREE.SphereGeometry(0.0462, 28, 10, 0, 6.2832, 0, 0.98), rimG = new THREE.TorusGeometry(0.0425, 0.0045, 10, 36);
  const iris = new THREE.CanvasTexture(irisCanvas()); iris.colorSpace = THREE.SRGBColorSpace;
  const eyeM = new THREE.MeshPhysicalMaterial({ map: iris, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.3 });
  for (const e of EYES) {
    const s = Math.sign(e[0]), g = new THREE.Group(); g.position.set(...e); g.rotation.set(0.02, s * 0.16, 0); face.add(g);
    const b = put(g, new THREE.SphereGeometry(0.045, 32, 24), eyeM, [0, 0, 0]); b.rotation.y = -Math.PI / 2;
    for (const [px, py, q] of [[-0.012, 0.017, 0.0062], [0.013, -0.012, 0.0028]]) put(g, ball, new THREE.MeshBasicMaterial({ color: 0xfff6ea }), [px, py, 0.0405], [0, 0, 0], [q, q, 0.002]);
    const up = put(g, upper, lidM, [0, 0, 0], [0.12, 0, s * -0.1]); put(g, rimG, lidM, [0, 0, 0.0125]); lids.push(up);
  }
  const noseM = new THREE.MeshPhysicalMaterial({ color: 0x0b0a0b, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.35 });
  const ng = new THREE.SphereGeometry(1, 40, 30), np = ng.attributes.position; // one leather pad: broad on top, narrow below, creased, with two nostrils pressed in
  for (let i = 0; i < np.count; i++) { let nx = np.getX(i), ny = np.getY(i), nz = np.getZ(i); const w = ny > 0 ? 1 - 0.18 * ny * ny : 1 - 0.42 * ny * ny; let k = 1; for (const s of [1, -1]) k -= 0.3 * Math.exp(-(((nx - s * 0.5) / 0.2) ** 2 + ((ny + 0.12) / 0.2) ** 2)) * (nz > 0); k -= 0.1 * Math.exp(-((nx / 0.07) ** 2)) * ss(0.1, -0.4, ny); np.setXYZ(i, nx * w * k, ny * k, nz * k); }
  ng.computeVertexNormals(); put(face, ng, noseM, [0, 0.613, 0.978], [0.1, 0, 0], [0.057, 0.044, 0.044]);
  for (const s of [1, -1]) { put(face, ball, new THREE.MeshBasicMaterial({ color: 0 }), [s * 0.0245, 0.6085, 1.0035], [0, s * 0.5, s * 0.4], [0.0095, 0.0065, 0.006]); }
  put(face, ball, new THREE.MeshBasicMaterial({ color: 0x0a0303 }), [0, 0.506, 0.855], [0, 0, 0], [0.076, 0.03, 0.05]);
  const tongue = new THREE.Group(); tongue.position.set(0, 0.503, 0.868); tongue.rotation.x = 0.72; face.add(tongue);
  const tg = new THREE.SphereGeometry(1, 20, 14), tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) { const z = tp.getZ(i); tp.setY(i, tp.getY(i) - 0.55 * Math.max(0, z) ** 2 - 0.35 * Math.exp(-((tp.getX(i) / 0.12) ** 2)) * Math.max(0, tp.getY(i))); }
  tg.computeVertexNormals();
  put(tongue, tg, gloss(0xb03c4a, 0.5), [0, 0, 0.055], [0, 0, 0], [0.05, 0.018, 0.078]);

  // stars-and-stripes collar and bone tag
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 32; const x = cv.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = '#1d2f7a'; x.fillRect(i * 64, 0, 40, 32); x.fillStyle = '#fff'; for (let k = 0; k < 6; k++) x.fillRect(i * 64 + 5 + (k % 3) * 13, 6 + (k > 2 ? 14 : 0), 5, 5); for (let k = 0; k < 6; k++) { x.fillStyle = k % 2 ? '#fff' : '#c4202c'; x.fillRect(i * 64 + 40, k * 5.4, 24, 5.4); } }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  const col = carry('Neck2'), ring = new THREE.Group(); ring.position.set(...CO); ring.rotation.x = CT; col.add(ring);
  put(ring, new THREE.CylinderGeometry(0.236, 0.256, 0.068, 40, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: 2 }), [0, 0, 0]);
  const steel = new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 1, roughness: 0.2 });
  const tag = new THREE.Group(); tag.position.set(0, -0.02, 0.262); tag.rotation.x = -0.55; tag.scale.setScalar(1.25); ring.add(tag);
  put(tag, new THREE.TorusGeometry(0.018, 0.004, 8, 18), steel, [0, -0.02, 0.004]);
  const bs = new THREE.Shape(); bs.moveTo(-0.03, -0.012); bs.lineTo(0.03, -0.012); bs.absarc(0.036, -0.018, 0.016, -2.4, 0.9); bs.absarc(0.036, 0.018, 0.016, -0.9, 2.4); bs.lineTo(-0.03, 0.012); bs.absarc(-0.036, 0.018, 0.016, 0.7, 4.0); bs.absarc(-0.036, -0.018, 0.016, 2.3, 5.5);
  put(tag, new THREE.ExtrudeGeometry(bs, { depth: 0.006, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }), steel, [0, -0.062, 0.002]);
  // cone of shame, worn after a trip to the vet
  const cone = put(face, new THREE.CylinderGeometry(0.62, 0.2, 0.5, 40, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xeef4ff, transparent: true, opacity: 0.42, roughness: 0.25, side: 2, depthWrite: false }), [0, 0.62, 0.76], [Math.PI / 2 - 0.12, 0, 0]);
  cone.visible = false; cone.castShadow = false;

  const qx = new THREE.Quaternion(), eu = new THREE.Euler();
  let blink = 2, prevY = 0;
  return {
    root, mesh, cone, tongue,
    // turn: turning rate, wind: 0-1 airflow over the ears, bob: vertical speed
    update(dt, { turn = 0, wind = 0, bob = 0, t = 0 } = {}) {
      for (const e of ears) {
        const flap = wind * (0.95 + 0.4 * Math.sin(t * 19 + e.s)), target = flap - bob * 0.09;
        e.v += ((target - e.a) * 130 - e.v * 9) * dt; e.a += e.v * dt;
        e.sv += ((turn * 0.25 + wind * 0.35 * Math.sin(t * 13)) - e.sw) * 110 * dt - e.sv * 8 * dt; e.sw += e.sv * dt;
        e.chain.forEach((c, i) => {
          eu.set(-(e.a * (i ? 0.7 : 0.35)), e.s * -(Math.max(0, e.a) * (i ? 0.5 : 0.55)) + e.sw * 0.3, 0);
          c.b.quaternion.copy(c.rest).premultiply(qx.setFromEuler(eu));
        });
      }
      blink -= dt; if (blink < 0) blink = 2 + Math.random() * 3;
      const o = blink < 0.13 ? 1.15 : 0.12; lids.forEach((l) => (l.rotation.x = o));
      tongue.rotation.x = 0.72 + 0.07 * Math.sin(t * 11);
    },
  };
}
export { furUniforms };
