import * as THREE from 'three';
import { noiseVolume } from './render/sky';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pipeline } from './render/pipeline';

/** Film grain, vignette and colour fringing. `wrong` runs from 0 (clean) to 1 (not clean). */
const Lens = {
  uniforms: { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() }, t: { value: 0 }, wrong: { value: 0 }, flash: { value: 0 }, hurt: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float t,wrong,flash,hurt;
    uniform vec2 texel;
    float luma(vec2 p){ return dot(texture2D(tDiffuse,p).rgb,vec3(.299,.587,.114)); }
    // Edge-directed filtering on devices without multisample render targets.
    // Use a short span, to preserve stars and the fine lines on a hull.
    vec3 smoothEdge(vec2 p, vec3 centre){
      float a = luma(p - texel*.65), b = luma(p + texel*vec2(.65,-.65));
      float c = luma(p + texel*vec2(-.65,.65)), d = luma(p + texel*.65);
      float range = max(max(a,b),max(c,d)) - min(min(a,b),min(c,d));
      if (range < .09) return centre;
      vec2 edge = vec2(a+b-c-d, b+d-a-c);
      vec2 span = texel*edge/(max(abs(edge.x),abs(edge.y))+.04);
      vec3 aa = .5*(texture2D(tDiffuse,p+span*.7).rgb + texture2D(tDiffuse,p-span*.7).rgb);
      return mix(centre,aa,.58*smoothstep(.09,.23,range));
    }
    float r(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c = u-.5; float d = dot(c,c);
      vec2 w = u + c*d*wrong*.12*sin(t*.7);
      vec2 o = c*d*(.001+wrong*.045);
      vec3 k = vec3(texture2D(tDiffuse,w+o).r, texture2D(tDiffuse,w).g, texture2D(tDiffuse,w-o).b);
      #ifdef EDGE_AA
        k = smoothEdge(w,k);
      #endif
      k *= 1. - d*(.52+wrong*.9);
      k += (r(u+fract(t))-.5)*(.013+wrong*.07);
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
    if (!this.pipeline.samples) this.lens.material.defines.EDGE_AA = 1;
  }

  resize(_w: number, _h: number) {
    this.pipeline.resize();
  }

  releaseGraphics() {
    this.pipeline.releaseGraphics();
    this.lens.dispose();
  }

  draw(scene: THREE.Scene) {
    this.pipeline.render(scene, this.camera);
    this.lens.uniforms.texel.value.set(1 / this.pipeline.output.width, 1 / this.pipeline.output.height);
    this.lens.render(this.pipeline.renderer, null as unknown as THREE.WebGLRenderTarget, this.pipeline.output, 0, false);
  }
}

/** A tunnel through the cloud field. The far aperture actually samples the
 * next system's sky, and opens up to the pilot on approach. */
export class Tunnel {
  scene = new THREE.Scene();
  mat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      t: { value: 0 }, calm: { value: 0 }, aspect: { value: 1 }, progress: { value: 0 },
      seep: { value: 0 }, ghost: { value: 0 }, still: { value: 0 },
      field: { value: noiseVolume() }, sky: { value: null as THREE.CubeTexture | null },
      startLight: { value: new THREE.Color() }, endLight: { value: new THREE.Color() },
    },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 p;
      uniform float t,calm,aspect,seep,ghost,still,progress;
      uniform highp sampler3D field;
      uniform samplerCube sky;
      uniform vec3 startLight,endLight;

      vec3 noiseAt(vec3 v){return texture(field,v/64.).rgb - .5;}
      vec3 clouds(vec3 v){
        vec3 n = noiseAt(v);
        n += .5*noiseAt(v.yzx*2.07+14.);
        n += .26*noiseAt(v.zxy*4.17+8.);
        n += .12*noiseAt(v*8.54+5.);
        return n;
      }
      float beam(float x){return exp(-x*x);}
      void main(){
        float time = t*mix(1.,.12,still);
        float exitGate = smoothstep(.74,1.,progress);
        vec2 q = p*vec2(aspect,1.);
        q -= vec2(.07*sin(time*.83),.042*cos(time*1.1))*(1.-still)*(1.-exitGate);
        float r = length(q)+.00001;
        vec2 d = q/r;
        float z = .82/(r+.1);
        float a = .53*z+.12*time;
        vec2 dir = mat2(cos(a),sin(a),-sin(a),cos(a))*d;

        // Turbulent, helical filaments with depth-dependent parallax.
        float travel = time*2.1;
        vec3 v = vec3(dir*2.25,z*1.4+travel);
        vec3 wind = clouds(v*.68);
        vec3 dust = clouds(v*2.33+wind*1.55);
        vec3 eddy = clouds(vec3(d*9.2,z*.72+travel*.56)+dust*.72);
        float path = .51 + .35*wind.x + .27*dust.y + .2*eddy.z;
        float fold = beam((path-.64)*11.);
        float filament = beam((path-.64+.065*eddy.x)*51.);
        float thin = beam((path-.45-.21*wind.y)*77.);
        vec3 mist = mix(startLight,endLight,smoothstep(.16,.84,progress));
        vec3 blue = mix(vec3(.014,.067,.24),mist,.38);
        vec3 arc = mix(vec3(.18,.45,1.),vec3(.43,1.,1.),smoothstep(-.4,.45,dust.z));
        vec3 c = blue*path*path*(1.45 + eddy.x) + arc*(.23*fold+.36*filament+.18*thin);
        c *= .36 + smoothstep(.22,.9,path);
        float sick = smoothstep(.1,.8,seep);
        c = mix(c,vec3(dot(c,vec3(.5,.35,.15)))*vec3(1.34,.49,.44),sick*.76);
        c *= 1.-sick*.3*smoothstep(.1,.45,wind.z)*(1.-still);
        // Subtle traces of matter accelerating outwards along fixed bearings.
        vec3 lines = texture(field,vec3(d*63.,z*.35+travel*.66)/64.).rgb;
        float streak = pow(lines.r,13.)*smoothstep(.25,.75,lines.g);
        c += vec3(.55,.78,1.)*streak*3.*(1.-still);
        c *= 1.-smoothstep(.9,2.3,r)*.75;

        float hole = .14 + .77*exitGate;
        float edge = r-hole;
        vec3 other = textureCube(sky,normalize(vec3(q,-hole*.67))).rgb;
        c = mix(other*1.4,c,smoothstep(-.005,.018,edge));
        c += vec3(.36,.82,1.)*(.58*beam(edge*30.)+.065/(abs(edge)*6.+.06));
        c += vec3(.7,.86,1.)*(.84*beam(edge*130.)+.07*beam(q.y*65.)*beam(q.x));
        c *= 1.+exitGate*.84;
        // In a long passage the colour drains and the moving light subsides.
        c = mix(c,vec3(dot(c,vec3(.28,.56,.16)))*vec3(.14,.11,.12),calm);
        vec2 g = q*vec2(1.,1.6)-vec2(.012*sin(time*1.3),.02);
        float hull = .055-abs(g.y)*.94;
        float wings = min(.112-abs(g.x), .012-abs(g.y+.01+.13*abs(g.x)));
        float body = min(hull-abs(g.x),.05-abs(g.y));
        float shape = smoothstep(-.003,.001,max(wings,body));
        c *= 1.-shape*ghost*.96;
        gl_FragColor = vec4(c,1.);
      }`,
  });

  constructor() {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
}
