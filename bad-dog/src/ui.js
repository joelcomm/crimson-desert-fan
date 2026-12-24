import { L } from './layout.js';
const $ = (i) => document.getElementById(i), PAW = '<svg viewBox="0 0 24 24"><path d="M12 11c3 0 6 3.4 6 6.4 0 2-1.5 3-3.2 3-1.200 0-1.800-.5-2.800-.5s-1.600.5-2.800.5C7.500 20.400 6 19.400 6 17.400 6 14.400 9 11 12 11z"/><ellipse cx="4.600" cy="11.500" rx="2" ry="2.700"/><ellipse cx="9" cy="6.500" rx="2.100" ry="3"/><ellipse cx="15" cy="6.500" rx="2.100" ry="3"/><ellipse cx="19.400" cy="11.500" rx="2" ry="2.700"/></svg>';
$('paws').innerHTML = PAW.repeat(5); const paws = [...$('paws').children], ctx = $('map').getContext('2d'); let cash = 0, shown = 0, T = {};
const timed = (k, on, off, ms) => { clearTimeout(T[k]); on(); T[k] = setTimeout(off, ms); };
export const ui = {
  start() { $('title').style.display = 'none'; $('hud').classList.add('on'); $('touch').classList.add('on'); },
  wanted(n, losing) { paws.forEach((p, i) => p.classList.toggle('on', i < n)); $('paws').classList.toggle('lose', losing); },
  addCash(n) { cash = Math.max(0, cash + n); }, get cash() { return cash; },
  objective(h) { $('obj').innerHTML = h; }, // only ever called with fixed text from game.js
  say(t, ms = 4200) { timed('say', () => { $('say').textContent = t; $('say').style.display = 'block'; }, () => ($('say').style.display = 'none'), ms); },
  tip(t) { const e = $('tip'); if (t) { if (e.textContent !== t) e.textContent = t; e.style.display = 'block'; } else e.style.display = 'none'; },
  big(t, s = '', ms = 3200) { timed('big', () => { const e = $('big'); e.textContent = t; const q = document.createElement('small'); q.textContent = s; e.append(q); e.style.opacity = 1; }, () => ($('big').style.opacity = 0), ms); },
  radio(t) { timed('radio', () => { $('radio').textContent = t; $('radio').style.opacity = 1; }, () => ($('radio').style.opacity = 0), 2500); },
  feed(who, t) { timed('feed', () => { const [b, s] = $('feed').children; b.textContent = who + ' on BarkTok'; s.textContent = t; $('feed').classList.add('on'); }, () => $('feed').classList.remove('on'), 4600); },
  fade(on) { $('fade').style.opacity = on ? 1 : 0; },
  frame(speed, inCar) { if (shown !== cash) { shown += Math.sign(cash - shown) * Math.min(Math.abs(cash - shown), 45); $('cash').textContent = '$' + shown.toLocaleString('en-US'); } const s = inCar ? String(Math.round(Math.abs(speed) * 2.8)) : ''; if (this._s !== s) { this._s = s; $('sp').textContent = s; if (s) { const m = document.createElement('small'); m.textContent = 'mph'; $('sp').append(m); } } },
  map(P, h, cars, goal) {
    const W = 400, H = 280, k = 1.9; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#8f7f78'; ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H * 0.6); ctx.rotate(h + Math.PI); ctx.scale(k, k); ctx.translate(-P.x, -P.z);
    const r = (c, x0, x1, z0, z1) => { ctx.fillStyle = c; ctx.fillRect(x0, z0, x1 - x0, z1 - z0); };
    r('#2f7f93', -400, -64, -500, 500); r('#e5cba0', -64, -22, -500, 500); r('#3a3340', -8, 8, -213, 213); r('#3a3340', 58, 74, -213, 213); for (const c of L.crossZ) r('#3a3340', 0, 66, c - 7, c + 7);
    const dot = (x, z, c, s) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, z, s, 0, 7); ctx.fill(); };
    for (const c of cars) if (c.mode === 'police') dot(c.x, c.z, Math.sin(performance.now() / 90) > 0 ? '#ff3030' : '#4070ff', 4);
    if (goal) { let gx = goal.x - P.x, gz = goal.z - P.z; const d = Math.hypot(gx, gz), m = 62; if (d > m) { gx *= m / d; gz *= m / d; } dot(P.x + gx, P.z + gz, '#1b1022', 6); dot(P.x + gx, P.z + gz, '#ffc247', 4.6); }
    ctx.setTransform(1, 0, 0, 1, W / 2, H * 0.6); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1b1022'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(10, 11); ctx.lineTo(0, 5); ctx.lineTo(-10, 11); ctx.closePath(); ctx.stroke(); ctx.fill();
  },
};
