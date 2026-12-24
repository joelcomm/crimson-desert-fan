import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { input, poll, take } from './input.js';
import { ui } from './ui.js';
import { buildSky, SUN } from './sky.js';
import { buildWorld, collide, groundY } from './world.js';
import { makeCar, driveCar, poseCar, CAR_COLORS } from './cars.js';
import { loadAnimals, prepSpecies, makeAnimal, animator, fit } from './animals.js';
import { buildRufus, furUniforms } from './rufus.js';
import { LOOPS, sample, route } from './traffic.js';
import { L, SPOTS } from './layout.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as A from './audio.js';

const low = new URLSearchParams(location.search).get('q') ? new URLSearchParams(location.search).get('q') === 'low' : input.touch;
const Q = low ? { dpr: 1.4, reflect: 0, lights: 2, cell: 0.034, shells: 3, hairs: 17000, dense: 1.7, pedShells: 3, peds: 12, traffic: 8, parked: 12, shadow: 1024, post: false }
  : { dpr: 1.75, reflect: 0.5, lights: 6, cell: 0.026, shells: 5, hairs: 62000, dense: 1, pedShells: 7, peds: 26, traffic: 15, parked: 24, shadow: 2048, post: true };
const canvas = document.getElementById('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: !Q.post, powerPreference: 'high-performance' });
let dpr = Math.min(devicePixelRatio, Q.dpr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.15, 1500), sky = buildSky(scene, renderer);
{ const s = sky.sun; s.castShadow = true; s.shadow.mapSize.setScalar(Q.shadow); const c = s.shadow.camera; c.left = c.bottom = -42; c.right = c.top = 42; c.near = 1; c.far = 260; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.05; }
let composer = null;
if (Q.post) {
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.5, 1.15)); composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 v; void main(){ vec3 c=texture2D(tDiffuse,v).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(c,c*vec3(.94,.97,1.12),(1.-l)*.5); c=mix(vec3(l),c,1.1); vec2 d=v-.5; c*=1.-dot(d,d)*.55; gl_FragColor=vec4(c,1.); }' }));
}
function resize() { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); composer?.setPixelRatio(dpr); composer?.setSize(innerWidth, innerHeight); furUniforms.uViewH.value = innerHeight * dpr; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

const go = document.getElementById('go'), rand = (a, b) => a + Math.random() * (b - a), choose = (a) => a[(Math.random() * a.length) | 0], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hit = {};
const world = buildWorld(scene, Q), cars = [], peds = [];
let lib, rufus, rAnim, playing = false, t = 0;
const P = { x: SPOTS.motel.x, z: SPOTS.motel.z, y: 0.15, vy: 0, h: -Math.PI / 2, sp: 0, turn: 0, air: false, car: null, lock: 0, g: null };
const cam = { yaw: -Math.PI / 2, pitch: 0.16, dist: 4, x: 0, y: 2, z: 0, shake: 0 };
const G = { wanted: 0, heat: 0, evade: 0, bust: 0, mission: 0, hold: 0, goal: null, squirrel: 0, pull: 0, spawnT: 0, bumpT: 0, witness: 0 };

// ---------- spawning
function addCar(kind, color, x, z, h, mode) { const c = makeCar(kind, color); Object.assign(c, { x, z, h, mode, y: groundY(x, z) }); scene.add(c.g); cars.push(c); return c; }
function removeCar(c) { scene.remove(c.g); cars.splice(cars.indexOf(c), 1); if (c.driver) c.driver.g.removeFromParent(); }
const SEAT = { convertible: [0.42, 0.6, -0.4], coupe: [0.3, 0.74, -0.5], suv: [0.3, 1.0, -0.6], police: [0.3, 0.74, -0.5] };
function seatDriver(c) { if (c.kind !== 'convertible') return; const a = makeAnimal(lib, choose(['husky', 'pug', 'cat', 'fox', 'shiba']), 0.95); a.g.position.set(...SEAT.convertible); c.tilt.add(a.g); c.driver = a; }
function populate() {
  const red = addCar('convertible', 0xc3122f, SPOTS.redCar.x, SPOTS.redCar.z, Math.PI, 'parked'); red.star = true;
  let n = 0; for (let k = 0; k < 400 && n < Q.parked; k++) { const side = choose([[L.parkX, Math.PI], [-L.parkX, 0], [L.collarX - L.parkX, 0], [L.collarX + L.parkX, Math.PI]]), z = rand(-190, 190); if (L.crossZ.some((c) => Math.abs(z - c) < 15) || cars.some((c) => Math.hypot(c.x - side[0], c.z - z) < 7.5) || Math.hypot(side[0] - SPOTS.butcher.x, z - SPOTS.butcher.z) < 9 || Math.hypot(side[0] - SPOTS.hideout.x, z - SPOTS.hideout.z) < 9) continue; addCar(choose(['convertible', 'coupe', 'coupe', 'suv']), choose(CAR_COLORS), side[0], z, side[1], 'parked'); n++; }
  for (let i = 0; i < Q.traffic; i++) addTraffic(i);
  for (let i = 0; i < Q.peds; i++) { const a = makeAnimal(lib, choose(['husky', 'husky', 'pug', 'cat', 'cat', 'fox', 'fox', 'shiba', 'wolf'])); placePed(a); scene.add(a.g); peds.push(a); }
}
function addTraffic(i) { const path = LOOPS[i % LOOPS.length]; for (let k = 0; k < 30; k++) { const s = rand(0, path.len), p = sample(path, s); if (Math.hypot(p.x - P.x, p.z - P.z) < 45 || cars.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 11)) continue; const c = addCar(choose(['convertible', 'convertible', 'coupe', 'suv']), choose(CAR_COLORS), p.x, p.z, p.h, 'traffic'); Object.assign(c, { path, s, v: 8, cruise: rand(8.5, 12.5), wait: 0 }); seatDriver(c); return; } }
const WALKS = [[-14.5, 1], [-18.5, 1], [10.6, 1], [55.6, 1], [76.6, 1], [-36, 0]];
function placePed(a, near) { const [x, w] = choose(WALKS); a.lane = x; a.dir = choose([-1, 1]); a.x = x + rand(-1, 1); a.z = near === undefined ? rand(-200, 200) : near; a.state = a.kind === 'pug' ? 'sit' : Math.random() < 0.18 || !w ? 'sit' : 'walk'; a.h = a.state === 'sit' ? rand(-3, 3) : a.dir > 0 ? 0 : Math.PI; a.y = groundY(a.x, a.z); a.t = rand(2, 9); }

