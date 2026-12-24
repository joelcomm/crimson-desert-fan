import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Cars are measured objects, so they are drawn from numbers: metres, +z is forward.
const W = 0.93, AX = 1.36, WR = 0.345;
const trimMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 });
const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdfe3ea, roughness: 0.12, metalness: 1 });
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0c0d14, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.86, envMapIntensity: 1.8 });
const clearMat = new THREE.MeshPhysicalMaterial({ color: 0x9fc3cc, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.1, side: 2, depthWrite: false, envMapIntensity: 1 });
const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
const paints = new Map();
const paint = (c) => { if (!paints.has(c)) paints.set(c, new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.25 })); return paints.get(c); };

const tint = (g, c, k = 1) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const col = new THREE.Color(c).multiplyScalar(k), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const bx = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
// extrude a (z, y) outline across the car
function slab(shape, half, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: 2 * (half - bevel), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10 });
  g.translate(0, 0, -(half - bevel)); g.rotateY(-Math.PI / 2); g.scale(-1, 1, 1); // z,y outline -> forward is +z
  const p = g.attributes.position, n = g.attributes.normal; // mirrored: flip winding
  for (let i = 0; i < p.count; i += 3) for (const a of [p, n]) for (let k = 0; k < 3; k++) { const t = a.array[i * 3 + k]; a.array[i * 3 + k] = a.array[i * 3 + 6 + k]; a.array[i * 3 + 6 + k] = t; }
  g.computeVertexNormals(); g.deleteAttribute('uv'); return g;
}
const arch = (s, z) => { s.lineTo(z + 0.42, 0.24); s.absarc(z, WR, 0.43, -0.25, Math.PI + 0.25, false); };
function lower(notch) {
  const s = new THREE.Shape(); s.moveTo(2.2, 0.3); arch(s, AX); s.lineTo(-AX + 0.42, 0.2); arch(s, -AX); s.lineTo(-2.2, 0.32);
  s.quadraticCurveTo(-2.34, 0.55, -2.27, 0.8); s.quadraticCurveTo(-2.2, 0.93, -1.9, 0.94);
  if (notch) { s.lineTo(-1.0, 0.95); s.lineTo(-0.95, 0.42); s.lineTo(0.62, 0.42); s.lineTo(0.72, 0.93); } else s.lineTo(0.72, 0.93);
  s.quadraticCurveTo(1.7, 0.86, 2.1, 0.72); s.quadraticCurveTo(2.33, 0.6, 2.2, 0.3); return s;
}
const poly = (pts) => { const s = new THREE.Shape(); pts.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]))); return s; };

