import * as THREE from 'three';
import { reduceFlicker } from './comfort';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pipeline } from './render/pipeline';

/** Film grain, vignette and colour fringing. `wrong` runs from 0 (clean) to 1 (not clean). */
const Lens = {
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, wrong: { value: 0 }, flash: { value: 0 }, hurt: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float t,wrong,flash,hurt;
    float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c = u-.5; float d = dot(c,c);
      vec2 w = u + c*d*wrong*.12*sin(t*.7);
      vec2 o = c*d*(.006+wrong*.045);
      vec3 k = vec3(texture2D(tDiffuse,w+o).r, texture2D(tDiffuse,w).g, texture2D(tDiffuse,w-o).b);
      k *= 1. - d*(.75+wrong*.9);
      k += (r(u+fract(t))-.5)*(.022+wrong*.07);
      k = mix(k, vec3(.75,.12,.06), clamp(hurt*d*1.3,0.,1.));
      k = mix(k, vec3(.85,.95,1.), flash);
      gl_FragColor = vec4(k,1.);
    }`,
};

/** The HDR pipeline (see render/pipeline.ts), then the lens pass on top. */
export class Post {
  readonly lens = new ShaderPass(Lens);
  private pipeline: Pipeline;
  private camera: THREE.PerspectiveCamera;

  constructor(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    this.pipeline = new Pipeline(renderer);
    this.camera = camera as THREE.PerspectiveCamera;
    this.lens.renderToScreen = true;
  }

  resize(_w: number, _h: number) {
    this.pipeline.resize();
  }

  draw(scene: THREE.Scene) {
    this.pipeline.render(scene, this.camera);
    this.lens.render(this.pipeline.renderer, null as unknown as THREE.WebGLRenderTarget, this.pipeline.output, 0, false);
  }
}

/** The inside of a gate. */
export class Tunnel {
  scene = new THREE.Scene();
  mat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    // seep: how sick the gates on either side are. ghost: 0..1, someone else is in the tunnel with you.
    uniforms: { t: { value: 0 }, calm: { value: 0 }, aspect: { value: 1 }, seep: { value: 0 }, ghost: { value: 0 }, still: { value: reduceFlicker ? 1 : 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 p; uniform float t,calm,aspect,seep,ghost,still;
      float h(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5); }
      float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      void main(){
        vec2 q = p*vec2(aspect,1.); q += .12*vec2(sin(t*.9),cos(t*.7));
        float r = length(q)+.001, z = 1./r + t*mix(5.,.35,calm);
        vec2 d = q/r;
        float s = n(d*4. + vec2(z*.7,z*.2)) * .5 + n(d*9. + vec2(-z*1.3,z*.5)) * .5;
        float l = smoothstep(.45,.85,s);
        vec3 c = mix(vec3(.03,.12,.28),vec3(.55,.85,1.),l)*(l*1.1+.05);
        c = mix(c, vec3(dot(c,vec3(.33)))*vec3(.5,.42,.4), calm);
        c *= smoothstep(0.,.35,r);
        c += vec3(.6,.85,1.)*(.03/(r+.02))*(1.-calm);
        // Sicker gates bruise the light, and it sags now and then: slow and smooth, never a flash.
        float sick = smoothstep(.1,.8,seep);
        c = mix(c, vec3(dot(c,vec3(.5,.35,.15)))*vec3(1.3,.55,.45), sick*.75);
        c *= 1. - sick*.3*smoothstep(.6,1.,n(vec2(t*.8,7.)))*(1.-still);
        // A ship-shaped hole in the light ahead: nose toward you, wings out. It does not get closer.
        vec2 g = q*vec2(1.,1.6) - vec2(.015*sin(t*1.3),.02);
        float body = step(abs(g.x), .055 - abs(g.y)*.9) * step(abs(g.y), .05);
        float wing = step(abs(g.y + .01), .008) * step(abs(g.x), .11);
        c *= 1. - clamp(body + wing, 0., 1.) * ghost * .92;
        gl_FragColor = vec4(c,1.);
      }`,
  });

  constructor() {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
}