// ---------- crime and punishment
const POSTS = { steal: ['did that tiny dog just take my car??', 'he could not see over the wheel. he did not care.', 'why was he so polite about it'], hit: ['small dog. big car. ow.', 'ok that one was personal', 'i was WALKING here'], bark: ['who is yelling', 'he barked. i dropped my latte.'], rob: ["Baxter's just got cleaned out by a poodle mix", 'ALL the sausages. every link.'], cop: ['he rammed a cop?? free rufus', 'bad dog. BAD dog.'], squirrel: ['bro swerved for a squirrel mid-chase'] };
const post = (k) => { if (t - (post.t || -9) < 5) return; post.t = t; ui.feed(choose(['husky.actual', 'cat_named_gary', 'foxy.miami', 'pugsley99', 'mr.whiskerz']), choose(POSTS[k])); };
function crime(n, why) { G.evade = 0; const w = clamp(Math.max(G.wanted, Math.min(5, G.wanted + n)), 0, 5); if (w > G.wanted) { G.wanted = w; A.sfx.paw(); G.spawnT = Math.min(G.spawnT, 1.2); } if (why) post(why); }
function spawnCop() { const c = [0, L.collarX].flatMap((x) => L.crossZ.map((z) => [x, z])).filter(([x, z]) => { const d = Math.hypot(x - P.x, z - P.z); return d > 48 && d < 130 && !cars.some((c) => Math.hypot(c.x - x, c.z - z) < 8); }); if (!c.length) return; const [x, z] = choose(c), k = addCar('police', 0x15161c, x, z, Math.atan2(P.x - x, P.z - z), 'police'); k.stuck = 0; k.rev = 0; }
function endChase() { G.wanted = 0; G.seen = false; for (const c of cars) if (c.mode === 'police') c.mode = 'loose'; }
function knock(p, vx, vz, f) { p.state = 'down'; p.t = 3.6; p.vx = vx; p.vz = vz; p.vy = 2 + f * 0.22; p.an.play('Death', { once: true, speed: 1.6 }); A.sfx.yelp(); }

function enterCar(c) {
  const stolen = c.mode === 'traffic' || c.mode === 'police'; if (c.driver) { const d = c.driver; d.g.removeFromParent(); c.driver = null; placePed(d, c.z); d.x = c.x + Math.cos(c.h) * -2; d.z = c.z + Math.sin(c.h) * 2; d.state = 'flee'; d.t = 7; scene.add(d.g); peds.push(d); A.sfx.yelp(); }
  if (c.mode === 'traffic') addTraffic((Math.random() * 9) | 0); c.mode = 'player'; P.car = c; P.sp = 0; c.tilt.add(P.g); P.g.position.set(...SEAT[c.kind]); P.g.rotation.set(0, 0, 0); A.sfx.door(); rAnim.play('Idle'); head.visible = true; ui.radio(A.stationName());
  if (stolen) { crime(1, 'steal'); } else post('steal'); G.squirrel = rand(14, 26);
}
function leaveCar() { const c = P.car, o = -1.75; scene.add(P.g); P.car = null; c.mode = 'loose'; collide(world, c.x - Math.cos(c.h) * o, c.z + Math.sin(c.h) * o, 0.4, hit); P.x = hit.x; P.z = hit.z; P.y = groundY(P.x, P.z); P.h = c.h; P.vy = 0; P.lock = 0.2; A.sfx.door(); head.visible = false; }
function busted() {
  P.lock = 3.4; G.bust = 0; ui.big('Bad dog', 'Busted. Straight to the vet.'); A.sfx.bust(); setTimeout(() => ui.fade(true), 1900);
  setTimeout(() => { if (P.car) leaveCar(); endChase(); for (const c of [...cars]) if (c.kind === 'police') removeCar(c); Object.assign(P, { x: SPOTS.vet.x, z: SPOTS.vet.z, y: 0.15, h: Math.PI / 2, vy: 0 }); cam.yaw = Math.PI / 2 + 2.6; rufus.cone.visible = true; G.coneT = 40; ui.addCash(-150); if (G.mission > 1 && G.mission < 5) setMission(1); ui.say('Vet: "The cone stays on until you stop stealing cars." (−$150)', 6000); ui.fade(false); }, 2700);
}

