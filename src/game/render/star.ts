import * as THREE from 'three';
import { SIMPLEX } from './glsl';

/*
 * A star: a boiling, limb-darkened surface bright enough to bloom, and a corona of
 * slow streamers drawn on a camera-facing quad. Light shafts and lens flare come
 * from the post stack, which reads the star's position from the scene.
 */

const LOGDEPTH_V = ['#include <common>', '#include <logdepthbuf_pars_vertex>'].join('\n');

export interface StarParts {
  group: THREE.Group;
  update(t: number, camera: THREE.Vector3): void;
}

export function buildStar(pos: THREE.Vector3, radius: number, color: string, corona = 4): StarParts {
  const group = new THREE.Group();
  group.position.copy(pos);
  const c = new THREE.Color(color);
  const t = { value: 0 };

  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { c: { value: c }, t },
      vertexShader: /* glsl */ `${LOGDEPTH_V}
        varying vec3 vN, vP, vV;
        void main(){
          vec4 w = modelMatrix*vec4(position, 1.);
          vN = normalize(mat3(modelMatrix)*normal); vP = position; vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix*viewMatrix*w;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vN, vP, vV;
        uniform vec3 c; uniform float t;
        ${SIMPLEX}
        void main(){
          #include <logdepthbuf_fragment>
          vec3 p = normalize(vP);
          float mu = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
          // Granulation: small cells over large slow convection.
          float g = fbm(p*28. + vec3(0., t*.04, 0.), 4)*.5 + .5;
          float big = fbm(p*5. - vec3(t*.01), 4)*.5 + .5;
          float spots = smoothstep(.72, .78, fbm(p*3. + 11.3, 4)*.5 + .5);
          float limb = .35 + .65*pow(mu, .45);
          vec3 hot = mix(c, vec3(1.), .55);
          vec3 col = mix(c*.75, hot, g*.6 + big*.4) * limb * (1. - spots*.35);
          gl_FragColor = vec4(col*5., 1.);
        }`,
    }),
  );
  group.add(surface);

  const coronaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { c: { value: c }, t, ratio: { value: corona } },
    vertexShader: /* glsl */ `${LOGDEPTH_V}
      varying vec2 vUv;
      void main(){
        vUv = uv*2. - 1.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv;
      uniform vec3 c; uniform float t, ratio;
      ${SIMPLEX}
      void main(){
        #include <logdepthbuf_fragment>
        float r = length(vUv)*ratio;           // in star radii
        if (r < .98) discard;
        float a = atan(vUv.y, vUv.x);
        float streak = fbm(vec3(cos(a)*3., sin(a)*3., r*.35 - t*.02), 5)*.5 + .5;
        float fine = snoise(vec3(cos(a)*24., sin(a)*24., t*.05))*.5 + .5;
        float fall = exp(-(r - 1.)*2.2)*.9 + exp(-(r - 1.)*.45)*.12;
        float s = fall*(.45 + .9*streak*streak + .25*fine);
        s *= smoothstep(ratio, ratio*.7, r);
        gl_FragColor = vec4(mix(c, vec3(1.), .25)*s*3., 1.);
      }`,
  });
  const coronaQuad = new THREE.Mesh(new THREE.PlaneGeometry(radius * corona * 2, radius * corona * 2), coronaMat);
  coronaQuad.renderOrder = -1;
  group.add(coronaQuad);

  // Big soft light around the star, so it glows into nearby space even without bloom.
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { c: { value: c } },
    vertexShader: `${LOGDEPTH_V}
      varying vec2 vUv;
      void main(){ vUv = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv; uniform vec3 c;
      void main(){
        #include <logdepthbuf_fragment>
        float r = length(vUv);
        gl_FragColor = vec4(c*.35*pow(max(0., 1. - r), 4.), 1.);
      }`,
  });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(radius * 30, radius * 30), haloMat);
  halo.renderOrder = -5;
  group.add(halo);

  group.userData.star = { radius, color: c };
  return {
    group,
    update(time: number, camera: THREE.Vector3) {
      t.value = time;
      coronaQuad.lookAt(camera);
      halo.lookAt(camera);
    },
  };
}
