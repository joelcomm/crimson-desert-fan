// Keyboard, mouse and touch all end up in one small state object.
export const input = { x: 0, y: 0, run: false, hand: false, dx: 0, dy: 0, pressed: new Set(), touch: matchMedia('(pointer:coarse)').matches, lookT: -9 };
const keys = new Set(), HIT = { KeyE: 'use', KeyF: 'bark', Space: 'jump', KeyR: 'radio', KeyM: 'mute' };
if (input.touch) document.body.classList.add('touch');
addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey) return; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (!e.repeat && HIT[e.code]) input.pressed.add(HIT[e.code]); keys.add(e.code); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); tk.clear(); stick = null; sx = sy = 0; });
const cv = document.getElementById('c'); let drag = null, stick = null, sx = 0, sy = 0; const tk = new Set();
const look = (x, y) => { input.dx += x; input.dy += y; input.lookT = performance.now(); };
cv.addEventListener('click', () => { if (!input.touch) try { cv.requestPointerLock()?.catch?.(() => {}); } catch { /* dragging still works */ } });
addEventListener('mousemove', (e) => { if (!input.touch && (document.pointerLockElement || e.buttons)) look(e.movementX, e.movementY); });
const nub = document.getElementById('nub'), base = document.getElementById('stick');
cv.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) { if (t.clientX < innerWidth * 0.45 && t.clientY > innerHeight * 0.35 && !stick) { stick = { id: t.identifier, x: t.clientX, y: t.clientY }; base.style.left = t.clientX - 58 + 'px'; base.style.bottom = innerHeight - t.clientY - 58 + 'px'; } else drag = { id: t.identifier, x: t.clientX, y: t.clientY }; } e.preventDefault(); }, { passive: false });
addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { if (stick?.id === t.identifier) { let x = t.clientX - stick.x, y = t.clientY - stick.y; const d = Math.hypot(x, y), k = d > 48 ? 48 / d : 1; x *= k; y *= k; sx = x / 48; sy = -y / 48; nub.style.transform = `translate(${x}px,${y}px)`; } else if (drag?.id === t.identifier) { look((t.clientX - drag.x) * 2.2, (t.clientY - drag.y) * 2.2); drag.x = t.clientX; drag.y = t.clientY; } } }, { passive: true });
const end = (e) => { for (const t of e.changedTouches) { if (stick?.id === t.identifier) { stick = null; sx = sy = 0; nub.style.transform = ''; } if (drag?.id === t.identifier) drag = null; } };
addEventListener('touchend', end); addEventListener('touchcancel', end);
document.querySelectorAll('#touch button').forEach((b) => { const k = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); tk.add(k); input.pressed.add(k === 'hand' ? 'jump' : k); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => tk.delete(k)); });
const k = (...c) => (c.some((q) => keys.has(q)) ? 1 : 0), dead = (v) => (Math.abs(v) < 0.14 ? 0 : v);
export function poll() { input.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') || dead(sx); input.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') || dead(sy); input.run = !!k('ShiftLeft', 'ShiftRight') || tk.has('run'); input.hand = !!k('Space') || tk.has('hand'); }
export const take = (n) => input.pressed.delete(n);