// ---------- the Sausage Job
const marker = new THREE.Group(); { const m = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 2.2, 40, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, vertexShader: 'varying float y; void main(){ y=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor=vec4(vec3(.75,.42,.08)*pow(1.-y,2.5),1.); }' })); m.position.y = 1.1; marker.add(m); } marker.visible = false; scene.add(marker);
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.7, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.2) })); arrow.visible = false; scene.add(arrow);
const key = new THREE.PointLight(0xffe2c8, 5, 7, 1.5); scene.add(key); camera.layers.enable(1); // soft key light so a black dog reads at dusk
const STEPS = [
  { text: 'Steal the <b>red convertible</b> outside the motel', goal: () => cars.find((c) => c.star), say: 'Beans: "Red convertible, right out front. Keys are in it. Humans never lock anything."' },
  { text: 'Drive to <b>Baxter’s Butchers</b> on Collar Avenue', goal: () => SPOTS.butcher, say: 'Beans: "Baxter\'s got forty pounds of sausage and one very sleepy guard cat."' },
  { text: 'Hold still in the marker and <b>grab the sausages</b>', goal: () => SPOTS.butcher },
  { text: '<b>Lose the cops</b>', goal: () => null, say: 'Beans: "Silent alarm! Go go go go go!"' },
  { text: 'Take the sausages back to the <b>Cat Nap Motel</b>', goal: () => SPOTS.hideout, say: 'Beans: "You lost them. I can smell you from here. Bring it home."' },
  { text: '', goal: () => null },
];
function setMission(i) { G.mission = i; ui.objective(STEPS[i].text); G.goal = STEPS[i].goal(); if (STEPS[i].say) ui.say(STEPS[i].say, 5200); G.hold = 0; }
function mission(dt) {
  if (P.lock > 0.5) return; const at = (s, r) => Math.hypot(P.x - s.x, P.z - s.z) < r;
  if (G.mission === 0 && P.car) setMission(1);
  else if (G.mission === 1 && at(SPOTS.butcher, 5)) setMission(2);
  else if (G.mission === 2) { if (at(SPOTS.butcher, 5)) { if (Math.abs(P.car ? P.car.speed : P.sp) < 2.5) G.hold += dt; ui.tip('Loading sausages ' + Math.round(clamp(G.hold / 2.6, 0, 1) * 100) + '%'); if (G.hold > 2.6) { ui.tip(''); A.sfx.coin(); post('rob'); G.wanted = Math.max(G.wanted, 2); crime(1); setMission(3); } } else { ui.tip(''); setMission(1); } }
  else if (G.mission === 3 && !G.wanted) setMission(4);
  else if (G.mission === 4) { if (G.wanted) { if (G.goal) { G.goal = null; ui.objective(STEPS[3].text); } } else { if (!G.goal) { G.goal = SPOTS.hideout; ui.objective(STEPS[4].text); } if (at(SPOTS.hideout, 5)) { ui.addCash(2500); A.sfx.pass(); ui.big('Good boy', 'The Sausage Job complete. $2,500'); setMission(5); ui.objective('Free roam. Be a <b>bad dog</b>.'); G.again = 45; } } }
  else if (G.mission === 5 && (G.again -= dt) < 0) setMission(1);
}

// ---------- physics between cars
function bump(a, b) {
  for (const i of [1.3, -1.3]) for (const j of [1.3, -1.3]) {
    const ax = a.x + Math.sin(a.h) * i, az = a.z + Math.cos(a.h) * i, bX = b.x + Math.sin(b.h) * j, bz = b.z + Math.cos(b.h) * j; let nx = ax - bX, nz = az - bz; const d = Math.hypot(nx, nz); if (d > 1.96 || d < 1e-4) continue; nx /= d; nz /= d; const pen = 1.96 - d;
    const vb = b.mode === 'traffic' ? [Math.sin(b.h) * b.v, Math.cos(b.h) * b.v] : [b.vx, b.vz], rel = (a.vx - vb[0]) * nx + (a.vz - vb[1]) * nz;
    a.x += nx * pen * 0.5; a.z += nz * pen * 0.5; if (b.mode !== 'traffic') { b.x -= nx * pen * 0.5; b.z -= nz * pen * 0.5; } if (rel > 0) continue;
    if (b.mode === 'traffic' || b.mode === 'parked') { if (rel > -1.2) { a.vx -= rel * nx; a.vz -= rel * nz; continue; } b.vx = vb[0]; b.vz = vb[1]; b.mode = 'loose'; b.calm = 0; }
    const J = -rel * 0.66; a.vx += nx * J; a.vz += nz * J; b.vx -= nx * J; b.vz -= nz * J;
    const tw = (c, ox, oz, s) => { c.h += clamp((oz * nx - ox * nz) * J * 0.006 * s, -0.12, 0.12); }; tw(a, ax - a.x, az - a.z, 1); tw(b, bX - b.x, bz - b.z, -1);
    if (-rel > 3 && t - (a.crash || 0) > 0.25) { a.crash = t; const d2 = Math.hypot(a.x - P.x, a.z - P.z); if (d2 < 50) A.sfx.crash(clamp(-rel / 16, 0.15, 1) * (1 - d2 / 60)); if (a === P.car || b === P.car) { cam.shake = Math.min(0.5, -rel * 0.03); sparks((ax + bX) / 2, 0.6, (az + bz) / 2, -rel); if ((a.kind === 'police' || b.kind === 'police') && a === P.car && -rel > 6) crime(G.wanted < 3 ? 1 : 0, 'cop'); } }
  }
}
function wallHit(c) { for (const i of [1.35, -1.35]) { const ox = Math.sin(c.h) * i, oz = Math.cos(c.h) * i; collide(world, c.x + ox, c.z + oz, 0.95, hit); if (!hit.hit) continue; c.x = hit.x - ox; c.z = hit.z - oz; const vn = c.vx * hit.nx + c.vz * hit.nz; if (vn < 0) { c.vx -= vn * 1.35 * hit.nx; c.vz -= vn * 1.35 * hit.nz; c.h += clamp((oz * hit.nx - ox * hit.nz) * -vn * 0.012, -0.09, 0.09); if (vn < -3 && t - c.crash > 0.25) { c.crash = t; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < 40) A.sfx.crash(clamp(-vn / 16, 0.15, 1) * (1 - d / 50)); if (c === P.car) { cam.shake = Math.min(0.5, -vn * 0.03); sparks(c.x + ox, 0.6, c.z + oz, -vn); } } } } }

