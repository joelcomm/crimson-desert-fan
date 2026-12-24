// Dev page: /rufus.html?a=35&clip=Walk&dist=2.2&y=.7  shows Rufus alone for checking against his photos.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { furUniforms } from './fur.js';
import { buildRufus } from './rufus.js';
import url from '../assets/shiba.glb?url';
const q = new URLSearchParams(location.search), num = (k, d) => +(q.get(k) ?? d);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); document.body.append(r.domElement);
r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
const sc = new THREE.Scene(); sc.background = new THREE.Color(0xa4917f); sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.7;
const sun = new THREE.DirectionalLight(0xfff0dd, 3); sun.position.set(2, 3, 3); sc.add(sun); const back = new THREE.DirectionalLight(0xffb070, 3); back.position.set(-2, 2, -3); sc.add(back);
new GLTFLoader().load(url, (g) => {
  const R = buildRufus(g); window.R = R; sc.add(R.root); const mx = new THREE.AnimationMixer(R.root), clip = q.get('clip') || 'Idle';
  mx.clipAction(g.animations.find((a) => a.name === clip)).play(); mx.setTime(num('t', 0.3));
  for (let i = 0; i < 60; i++) R.update(1 / 60, { t: i / 60, wind: num('wind', 0) });
  R.root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(R.mesh, true); window.box = b;
  const h = b.max.y - b.min.y; R.root.scale.multiplyScalar(1 / h); R.root.position.y = -b.min.y / h;
  const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 50), a = num('a', 0) * Math.PI / 180, d = num('dist', 3), y = num('y', 0.5);
  cam.layers.enable(1); furUniforms.uViewH.value = innerHeight; cam.position.set(Math.sin(a) * d, y + num('up', 0.1), num('z', 0) + Math.cos(a) * d); cam.lookAt(0, y, num('z', 0)); r.render(sc, cam);
  window.info = { verts: r.info.render.points, tris: r.info.render.triangles, box: [b.min.toArray(), b.max.toArray()] }; window.dbg =  { r, sc, cam }; window.ready = 1;
});
