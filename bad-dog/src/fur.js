import * as THREE from 'three';
// Shell fur: the skin is repeated N times, each copy pushed further out, and every
// copy only keeps the pixels that fall inside a strand. Stacked up they read as hair.
export const furUniforms = { uTime: { value: 0 }, uViewH: { value: 900 }, uWind: { value: new THREE.Vector3() } };

export function makeShells(geo, shells) {
  const n = geo.attributes.position.count, out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) {
    const arr = new a.array.constructor(a.array.length * shells);
    for (let s = 0; s < shells; s++) arr.set(a.array, s * a.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  const sh = new Float32Array(n * shells);
  for (let s = 0; s < shells; s++) sh.fill(shells > 1 ? s / (shells - 1) : 0, s * n, (s + 1) * n);
  out.setAttribute('aShell', new THREE.BufferAttribute(sh, 1));
  const src = geo.index.array, idx = new Uint32Array(src.length * shells);
  for (let s = 0; s < shells; s++) for (let i = 0; i < src.length; i++) idx[s * src.length + i] = src[i] + s * n;
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// needs attributes: color, aLen (strand length, bind units), aSilver (0-1 share of silver strands)
export function furMaterial({ density = 75, curl = 0.012, silver = 0xb9b4ad, up = [0, 0, 1], droop = 0.5 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, furUniforms, {
      uDensity: { value: density }, uCurl: { value: curl }, uSilver: { value: new THREE.Color(silver) },
      uUp: { value: new THREE.Vector3(...up) }, uDroop: { value: droop },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aShell, aLen, aSilver; uniform vec3 uUp, uWind; uniform float uDroop, uTime;
        varying float vH, vSilver, vLen; varying vec3 vRest;`)
      .replace('#include <begin_vertex>', `
        vH = aShell; vSilver = aSilver; vLen = aLen; vRest = position;
        float hh = aShell * aShell;
        vec3 comb = normal - uUp * uDroop * aShell;
        comb += uWind * aShell * (0.75 + 0.25 * sin(uTime * 17.0 + position.x * 20.0 + position.z * 14.0));
        vec3 transformed = position + normalize(comb) * aLen * aShell;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vH, vSilver, vLen; varying vec3 vRest;
        uniform float uDensity, uCurl; uniform vec3 uSilver;
        vec3 h33(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 q = vRest + uCurl * vH * vec3(sin(vRest.z*46.0+vRest.y*21.0+vH*4.0), sin(vRest.x*41.0+vRest.z*27.0+vH*5.0), sin(vRest.y*44.0+vRest.x*23.0+vH*3.0));
          vec3 g = q * uDensity, c = floor(g);
          float best = 9.0; vec3 id = vec3(0.0);
          for (int i = 0; i < 8; i++) {
            vec3 o = c + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1)) - step(fract(g), vec3(0.5));
            vec3 r = h33(o + 71.0); float d = length(o + 0.2 + 0.6 * r - g);
            if (d < best) { best = d; id = r; }
          }
          // clumps: broad locks that make the coat look wavy rather than like a carpet
          float lock = 0.5 + 0.5 * sin(vRest.x*31.0 + sin(vRest.y*23.0)*2.0 + vRest.z*37.0 + vH*2.0);
          float reach = 0.55 + 0.45 * id.x - 0.18 * lock;
          if (vLen > 0.004 && vH > 0.01 && (vH > reach || best > 0.78 * (1.0 - 0.75 * vH / reach))) discard;
          float isS = step(id.y, vSilver);
          vec3 col = mix(diffuseColor.rgb * (0.7 + 0.6 * id.z), mix(diffuseColor.rgb * 3.0, uSilver, smoothstep(0.02, 0.3, vSilver)) * (0.65 + 0.5 * id.z), isS * smoothstep(0.1, 0.5, vH + 0.15));
          float ao = vLen > 0.004 ? mix(0.22, 1.12, pow(vH, 0.8)) : 1.0;
          diffuseColor.rgb = col * ao * (0.86 + 0.22 * lock);
        }`)
      .replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0);
        outgoingLight += diffuseColor.rgb * rim * vec3(1.6, 1.0, 0.7) * (0.3 + vH);
        #include <opaque_fragment>`);
  };
  return m;
}