// ---------- sparks and tyre smoke, one pooled point cloud
const NP = 220, fx = { i: 0, p: new Float32Array(NP * 3), c: new Float32Array(NP * 4), v: new Float32Array(NP * 3), l: new Float32Array(NP), m: new Float32Array(NP), s: new Float32Array(NP) };
const fxG = new THREE.BufferGeometry(); fxG.setAttribute('position', new THREE.BufferAttribute(fx.p, 3)); fxG.setAttribute('col', new THREE.BufferAttribute(fx.c, 4)); fxG.setAttribute('size', new THREE.BufferAttribute(fx.s, 1));
const fxM = new THREE.Points(fxG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 col; attribute float size; varying vec4 c; void main(){ c=col; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=size*620./-m.z; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(c.rgb,c.a*smoothstep(1.,0.,d)); }' })); fxM.frustumCulled = false; scene.add(fxM);
function puff(kind, x, y, z, vx, vy, vz) { const i = fx.i++ % NP; fx.p.set([x, y, z], i * 3); fx.v.set([vx, vy, vz], i * 3); fx.m[i] = kind; fx.l[i] = 1; }
function sparks(x, y, z, f) { for (let k = 0; k < Math.min(26, f * 2); k++) puff(1, x, y, z, rand(-5, 5), rand(1, 6), rand(-5, 5)); }
function stepFx(dt) { for (let i = 0; i < NP; i++) { if (fx.l[i] <= 0) { fx.s[i] = 0; continue; } const s = fx.m[i]; fx.l[i] -= dt * (s ? 1.9 : 1.1); if (s) fx.v[i * 3 + 1] -= 14 * dt; for (let k = 0; k < 3; k++) fx.p[i * 3 + k] += fx.v[i * 3 + k] * dt; if (s && fx.p[i * 3 + 1] < 0.03) { fx.p[i * 3 + 1] = 0.03; fx.v[i * 3 + 1] *= -0.4; } const l = Math.max(0, fx.l[i]); fx.s[i] = s ? 0.06 : 0.5 + (1 - l) * 1.6; fx.c.set(s ? [7, 3.6, 1, l] : [0.62, 0.5, 0.52, l * 0.22], i * 4); } for (const k in fxG.attributes) fxG.attributes[k].needsUpdate = true; }

const head = new THREE.SpotLight(0xffe6bf, 150, 46, 0.52, 0.65, 1.5); head.visible = false; scene.add(head, head.target);

// ---------- simulation, fixed 120 Hz
let squir = null;
function step(dt) {
  t += dt; P.lock = Math.max(0, P.lock - dt); const free = P.lock <= 0;
  if (P.car) {
    const c = P.car; let st = free ? -input.x : 0; const gas = free ? input.y : 0;
    if (G.pull > 0) { G.pull -= dt; st = clamp(st + G.side * 0.85, -1, 1); if (G.pull <= 0) ui.tip(''); }
    driveCar(c, dt, { gas, steer: st, hand: !free || input.hand, top: c.kind === 'police' ? 37 : c.kind === 'suv' ? 31 : 35, power: c.kind === 'suv' ? 11 : 14 }); wallHit(c);
    if (c.x < -60) { c.vx *= 1 - 2 * dt; c.vz *= 1 - 2 * dt; }
    P.x = c.x; P.z = c.z; P.h = c.h; P.turn = c.turn; if (c.slip > 2.4 && Math.random() < dt * 45) for (const s of [-0.8, 0.8]) puff(0, c.x - Math.sin(c.h) * 1.4 + Math.cos(c.h) * s, 0.25, c.z - Math.cos(c.h) * 1.4 - Math.sin(c.h) * s, rand(-0.5, 0.5), rand(0.4, 1), rand(-0.5, 0.5));
    if (Math.abs(c.speed) > 12 && (G.squirrel -= dt) < 0) { G.squirrel = rand(22, 45); G.pull = 1.5; G.side = choose([-1, 1]); ui.tip(input.touch ? 'SQUIRREL! Steer!' : 'SQUIRREL! Fight the wheel!'); post('squirrel'); A.sfx.bark(); const f = [Math.sin(c.h), Math.cos(c.h)]; Object.assign(squir, { x: c.x + f[0] * 17, z: c.z + f[1] * 17, h: c.h + G.side * 1.57, t: 3.5 }); squir.g.visible = true; }
  } else {
    let mx = 0, mz = 0, m = 0; if (free) { m = Math.min(1, Math.hypot(input.x, input.y)); const s = Math.sin(cam.yaw), k = Math.cos(cam.yaw); mx = s * input.y - k * input.x; mz = k * input.y + s * input.x; }
    const sp = m > 0.1 ? (input.run ? 9.2 : m > 0.6 ? 4.6 : 2.2) : 0; P.sp += (sp - P.sp) * Math.min(1, dt * (sp > P.sp ? 6 : 10)); let dh = 0; if (m > 0.1) { dh = wrap(Math.atan2(mx, mz) - P.h); P.h += dh * Math.min(1, dt * 11); } P.turn = dh * 4;
    P.x += Math.sin(P.h) * P.sp * dt; P.z += Math.cos(P.h) * P.sp * dt; collide(world, P.x, P.z, 0.34, hit); P.x = hit.x; P.z = hit.z;
    for (const c of cars) { const dx = P.x - c.x, dz = P.z - c.z; if (dx * dx + dz * dz > 9 || P.y > 1.1) continue; const s = Math.sin(c.h), k = Math.cos(c.h), a = dx * s + dz * k, b = dx * k - dz * s; if (Math.abs(a) < 2.5 && Math.abs(b) < 1.2) { const e = 1.2 - Math.abs(b), f = 2.5 - Math.abs(a); if (e < f) { const q = Math.sign(b) * e; P.x += k * q; P.z -= s * q; } else { const q = Math.sign(a) * f; P.x += s * q; P.z += k * q; } } }
    const gy = groundY(P.x, P.z); if (P.air) { P.vy -= 19 * dt; P.y += P.vy * dt; if (P.y <= gy) { P.y = gy; P.air = false; P.vy = 0; A.sfx.step(); } } else P.y += (gy - P.y) * Math.min(1, dt * 18);
  }
  for (const c of [...cars]) {
    if (c === P.car || c.mode === 'parked') continue;
    if (c.mode === 'traffic') { traffic(c, dt); continue; }
    if (c.mode === 'police') { police(c, dt); wallHit(c); continue; }
    driveCar(c, dt, { hand: true }); wallHit(c); if (Math.abs(c.vx) + Math.abs(c.vz) < 0.15) { c.calm = (c.calm || 0) + dt; c.vx = c.vz = c.speed = c.slip = 0; if (c.driver && c.calm > 1) { const d = c.driver; c.driver = null; d.g.removeFromParent(); placePed(d, c.z); d.x = c.x - Math.cos(c.h) * 2; d.z = c.z + Math.sin(c.h) * 2; d.state = 'flee'; d.t = 5; scene.add(d.g); peds.push(d); } if (c.calm > 6 && !c.star && Math.hypot(c.x - P.x, c.z - P.z) > 95) { removeCar(c); if (cars.filter((k) => k.mode === 'traffic').length < Q.traffic) addTraffic((Math.random() * 9) | 0); } }
  }
  for (let i = 0; i < cars.length; i++) { const a = cars[i]; if (a.mode === 'parked' || a.mode === 'traffic') continue; for (let j = 0; j < cars.length; j++) { const b = cars[j]; if (i === j) continue; const dyn = b.mode !== 'parked' && b.mode !== 'traffic'; if (dyn && j < i) continue; const dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz < 23) bump(a, b); } }
  for (const p of [...peds]) ped(p, dt); chase(dt); if (playing) mission(dt);
  if (squir.t > 0) { squir.t -= dt; squir.x += Math.sin(squir.h) * 7 * dt; squir.z += Math.cos(squir.h) * 7 * dt; if (squir.t <= 0) squir.g.visible = false; }
}
function traffic(c, dt) {
  const s = Math.sin(c.h), k = Math.cos(c.h), look = 6.5 + c.v * 0.75; let block = null; const see = (x, z, w) => { const dx = x - c.x, dz = z - c.z, a = dx * s + dz * k; return a > 0.5 && a < look && Math.abs(dx * k - dz * s) < w; };
  for (const o of cars) if (o !== c && see(o.x, o.z, 1.7) && !(c.wait > 6 && o.mode === 'traffic')) { block = o; break; } if (!P.car && see(P.x, P.z, 1.6)) block = P; if (!block) for (const p of peds) if (p.state !== 'down' && see(p.x, p.z, 1.3)) { block = p; break; }
  c.v += ((block ? 0 : c.cruise) - c.v) * dt * (block ? 4.5 : 0.8); if (block) { c.wait += dt; if (block === P && c.wait > 1.2 && t - (c.honk || 0) > 2.5) { c.honk = t; A.sfx.horn(); } } else c.wait = Math.max(0, c.wait - dt * 2);
  c.s += c.v * dt; const p = sample(c.path, c.s), dh = wrap(p.h - c.h); c.x = p.x; c.z = p.z; c.h += dh * Math.min(1, dt * 9); c.speed = c.v; c.steer += (clamp(dh * 5, -1, 1) - c.steer) * dt * 6; c.vx = s * c.v; c.vz = k * c.v;
}
function police(c, dt) {
  const d = Math.hypot(P.x - c.x, P.z - c.z), g = route(c, P), dh = wrap(Math.atan2(g.x - c.x, g.z - c.z) - c.h); let gas = Math.abs(dh) > 1.1 ? 0.45 : 1, steer = clamp(dh * 2.2, -1, 1), hand = Math.abs(dh) > 1.3 && c.speed > 10;
  if (g !== P && Math.hypot(g.x - c.x, g.z - c.z) < 24 && c.speed > 13) gas = -0.7; const slow = P.car ? Math.abs(P.car.speed) < 3 : true; if (d < 9 && slow) gas = c.speed > 1.5 ? -1 : 0;
  if (gas > 0 && Math.abs(c.speed) < 1.2) c.stuck += dt; else c.stuck = Math.max(0, c.stuck - dt); if (c.stuck > 1.1) { c.rev = 1.2; c.stuck = 0; } if (c.rev > 0) { c.rev -= dt; gas = -1; steer = -steer; hand = false; }
  driveCar(c, dt, { gas, steer, hand, top: 24 + G.wanted * 1.3, power: 12.5 });
}
function chase(dt) {
  const cops = cars.filter((c) => c.mode === 'police'); if (!G.wanted) { ui.wanted(0); G.bust = 0; return; }
  if ((G.spawnT -= dt) < 0) { G.spawnT = 3.2; if (cops.length < G.wanted + 1 && !G.evade) spawnCop(); }
  let near = 1e9; for (const c of cops) { const d = Math.hypot(c.x - P.x, c.z - P.z); near = Math.min(near, d); if (d > 210) removeCar(c); }
  if (near < 38) G.seen = true; G.evade = near > 36 && G.seen ? G.evade + dt : 0; ui.wanted(G.wanted, G.evade > 0.4); if (G.evade > 7) { endChase(); ui.say('The cops lost your scent.', 2600); A.sfx.coin(); }
  const v = P.car ? Math.abs(P.car.speed) : P.sp; if (near < 6.5 && v < 2.2 && P.lock <= 0) { G.bust += dt; if (G.bust > 2.4) busted(); } else G.bust = Math.max(0, G.bust - dt * 1.5);
}
function ped(p, dt) {
  const d = Math.hypot(p.x - P.x, p.z - P.z); if (d > 105 && p.state !== 'sit') { if (peds.length > Q.peds) { p.g.removeFromParent(); peds.splice(peds.indexOf(p), 1); return; } }
  if (p.state !== 'down') for (const c of cars) { const v = Math.hypot(c.vx, c.vz); if (v < 3.5) continue; const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > 8 || p.y > 1.2) continue; const s = Math.sin(c.h), k = Math.cos(c.h); if (Math.abs(dx * s + dz * k) < 2.5 && Math.abs(dx * k - dz * s) < 1.2) { knock(p, c.vx * 0.75, c.vz * 0.75, v); if (c === P.car) { crime(G.wanted < 2 ? 1 : 0, 'hit'); ui.addCash(5); } break; } }
  if (p.state === 'down') { p.t -= dt; p.vy -= 16 * dt; p.y += p.vy * dt; const g = groundY(p.x, p.z); if (p.y < g) { p.y = g; p.vy *= -0.3; p.vx *= Math.exp(-6 * dt); p.vz *= Math.exp(-6 * dt); } p.x += p.vx * dt; p.z += p.vz * dt; collide(world, p.x, p.z, 0.4, hit); p.x = hit.x; p.z = hit.z; if (p.t < 0) { p.state = 'flee'; p.t = 5; } return; }
  if (p.state === 'walk' || p.state === 'sit') { const c = P.car; if (c && Math.abs(c.speed) > 9 && d < 8 && Math.abs(c.x - p.lane) < 4.5) { p.state = 'flee'; p.t = 3; } }
  let sp = 0; if (p.state === 'walk') { sp = p.sp; const want = p.dir > 0 ? 0 : Math.PI; let h = want; if (Math.abs(p.x - p.lane) > 1.2) h = Math.atan2(p.lane - p.x, p.dir * 2); p.h += wrap(h - p.h) * Math.min(1, dt * 4); if (Math.abs(p.z) > 203 && Math.sign(p.z) === p.dir) p.dir *= -1; }
  else if (p.state === 'flee') { sp = 6.2; p.t -= dt; const h = Math.atan2(p.x - P.x, p.z - P.z); p.h += wrap(h - p.h) * Math.min(1, dt * 7); if (p.t < 0) p.state = 'walk'; }
  if (sp) { p.x += Math.sin(p.h) * sp * dt; p.z += Math.cos(p.h) * sp * dt; collide(world, p.x, p.z, 0.4, hit); if (hit.hit && p.state === 'walk') p.h += dt * 2; p.x = hit.x; p.z = hit.z; } p.y += (groundY(p.x, p.z) - p.y) * Math.min(1, dt * 14); p.v = sp;
}

