import { L } from './layout.js';
// Lanes are closed loops driven on the right, with rounded corners, stored as evenly spaced points.
function loop(pts, r = 6.5) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = (q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) / d * r, p[1] + (q[1] - p[1]) / d * r]; }, s = u(a), e = u(b);
    for (let t = 0; t <= 1.001; t += 0.125) out.push([(1 - t) ** 2 * s[0] + 2 * t * (1 - t) * p[0] + t * t * e[0], (1 - t) ** 2 * s[1] + 2 * t * (1 - t) * p[1] + t * t * e[1]]);
  }
  const cum = [0]; for (let i = 0; i < out.length; i++) { const q = out[(i + 1) % out.length]; cum.push(cum[i] + Math.hypot(q[0] - out[i][0], q[1] - out[i][1])); }
  return { out, cum, len: cum[cum.length - 1] };
}
const Z = L.crossZ, a = L.lane, C = L.collarX;
const cw = (i, j) => loop([[a, Z[j] - a], [a, Z[i] + a], [C - a, Z[i] + a], [C - a, Z[j] - a]]), ccw = (i, j) => loop([[-a, Z[i] - a], [-a, Z[j] + a], [C + a, Z[j] + a], [C + a, Z[i] - a]]);
export const LOOPS = [cw(0, 1), cw(1, 2), cw(2, 3), cw(3, 4), ccw(0, 4), ccw(1, 3), ccw(0, 2), ccw(2, 4), cw(0, 4)];
export function sample(P, s) { s = ((s % P.len) + P.len) % P.len; let lo = 0, hi = P.out.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.cum[m] <= s) lo = m; else hi = m; } const p = P.out[lo], q = P.out[(lo + 1) % P.out.length], d = P.cum[lo + 1] - P.cum[lo] || 1, t = (s - P.cum[lo]) / d; return { x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, h: Math.atan2(q[0] - p[0], q[1] - p[1]) }; }
// police route: straight at you on the same street, otherwise via the best junction
const nodes = [0, C].flatMap((x) => Z.map((z) => [x, z]));
export function route(c, p) {
  const street = (q) => [Math.abs(q.x) < 11 && 'o', Math.abs(q.x - C) < 11 && 'c', ...Z.map((z, i) => Math.abs(q.z - z) < 10 && q.x > -11 && q.x < C + 11 && 'x' + i)].filter(Boolean);
  const A = street(c), B = street(p); if (Math.hypot(c.x - p.x, c.z - p.z) < 16 || A.some((s) => B.includes(s)) || !A.length) return p;
  let best = p, bd = 1e9; for (const [x, z] of nodes) { const d1 = Math.hypot(c.x - x, c.z - z); if (d1 < 7 || !A.some((s) => street({ x, z }).includes(s))) continue; const d = d1 + Math.abs(p.x - x) + Math.abs(p.z - z); if (d < bd) { bd = d; best = { x, z }; } } return best;
}
