import * as THREE from 'three';
import { furUniforms } from './fur.js';
// Hairs are never drawn thinner than about a pixel (uViewH = drawing height in pixels);
// thinner ones fall between pixels, vanish head-on and sparkle everywhere else.
// Strand hair: each hair is a thin tapered ribbon that always turns to face the camera,
// skinned to the bone under its root and lit along its length the way hair really shines.
export function hairMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 1.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, furUniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aTan; attribute vec2 aSide; uniform vec3 uWind; uniform float uTime, uViewH; varying vec3 vT; varying float vA; varying float vS;`)
      .replace('#include <begin_vertex>', `vA = aSide.y; vS = sign(aSide.x);
        vec3 transformed = position + uWind * aSide.y * aSide.y * .11 * (.7 + .3 * sin(uTime * 15. + position.x * 23. + position.z * 17.));`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_SKINNING
          vec3 tb = (skinMatrix * vec4(aTan, 0.)).xyz; // three has already folded the bind matrices into skinMatrix here
        #else
          vec3 tb = aTan;
        #endif
        vec3 tv = (modelViewMatrix * vec4(tb, 0.)).xyz; float sc = length(tv); tv /= sc; vT = tv;
        float w = max(abs(aSide.x) * sc, -mvPosition.z / (projectionMatrix[1][1] * uViewH) * .8 * (1. - .55 * aSide.y * aSide.y));
        mvPosition.xyz += normalize(cross(tv, normalize(mvPosition.xyz))) * sign(aSide.x) * w;
        gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vT; varying float vA; varying float vS;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(.3, 1.12, smoothstep(0., .6, vA)) * (1. - .22 * abs(vS));')
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
        { vec3 T = normalize(vT), V = normalize(vViewPosition);
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) { vec3 Ld = directionalLights[i].direction; vec3 Hh = normalize(Ld + V);
            float th = dot(T, Hh), sn = sqrt(max(0., 1. - th * th)); float wrapL = smoothstep(-.35, .6, dot(normal, Ld));
            outgoingLight += directionalLights[i].color * wrapL * (pow(sn, 60.) * .008 + pow(sn, 12.) * .2 * diffuseColor.rgb) * smoothstep(.1, .6, vA);
            outgoingLight += directionalLights[i].color * diffuseColor.rgb * pow(1. - max(dot(normal, V), 0.), 3.) * max(0., dot(-V, Ld) * .5 + .5) * .2 * vA; } }
        #endif
        #include <opaque_fragment>`);
  };
  return m;
}
export class HairBuilder {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.s = []; this.si = []; this.sw = []; this.i = []; }
  // pts: strand centre line in bind space; skins: per-point {i:[4], w:[4]}
  strand(pts, normal, skins, width, root, tip) {
    const m = pts.length, b = this.p.length / 3;
    for (let k = 0; k < m; k++) {
      const a = pts[Math.max(0, k - 1)], q = pts[Math.min(m - 1, k + 1)], T = [q[0] - a[0], q[1] - a[1], q[2] - a[2]], l = Math.hypot(...T) || 1, u = k / (m - 1), w = width * (0.75 + 0.6 * u) * (1 - u ** 3 * 0.96);
      for (const e of [-1, 1]) { this.p.push(...pts[k]); this.n.push(...normal); this.t.push(T[0] / l, T[1] / l, T[2] / l); this.s.push(e * w, u); for (let j = 0; j < 3; j++) this.c.push(root[j] + (tip[j] - root[j]) * u); this.si.push(...skins[k].i); this.sw.push(...skins[k].w); }
      if (k) { const o = b + k * 2; this.i.push(o - 2, o - 1, o, o, o - 1, o + 1); }
    }
  }
  build() { const g = new THREE.BufferGeometry(), f = (n, a, s, C = Float32Array) => g.setAttribute(n, new THREE.BufferAttribute(new C(a), s)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aTan', this.t, 3); f('aSide', this.s, 2); f('skinIndex', this.si, 4, Uint16Array); f('skinWeight', this.sw, 4); g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : this.i); return g; }
}
