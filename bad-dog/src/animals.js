import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { makeShells, furMaterial } from './fur.js';
import shiba from '../assets/shiba.glb?url'; import husky from '../assets/husky.glb?url'; import pug from '../assets/pug.glb?url';
import fox from '../assets/fox.glb?url'; import cat from '../assets/cat.glb?url'; import wolf from '../assets/wolf.glb?url';
const URLS = { shiba, husky, pug, fox, cat, wolf };
const HEIGHT = { shiba: 1.15, husky: 1.35, pug: 0.85, fox: 1.1, cat: 0.85, wolf: 1.5 };

async function bytes(url) { // the one-file build embeds models as data: URIs, which strict pages refuse to fetch()
  if (url.startsWith('data:')) { const b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
  return (await fetch(url)).arrayBuffer();
}
export async function loadAnimals(onProgress) {
  const out = {}, L = new GLTFLoader(), names = Object.keys(URLS); let n = 0;
  // strict pages also refuse fetch(blob:), so make the loader decode textures through <img>
  const cib = self.createImageBitmap; self.createImageBitmap = undefined;
  await Promise.all(names.map(async (k) => { out[k] = await L.parseAsync(await bytes(URLS[k]), ''); onProgress(++n / names.length); }));
  self.createImageBitmap = cib; return out;
}
// Merge a model's coloured pieces into one smooth-shaded skin with a short coat.
function coat(gltf, shells) {
  const ms = []; gltf.scene.traverse((o) => o.isSkinnedMesh && ms.push(o));
  if (ms.some((m) => m.material.map)) { ms.forEach((m) => { m.castShadow = true; m.frustumCulled = false; m.material.roughness = 0.8; m.material.metalness = 0; }); return; }
  const P = [], C = [], F = [], SI = [], SW = [], I = []; let base = 0;
  for (const m of ms) {
    const g = m.geometry, p = g.attributes.position, c = m.material.color, dark = /eye|black|nose|pupil/i.test(m.material.name) || c.r + c.g + c.b < 0.05;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); C.push(c.r, c.g, c.b); F.push(dark ? 0 : 0.04); for (let k = 0; k < 4; k++) { SI.push(g.attributes.skinIndex.getComponent(i, k)); SW.push(g.attributes.skinWeight.getComponent(i, k)); } }
    for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + base); base += p.count;
  }
  const acc = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(P[i * 3 + k] * 2000)).join(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) { a.fromArray(P, I[t] * 3); b.fromArray(P, I[t + 1] * 3).sub(a); c.fromArray(P, I[t + 2] * 3).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const q = key(I[t + k]); if (!acc.has(q)) acc.set(q, new THREE.Vector3()); acc.get(q).add(b); } }
  const N = []; for (let i = 0; i < base; i++) { const n = (acc.get(key(i)) || new THREE.Vector3(0, 0, 1)).clone().normalize(); N.push(n.x, n.y, n.z); }
  const g = new THREE.BufferGeometry(), f = (n, v, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(v), s));
  f('position', P, 3); f('normal', N, 3); f('color', C, 3); f('aLen', F, 1); f('aSilver', new Float32Array(base), 1); f('skinWeight', SW, 4); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(SI), 4)); g.setIndex(I);
  ms[0].geometry = makeShells(g, shells); ms[0].material = furMaterial({ density: 70, curl: 0.004, droop: 0.4 }); ms[0].castShadow = true; ms[0].frustumCulled = false; ms.slice(1).forEach((m) => m.removeFromParent());
}
export function prepSpecies(lib, shells) { for (const k in lib) if (k !== 'shiba') coat(lib[k], shells); coat(lib.shiba, shells); }
const TINT = { husky: [0xffffff, 0xffc9a0, 0xd8d8ff], fox: [0xffffff, 0xffc890], cat: [0xffffff, 0xffb08a, 0xa0a0b0], pug: [0xffffff, 0xe0c8b0], shiba: [0xffffff, 0xffe0b0, 0xb08070], wolf: [0xffffff] };
export function fit(root, height) {
  root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(root, true), k = height / (b.max.y - b.min.y), w = new THREE.Group();
  root.scale.multiplyScalar(k); root.position.y -= b.min.y * k; w.add(root); return w;
}
export function animator(root, clips) {
  const mixer = new THREE.AnimationMixer(root), acts = {}; for (const c of clips) acts[c.name] = mixer.clipAction(c); let cur = null;
  const alias = { Gallop: 'Run', Eating: 'Idle_Eating', Attack: 'Headbutt', Gallop_Jump: 'Jump_Loop' };
  return { mixer, acts, play(name, { fade = 0.18, speed = 1, once = false } = {}) {
    const a = acts[name] || acts[alias[name]] || acts.Idle; if (!a) return; a.timeScale = speed; if (a === cur) return;
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.fadeIn(cur ? fade : 0).play(); cur?.fadeOut(fade); cur = a;
  } };
}
export function makeAnimal(lib, kind, height = HEIGHT[kind]) {
  const root = SkeletonUtils.clone(lib[kind].scene), t = TINT[kind];
  root.traverse((o) => { if (o.isSkinnedMesh) { const c = t[(Math.random() * t.length) | 0]; if (c !== 0xffffff) { const m = kind === 'cat' ? o.material.clone() : furMaterial({ density: 70, curl: 0.004, droop: 0.4 }); m.color.set(c); o.material = m; } } });
  const an = animator(root, lib[kind].animations); an.play('Idle'); an.mixer.update(Math.random() * 3);
  return { kind, g: fit(root, height * (0.92 + Math.random() * 0.16)), an, x: 0, z: 0, y: 0, vy: 0, vx: 0, vz: 0, h: 0, state: 'walk', t: 0, sp: 1.1 + Math.random() * 0.5 };
}
