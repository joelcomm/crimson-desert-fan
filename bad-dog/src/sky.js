import * as THREE from 'three';
export const SUN = new THREE.Vector3(-0.9, 0.2, -0.36).normalize();
// Miami dusk: hot orange on the ocean horizon, magenta above, indigo overhead.
export function buildSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=.5; } return s; }
      void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); float s=max(dot(d,uSun),0.);
        float west = .5+.5*dot(normalize(d.xz+1e-5), normalize(uSun.xz));
        vec3 hor = mix(vec3(.42,.2,.36), vec3(1.25,.46,.14), pow(west,1.6));
        vec3 mid = mix(vec3(.2,.13,.34), vec3(.72,.24,.36), west);
        vec3 zen = vec3(.045,.06,.2);
        vec3 c = mix(hor, mid, smoothstep(0.,.2,y)); c = mix(c, zen, smoothstep(.12,.75,y));
        vec2 u = d.xz/(y+.12); float cl = smoothstep(.48,.78,fbm(u*vec2(.55,1.3)+uTime*.004));
        cl *= smoothstep(.015,.12,y);
        vec3 lit = mix(vec3(.3,.16,.32), vec3(1.7,.62,.32), pow(west,2.)*(1.-smoothstep(.1,.6,y)*.7));
        c = mix(c, lit, cl*.8);
        c += vec3(1.5,.6,.2)*pow(s,18.)*.45 + vec3(3.,1.7,.8)*pow(s,260.) + vec3(16.,9.,4.)*smoothstep(.9992,.9996,s);
        float st = step(.9985,h(floor(d.xz/(d.y+.4)*260.)))*smoothstep(.45,.9,d.y)*(1.-cl); c += st*.5;
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), mat); dome.renderOrder = -10; dome.frustumCulled = false;
  const envS = new THREE.Scene(); envS.add(dome.clone());
  const ground = new THREE.Mesh(new THREE.CircleGeometry(800, 24), new THREE.MeshBasicMaterial({ color: 0x2a1c26 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -6; envS.add(ground);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envS, 0, 1, 1000).texture; pm.dispose();
  scene.environmentIntensity = 0.75; scene.add(dome);
  scene.fog = new THREE.FogExp2(0x7d4a5e, 0.0032);
  const sun = new THREE.DirectionalLight(0xffa564, 4.2); scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0x9a7fc4, 0x3b2a30, 0.9));
  return { dome, sun, mat };
}
