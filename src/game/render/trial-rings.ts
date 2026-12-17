import * as THREE from 'three';
import type { TrialRun } from '../trials';
import { trialFrames } from './infrastructure';

/** Three small annuli, reused as the pilot advances. All the nested bands,
 * tick marks, running lights and inward pointers take one draw per ring. */
export class TrialRings {
  private hoops: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>[] = [];
  private axis = new THREE.Vector3(0, 0, 1);
  private frames = trialFrames();
  private index = -1;

  constructor(scene: THREE.Scene, radius: number) {
    const shape = new THREE.RingGeometry(.78, 1.18, 96);
    scene.add(this.frames.frame, this.frames.strip);
    for (let i = 0; i < 3; i++) {
      const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
        uniforms: {
          ink: { value: new THREE.Color(i ? '#50dcff' : '#ffab31') },
          intensity: { value: [1, .64, .35][i] }, phase: { value: 0 }, finish: { value: false },
        },
        vertexShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec2 p;
          void main(){
            p = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          varying vec2 p;
          uniform vec3 ink;
          uniform float intensity, phase;
          uniform bool finish;
          void main(){
            #include <logdepthbuf_fragment>
            float r = length(p);
            float a = atan(p.y, p.x) / (2. * PI);
            float aa = clamp(fwidth(r), .001, .035);
            float panel = abs(fract(a * 8. + .5) - .5);
            float rib = abs(fract(a * 96. + .5) - .5);
            float crest = smoothstep(.52,1.,cos(a*PI*4. + phase));
            float glow = exp(-abs(r - 1.) * 18.);
            float rim = 1. - smoothstep(.013, .013+aa, abs(r-1.));
            float outer = 1. - smoothstep(.005, .005+aa, abs(r-1.085));
            float frame = (1. - smoothstep(.047, .047+aa, abs(r-1.044))) * step(.065, panel);
            float ticks = step(rib,.24) * (1. - smoothstep(.018,.018+aa,abs(r-1.05)));
            float arrow = abs(r - .87 - panel * .76);
            float pointer = (1. - smoothstep(.016,.016+aa,arrow)) * step(panel,.112) * step(.9,intensity);
            vec3 casing = mix(vec3(.009,.021,.034),ink*.55,ticks);
            if(finish) {
              float flag = mod(floor(a*96.) + floor((r-1.015)*30.),2.);
              casing = mix(vec3(.009),vec3(1.7),flag);
            }
            vec3 c = mix(ink * .64, casing, frame);
            c += ink * (outer * 1.23 + rim * 2.4 + pointer * 2.1);
            c += vec3(1.,.92,.8) * (.82*pointer + rim*(.12 + .82*crest));
            float alpha = max(max(frame,glow*.62),max(max(rim,outer),pointer));
            gl_FragColor = vec4(c, intensity * alpha);
          }`,
      });
      const mesh = new THREE.Mesh(shape, material);
      mesh.scale.setScalar(radius);
      mesh.renderOrder = 4 - i;
      this.hoops.push(mesh);
      this.frames.strip.setColorAt(i, material.uniforms.ink.value.clone().multiplyScalar(i ? 1.3 : 3.5));
      scene.add(mesh);
    }
  }

  update(run: TrialRun, time: number, calm: boolean) {
    const { frame, strip } = this.frames;
    for (let i = 0; i < this.hoops.length; i++) {
      const hoop = this.hoops[i];
      hoop.material.uniforms.phase.value = calm ? 0 : time * 2.2;
      if (this.index === run.splits.length) continue;
      const index = run.splits.length + i;
      const ring = run.route.rings[index];
      hoop.visible = !!ring;
      if (!ring) continue;
      hoop.position.copy(ring.pos);
      hoop.quaternion.setFromUnitVectors(this.axis, ring.normal);
      hoop.updateMatrix();
      frame.setMatrixAt(i, hoop.matrix);
      strip.setMatrixAt(i, hoop.matrix);
      hoop.material.uniforms.finish.value = index === run.route.rings.length - 1;
    }
    if (this.index !== run.splits.length) {
      this.index = run.splits.length;
      frame.count = strip.count = Math.min(this.hoops.length, run.route.rings.length - this.index);
      frame.instanceMatrix.needsUpdate = strip.instanceMatrix.needsUpdate = true;
    }
  }
}