const cache = {};
function kit(kind) {
  if (cache[kind]) return cache[kind];
  const open = kind === 'convertible', body = [], trim = [], chrome = [], glass = [], clear = [], lamp = [];
  body.push(slab(lower(open), W, 0.09));
  if (open) {
    for (const s of [-1, 1]) { const d = slab(poly([[-1.02, 0.4], [0.72, 0.4], [0.72, 0.93], [-1.02, 0.95]]), 0.055, 0.03); d.translate(s * (W - 0.055), 0, 0); body.push(d); }
    trim.push(tint(bx(-0.82, 0.82, 0.4, 0.46, -0.98, 0.65), 0x2a1712), tint(bx(-0.8, 0.8, 0.72, 0.9, 0.5, 0.74), 0x1c1416), tint(bx(-0.85, 0.85, 0.42, 0.9, -1.0, -0.94), 0x2a1712));
    for (const x of [-0.42, 0.42]) { trim.push(tint(bx(x - 0.3, x + 0.3, 0.44, 0.6, -0.72, -0.05), 0xd9c4a4)); trim.push(tint(bx(x - 0.3, x + 0.3, 0.55, 1.08, -0.88, -0.72).rotateX(-0.04), 0xd9c4a4)); }
    trim.push(tint(new THREE.TorusGeometry(0.17, 0.02, 8, 20).rotateX(-0.45).translate(0.42, 0.93, 0.42), 0x111111), tint(bx(-0.72, 0.72, 0.93, 1.03, -1.4, -1.05), 0x1d1a1f));
    clear.push(new THREE.PlaneGeometry(1.5, 0.5).rotateX(-0.72).translate(0, 1.12, 0.62));
    chrome.push(bx(-0.78, 0.78, 1.285, 1.32, 0.42, 0.46)); for (const s of [-1, 1]) chrome.push(new THREE.CylinderGeometry(0.02, 0.02, 0.54, 6).rotateX(-0.72).translate(s * 0.77, 1.12, 0.62));
  } else {
    const suv = kind === 'suv', back = suv ? [[-2.0, 0.92], [-1.85, 1.62], [0.0, 1.66], [0.85, 0.92]] : [[-1.55, 0.92], [-0.85, 1.36], [-0.1, 1.4], [0.85, 0.91]];
    const gl = slab(poly(back), 0.77, 0.06); { const p = gl.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - 0.2 * Math.max(0, p.getY(i) - 0.92))); gl.computeVertexNormals(); } glass.push(gl);
    const [, b, t] = back; body.push(slab(poly([[b[0] + 0.08, b[1] + 0.02], [b[0] + 0.12, b[1] + 0.09], [t[0], t[1] + 0.08], [t[0] + 0.1, t[1] + 0.01]]), 0.68, 0.03));
    for (const s of [-1, 1]) body.push(bx(s * 0.74 - 0.03, s * 0.74 + 0.03, 0.9, b[1] + 0.03, -0.62, -0.5));
  }
  trim.push(tint(bx(-0.7, 0.7, 0.36, 0.56, 2.22, 2.275), 0x0b0b0e), tint(bx(-W - 0.01, W + 0.01, 0.2, 0.28, -0.92, 0.92), 0x141418), tint(bx(-0.6, 0.6, 0.3, 0.44, -2.33, -2.26), 0x141418), tint(bx(-0.72, 0.72, 0.18, 0.36, -2, 2), 0x0a0a0c), tint(bx(-0.26, 0.26, 0.5, 0.62, -2.35, -2.32), 0xe8e2d2));
  for (const s of [-1, 1]) {
    chrome.push(bx(s * (W + 0.02) - 0.012, s * (W + 0.02) + 0.012, 0.7, 0.725, -0.3, -0.12), bx(s * 0.55 - 0.06, s * 0.55 + 0.06, 0.26, 0.33, -2.36, -2.25));
    body.push(bx(s * 1.02 - 0.09, s * 1.02 + 0.09, 0.95, 1.08, 0.56, 0.68));
    lamp.push(tint(bx(s * 0.66 - 0.17, s * 0.66 + 0.17, 0.58, 0.68, 2.16, 2.25), 0xfff0d2, 2.6), tint(bx(s * 0.62 - 0.24, s * 0.62 + 0.24, 0.68, 0.76, -2.32, -2.26), 0xff1408, 1.9));
  }
  chrome.push(bx(-0.68, 0.68, 0.55, 0.57, 2.24, 2.285));
  const strip = (a) => a.map((g) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; });
  const k = { body: mergeGeometries(strip(body)), trim: mergeGeometries(trim), chrome: mergeGeometries(strip(chrome)), glass: glass.length && mergeGeometries(strip(glass)), clear: clear.length && mergeGeometries(strip(clear)), lamp: mergeGeometries(lamp) };
  if (kind === 'police') {
    k.door = mergeGeometries([bx(-W - 0.012, W + 0.012, 0.3, 0.86, -0.85, 0.75)]);
    k.bar = tint(bx(-0.55, 0.55, 1.46, 1.5, -0.55, -0.3), 0x111111);
  }
  return (cache[kind] = k);
}
let wheelG;
function wheelGeo() {
  if (wheelG) return wheelG; const r = (g) => g.rotateZ(Math.PI / 2);
  const ps = [tint(r(new THREE.CylinderGeometry(WR, WR, 0.25, 26)), 0x0d0d0f), tint(r(new THREE.CylinderGeometry(0.235, 0.235, 0.262, 22)), 0x2a2b30)];
  for (let i = 0; i < 5; i++) ps.push(tint(bx(-0.137, 0.137, 0.02, 0.23, -0.035, 0.035).rotateX(i * Math.PI * 0.4), 0xc9ccd4)); ps.push(tint(r(new THREE.CylinderGeometry(0.05, 0.05, 0.285, 10)), 0xd9dce4));
  return (wheelG = mergeGeometries(ps));
}
export const CAR_COLORS = [0x0f6f7c, 0xf0ede6, 0x16161c, 0xe8a21d, 0x7a1f8c, 0x2b5fb8, 0xd86a8f, 0x7e8792, 0x2f7d4f];
let uid = 0;
export function makeCar(kind, color) {
  const k = kit(kind), g = new THREE.Group(), tilt = new THREE.Group(); g.add(tilt);
  const m = (geo, mat, sh = true) => { if (!geo) return; const o = new THREE.Mesh(geo, mat); o.castShadow = sh; o.receiveShadow = sh; tilt.add(o); return o; };
  m(k.body, paint(color)); m(k.trim, trimMat); m(k.chrome, chromeMat); m(k.glass, glassMat); m(k.clear, clearMat, false); m(k.lamp, lampMat, false);
  let bars = null;
  if (kind === 'police') { m(k.door, paint(0xf3f3f0)); m(k.bar, trimMat); bars = [-1, 1].map((s) => { const b = m(new THREE.BoxGeometry(0.5, 0.12, 0.2), new THREE.MeshBasicMaterial({ color: s < 0 ? 0x2050ff : 0xff1010 }), false); b.position.set(s * 0.28, 1.56, -0.42); return b; }); }
  const wheels = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([s, f]) => { const piv = new THREE.Group(), w = new THREE.Mesh(wheelGeo(), trimMat); piv.position.set(s * 0.82, WR, f * AX); w.castShadow = true; piv.add(w); g.add(piv); return { piv, w, front: f > 0 }; });
  return { id: uid++, kind, g, tilt, wheels, bars, x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, steer: 0, spin: 0, roll: 0, pitch: 0, slip: 0, speed: 0, crash: 0, mode: 'parked', driver: null, path: null };
}
// Arcade handling: grip bleeds off sideways speed, the handbrake lets it go.
export function driveCar(c, dt, { gas = 0, steer = 0, hand = false, top = 34, power = 13 }) {
  const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -fz, rz = fx; // r: right-hand side
  let f = c.vx * fx + c.vz * fz, s = c.vx * rx + c.vz * rz;
  if (gas > 0) f += (f < 0 ? 26 : power * Math.max(0, 1 - f / top)) * gas * dt; else if (gas < 0) f += (f > 0.5 ? -25 : -8 * Math.max(0, 1 + f / 11)) * -gas * dt;
  f -= f * (hand ? 0.9 : 0.12 + (gas ? 0 : 0.35)) * dt;
  c.steer += (steer - c.steer) * Math.min(1, dt * 9);
  const lock = 0.62 / (1 + Math.abs(f) * 0.055), turn = (f / 2.72) * Math.tan(lock) * c.steer * (hand ? 1.45 : 1);
  c.h += turn * dt; s -= 0; // the body turns; velocity catches up through grip
  const grip = hand ? 1.5 : 7.5; s *= Math.exp(-grip * dt);
  const f2x = Math.sin(c.h), f2z = Math.cos(c.h);
  const keep = c.vx * 0 + f; c.vx = f2x * keep + (-f2z) * (s - turn * f * dt * (hand ? 0.9 : 0.35)); c.vz = f2z * keep + f2x * (s - turn * f * dt * (hand ? 0.9 : 0.35));
  c.slip = Math.abs(s) + (hand && Math.abs(f) > 5 ? 3 : 0); c.speed = f; c.turn = turn;
  c.x += c.vx * dt; c.z += c.vz * dt;
  c.pitch += (-gas * 0.022 * Math.min(1, Math.abs(f) / 4 + 0.4) - c.pitch) * dt * 5; c.roll += (turn * f * 0.0042 - c.roll) * dt * 6;
}
export function poseCar(c, dt, gy, t) {
  c.y += (gy - c.y) * Math.min(1, dt * 14); c.g.position.set(c.x, c.y, c.z); c.g.rotation.y = c.h; c.tilt.rotation.set(c.pitch, 0, c.roll);
  c.spin += c.speed * dt / WR; for (const w of c.wheels) { w.w.rotation.x = c.spin; if (w.front) w.piv.rotation.y = c.steer * 0.45; }
  if (c.bars) { const on = c.mode === 'police', k = Math.sin(t * 16) > 0; c.bars[0].material.color.setRGB(0.1, 0.25, 1).multiplyScalar(on && k ? 9 : 0.4); c.bars[1].material.color.setRGB(1, 0.05, 0.05).multiplyScalar(on && !k ? 9 : 0.4); }
}