// ---------- per-frame: actions, animation, camera
function actions() {
  if (P.lock > 0) { input.pressed.clear(); return; }
  if (take('radio') && P.car) ui.radio(A.nextStation()); if (take('mute')) ui.radio(A.toggleMute() ? 'Muted' : 'Sound on');
  if (take('bark')) { if (P.car) A.sfx.horn(); else { A.sfx.bark(); rAnim.play('Attack', { once: true, speed: 1.7, fade: 0.06 }); P.act = 0.5; } let n = 0; for (const p of peds) if (Math.hypot(p.x - P.x, p.z - P.z) < 9 && p.state !== 'down') { p.state = 'flee'; p.t = 3; n++; } if (n > 1) post('bark'); }
  if (take('jump') && !P.car && !P.air) { P.air = true; P.vy = 7.2; A.sfx.jump(); rAnim.play('Gallop_Jump', { once: true, speed: 1.15, fade: 0.08 }); }
  if (take('use')) { if (P.car) { if (Math.abs(P.car.speed) < 7) leaveCar(); } else { const c = nearCar(); if (c) enterCar(c); } }
}
function nearCar() { let b = null, bd = 3.3; for (const c of cars) { if (Math.hypot(c.vx, c.vz) > 6 && c.mode !== 'traffic') continue; const s = Math.sin(c.h), k = Math.cos(c.h), dx = P.x - c.x, dz = P.z - c.z, a = dx * s + dz * k, q = dx * k - dz * s, d = Math.hypot(Math.max(0, Math.abs(a) - 2), Math.max(0, Math.abs(q) - 0.9)) + (c.star ? -0.5 : 0); if (d < Math.min(bd, 2)) { bd = d; b = c; } } return b; }
let stepT = 0, tipOn = false, goT = 0, lastSpeed = 0;
function present(dt) {
  for (const c of cars) { const d = Math.hypot(c.x - P.x, c.z - P.z); c.g.visible = d < 190; if (c.g.visible) poseCar(c, dt, groundY(c.x, c.z), t); }
  for (const p of peds) { const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z); p.g.visible = d < 95; if (!p.g.visible) continue; p.g.position.set(p.x, p.y, p.z); p.g.rotation.y = p.h; if (p.state === 'walk') p.an.play('Walk', { speed: p.sp * 0.95 }); else if (p.state === 'flee') p.an.play('Gallop', { speed: 1.1 }); else if (p.state === 'sit') p.an.play('Idle'); if (d < 55 || (p.f = !p.f)) p.an.mixer.update(d < 55 ? dt : dt * 2); }
  for (const c of cars) if (c.driver && c.g.visible && Math.hypot(c.x - P.x, c.z - P.z) < 35) c.driver.an.mixer.update(dt);
  if (squir.g.visible) { squir.g.position.set(squir.x, groundY(squir.x, squir.z), squir.z); squir.g.rotation.y = squir.h; squir.an.mixer.update(dt * 1.4); }
  const v = P.car ? P.car.speed : P.sp;
  if (!P.car) { P.g.position.set(P.x, P.y, P.z); P.g.rotation.set(0, P.h, 0); P.act = Math.max(0, (P.act || 0) - dt); if (!P.air && !P.act) { if (P.sp > 5.4) rAnim.play('Gallop', { speed: P.sp / 7.5 }); else if (P.sp > 0.4) rAnim.play('Walk', { speed: P.sp * 0.72 }); else rAnim.play('Idle'); } if (!P.air && P.sp > 1 && (stepT -= dt * P.sp) < 0) { stepT = 1; A.sfx.step(); } }
  else { P.g.rotation.z = clamp(-P.car.roll * 1.6, -0.2, 0.2); const f = [Math.sin(P.h), Math.cos(P.h)]; head.position.set(P.x + f[0] * 2.5, 0.7, P.z + f[1] * 2.5); head.target.position.set(P.x + f[0] * 14, 0.1, P.z + f[1] * 14); }
  rAnim.mixer.update(dt); const wind = clamp(Math.abs(v) / 24, 0, 1); rufus.update(Math.min(dt, 0.033), { t, turn: P.car ? (P.turn || 0) * 3 : P.turn, wind: P.car ? wind : wind * 0.5, bob: P.air ? P.vy : !P.car && P.sp > 1 ? Math.sin(t * 22) * 4 : 0 }); furUniforms.uTime.value = t; furUniforms.uWind.value.set(0, wind * (P.car ? 1.1 : 0.5), 0);
  if (G.coneT > 0 && (G.coneT -= dt) <= 0) rufus.cone.visible = false;
  if (playing) { const c = !P.car && P.lock <= 0 && nearCar(); if (G.mission !== 2 && G.pull <= 0) { if (c) { ui.tip((input.touch ? 'Car: ' : 'E: ') + (c.mode === 'traffic' || c.kind === 'police' ? 'steal this car' : 'get in')); tipOn = true; } else if (tipOn) { ui.tip(''); tipOn = false; } } }
  const far = G.goal && Math.hypot(G.goal.x - P.x, G.goal.z - P.z) > 4.5; marker.visible = playing && far && G.mission !== 0; arrow.visible = playing && !!G.goal && !(G.mission === 0 && P.car); if (G.goal) { marker.position.set(G.goal.x, 0.03, G.goal.z); arrow.position.set(G.goal.x, 2.6 + Math.sin(t * 3) * 0.18, G.goal.z); arrow.rotation.y = t * 2; }
  look(dt, v);
  { const a = Math.atan2(camera.position.x - P.x, camera.position.z - P.z) + 0.6; key.position.set(P.x + Math.sin(a) * 1.9, P.y + (playing ? 2 : 1.15), P.z + Math.cos(a) * 1.9); key.intensity = playing ? 6 : 13; }
  sky.dome.position.copy(camera.position); sky.mat.uniforms.uTime.value = t; const s = sky.sun, q = 84 / Q.shadow, cx = Math.round((P.x + Math.sin(cam.yaw) * 16) / q) * q, cz = Math.round((P.z + Math.cos(cam.yaw) * 16) / q) * q; s.target.position.set(cx, 0, cz); s.position.set(cx, 0, cz).addScaledVector(SUN, 130);
  world.update(t, P.x, P.z); stepFx(dt); ui.frame(v, !!P.car); ui.map(P, cam.yaw, cars, G.goal);
  let cop = 1e9; for (const c of cars) if (c.mode === 'police') cop = Math.min(cop, Math.hypot(c.x - P.x, c.z - P.z)); A.updateAudio({ inCar: !!P.car, speed: v, gas: P.car ? Math.abs(input.y) : 0, slip: P.car ? P.car.slip : 0, cops: cop < 120 ? 0.09 * (1 - cop / 120) ** 1.5 + 0.004 : 0, shore: clamp(1 - (P.x + 60) / 90, 0, 1) });
}
function look(dt, v) {
  if (!playing) { goT += dt; P.x = -10.2; P.h = -Math.PI / 2 - 0.35; const a = -Math.PI / 2 - 0.55 + Math.sin(goT * 0.25) * 0.12, port = innerWidth < innerHeight, d = port ? 3.4 : 2.3, side = port ? 0 : 0.6; const cx = P.x + Math.sin(a) * d, cz = P.z + Math.cos(a) * d; camera.position.set(cx, 0.88, cz); camera.lookAt(P.x - Math.cos(a) * side, port ? 0.35 : 0.8, P.z + Math.sin(a) * side); camera.fov = 40; camera.updateProjectionMatrix(); return; }
  const sens = 0.0024; cam.yaw = wrap(cam.yaw - input.dx * sens); cam.pitch = clamp(cam.pitch + input.dy * sens * 0.8, -0.12, 1.1); input.dx = input.dy = 0; const idle = performance.now() - input.lookT > (P.car ? 1100 : 2600);
  if (P.car && idle) { const back = v < -3 ? Math.PI : 0; cam.yaw = wrap(cam.yaw + wrap(P.h + back - cam.yaw) * Math.min(1, dt * 3.2)); cam.pitch += (0.17 - cam.pitch) * dt * 2; } else if (!P.car && idle && P.sp > 1 && input.touch) cam.yaw = wrap(cam.yaw + wrap(P.h - cam.yaw) * Math.min(1, dt * 1.3));
  const td = P.car ? 5.6 + Math.abs(v) * 0.05 : 3.3; cam.dist += (td - cam.dist) * Math.min(1, dt * 4); const ty = (P.car ? P.car.y + 1.45 : P.y + 0.98), cp = Math.cos(cam.pitch), dx = -Math.sin(cam.yaw) * cp, dz = -Math.cos(cam.yaw) * cp, dy = Math.sin(cam.pitch); let d = cam.dist; for (let q = 0.6; q <= cam.dist; q += 0.25) { const x = P.x + dx * q, z = P.z + dz * q; if (world.boxes.some((b) => x > b[0] - 0.3 && x < b[1] + 0.3 && z > b[2] - 0.3 && z < b[3] + 0.3)) { d = Math.max(0.6, q - 0.3); break; } }
  cam.shake *= Math.exp(-6 * dt); const sh = () => (Math.random() - 0.5) * cam.shake; const y = Math.max(ty + dy * d, groundY(P.x + dx * d, P.z + dz * d) + 0.25); camera.position.set(P.x + dx * d + sh(), y + sh(), P.z + dz * d + sh()); camera.lookAt(P.x + Math.sin(cam.yaw) * 1.5, ty + 0.12, P.z + Math.cos(cam.yaw) * 1.5); const fov = (innerWidth < innerHeight ? 72 : 55) + (P.car ? clamp(Math.abs(v) - 8, 0, 28) * 0.55 : 0); camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
}

let last = 0, acc = 0, slow = 0, frames = 0; const H = 1 / 120;
function render() { if (composer) composer.render(); else renderer.render(scene, camera); }
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden || window.__hold) { last = now; return; } const raw = (now - last) / 1000; last = now; const dt = Math.min(raw, 0.066); poll(); if (playing) actions(); acc += dt; while (acc >= H) { step(H); acc -= H; } present(dt); render();
  // if the machine can't keep up, trade resolution for smoothness
  if (++frames > 90 && raw < 0.2) { slow = slow * 0.97 + raw * 0.03; if (slow > 0.026 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.85); resize(); frames = 0; slow = 0.016; } }
}
document.addEventListener('visibilitychange', () => A.suspend(document.hidden));

(async () => {
  try {
    lib = await loadAnimals((k) => (go.textContent = 'Loading ' + Math.round(k * 80) + '%')); await new Promise((r) => setTimeout(r, 20));
    const own = SkeletonUtils.clone(lib.shiba.scene); rufus = buildRufus({ scene: own }, { cell: Q.cell, shells: Q.shells, hairs: Q.hairs, dense: Q.dense }); prepSpecies(lib, Q.pedShells);
    rAnim = animator(rufus.root, lib.shiba.animations); rAnim.play('Idle'); rAnim.mixer.update(0.1); P.g = fit(rufus.root, 0.98); scene.add(P.g); squir = makeAnimal(lib, 'fox', 0.42); squir.an.play('Gallop'); squir.g.visible = false; squir.t = 0; scene.add(squir.g);
    populate(); P.g.position.set(P.x, P.y, P.z); go.textContent = 'Let him out'; go.disabled = false; go.focus();
    go.onclick = () => { A.startAudio(); playing = true; Object.assign(P, { x: SPOTS.motel.x, z: SPOTS.motel.z, h: -Math.PI / 2 }); camera.fov = 55; ui.start(); input.pressed.clear(); cam.yaw = P.h + 0.25; setMission(0); A.sfx.bark(); };
    requestAnimationFrame((n) => { last = n; frame(n); });
    window.__game = { P, G, cars, peds, cam, input, step, present, render, renderer, setMission, enterCar, leaveCar, ui, scene, camera, tick(n) { for (let i = 0; i < n; i++) step(H); present(1 / 60); } };
  } catch (e) { go.textContent = 'Could not start: ' + e.message; console.error(e); }
})();
