import { quality, supportsHDR } from './quality';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { SystemLook } from '../../sim/look';

/*
 * The HDR post stack, in order:
 *
 *   1. The scene renders into a colour target with depth. Prefer half floats and hardware MSAA when supported.
 *   2. Light shafts: a radial blur of the bright, unblocked sky around the sun (half size).
 *   3. Bloom: a 6-level mip chain, 13-tap downsample with a firefly guard, tent upsample.
 *   4. Composite: in-scattering haze from depth, shafts, bloom, lens flare,
 *      exposure, colour grade, ACES tone mapping, sRGB.
 *
 * The scene says what it wants through `scene.userData.look` (a SystemLook) and
 * `scene.userData.sun` ({ pos, radius, color }). A scene without them, like the gate
 * tunnel, gets bloom and tone mapping only.
 */

export interface SunInfo { pos: THREE.Vector3; radius: number; color: THREE.Color }

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const LOG_DEPTH = /* glsl */ `
uniform float logFar;
// Undo three.js's logarithmic depth: returns the view distance along the camera axis.
float viewW(float d){ return exp2(d*logFar) - 1.; }
`;

function rt(w: number, h: number, type: THREE.TextureDataType) {
  return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type,
    depthBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
}

const shaftsMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  uniforms: {
    tColor: { value: null }, tDepth: { value: null }, sunUv: { value: new THREE.Vector2() },
    aspect: { value: 1 }, strength: { value: 0 }, logFar: { value: 1 }, sunW: { value: 0 },
  },
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tColor, tDepth;
    uniform vec2 sunUv; uniform float aspect, strength, sunW;
    ${LOG_DEPTH}
    vec3 source(vec2 uv){
      if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return vec3(0.);
      float w = viewW(texture2D(tDepth, uv).r);
      // Only open sky and the star itself let light through.
      if (w < sunW*.97) return vec3(0.);
      vec3 c = texture2D(tColor, uv).rgb;
      vec2 o = (uv - sunUv)*vec2(aspect, 1.);
      return min(c, vec3(8.))*exp(-dot(o, o)*14.);
    }
    void main(){
      const int N = SHAFT_SAMPLES;
      vec2 step = (vUv - sunUv)/float(N)*.95;
      vec2 uv = vUv;
      float decay = 1.;
      vec3 sum = vec3(0.);
      float jitter = fract(sin(dot(vUv, vec2(12.9898, 78.233)))*43758.5453);
      uv -= step*jitter;
      for (int i = 0; i < N; i++) {
        sum += source(uv)*decay;
        decay *= exp(-1.71 / float(N));
        uv -= step;
      }
      gl_FragColor = vec4(sum/float(N)*strength, 1.);
    }`,
});

const downMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } },
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel; uniform float first;
    vec3 s(vec2 o){ return texture2D(tSrc, vUv + o*texel).rgb; }
    float w(vec3 c){ return first > .5 ? 1./(1. + dot(c, vec3(.2126, .7152, .0722))) : 1.; }
    void main(){
      vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2));
      vec3 d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
      vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
      vec3 j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
      // Karis average on the first step stops single bright pixels from flickering.
      vec3 g0 = (a + b + d + e)*.25, g1 = (b + c + e + f)*.25, g2 = (d + e + g + h)*.25, g3 = (e + f + h + i)*.25, g4 = (j + k + l + m)*.25;
      float w0 = w(g0), w1 = w(g1), w2 = w(g2), w3 = w(g3), w4 = w(g4);
      vec3 o = (g0*w0 + g1*w1 + g2*w2 + g3*w3)*.125 + g4*w4*.5;
      o /= (w0 + w1 + w2 + w3)*.125 + w4*.5;
      gl_FragColor = vec4(max(o, 0.), 1.);
    }`,
});

const upMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  blending: THREE.AdditiveBlending,
  depthTest: false,
  depthWrite: false,
  transparent: true,
  uniforms: { tSrc: { value: null }, texel: { value: new THREE.Vector2() } },
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 texel;
    void main(){
      // At subpixel offset f the [1 2 1] tent covers four texels per
      // axis with weights [1-f, 2-f, 1+f, f]/4. Pair adjacent weights
      // using linear filtering, even when one of the mip sizes is odd.
      vec2 x = vUv/texel - .5;
      vec2 f = fract(x), center = floor(x) + .5;
      vec2 weight = .25 + .5*f;
      vec2 lo = (center - (1.-f)/(4.-4.*weight))*texel;
      vec2 hi = (center + 1. + f/(4.*weight))*texel;
      vec3 a = mix(texture2D(tSrc,lo).rgb, texture2D(tSrc,vec2(hi.x,lo.y)).rgb, weight.x);
      vec3 b = mix(texture2D(tSrc,vec2(lo.x,hi.y)).rgb, texture2D(tSrc,hi).rgb, weight.x);
      gl_FragColor = vec4(mix(a,b,weight.y), 1.);
    }`,
});

const compositeMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  uniforms: {
    tColor: { value: null }, tDepth: { value: null }, tBloom: { value: null }, tShafts: { value: null },
    tAdapt: { value: null }, adaptOn: { value: 0 }, adaptKey: { value: 0.04 },
    tDirt: { value: null }, rush: { value: 0 },
    logFar: { value: 1 }, projInv: { value: new THREE.Matrix4() },
    hasLook: { value: 0 }, sunView: { value: new THREE.Vector3() }, sunUv: { value: new THREE.Vector2() },
    sunOn: { value: 0 }, sunColor: { value: new THREE.Color() },
    hazeColor: { value: new THREE.Color() }, hazeDensity: { value: 0 }, hazeGlow: { value: 0 },
    bloom: { value: 0.05 }, flare: { value: 1 }, aspect: { value: 1 },
    exposure: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, shadows: { value: new THREE.Color(0, 0, 0) },
    saturation: { value: 1 }, contrast: { value: 1 },
  },
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D tColor, tDepth, tBloom, tShafts, tAdapt;
    uniform float adaptOn, adaptKey, rush;
    uniform sampler2D tDirt;
    uniform mat4 projInv;
    uniform float hasLook, sunOn, hazeDensity, hazeGlow, bloom, flare, aspect, exposure, saturation, contrast;
    uniform vec3 sunView, sunColor, hazeColor, tint, shadows;
    uniform vec2 sunUv;
    ${LOG_DEPTH}

    vec3 aces(vec3 x){
      // Stephen Hill's fit of the ACES RRT + ODT.
      const mat3 i = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777);
      const mat3 o = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602);
      x = i*x;
      x = (x*(x + .0245786) - .000090537)/(x*(.983729*x + .4329510) + .238081);
      return clamp(o*x, 0., 1.);
    }
    vec3 toSrgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
    float hg(float mu, float g){ float gg = g*g; return (1. - gg)/(4.*3.14159*pow(1. + gg - 2.*g*mu, 1.5)); }

    // Ghosts and a halo opposite the sun, plus a soft horizontal streak.
    vec3 lensFlare(vec2 uv){
      vec2 c = vec2(.5);
      vec2 axis = c - sunUv;
      vec3 col = vec3(0.);
      for (int i = 0; i < 6; i++) {
        float f = float(i);
        float t = -.4 + f*.42 + .08*sin(f*3.7);
        vec2 p = sunUv + axis*t*2.;
        float r = .015 + .05*fract(f*.618 + .2);
        vec2 d = (uv - p)*vec2(aspect, 1.);
        float disc = smoothstep(r, r*.7, length(d))*.25 + smoothstep(r, r*.92, length(d))*smoothstep(r*.85, r, length(d))*.4;
        vec3 tintG = mix(vec3(.5, .8, 1.), vec3(1., .6, .35), fract(f*.37));
        col += disc*tintG*.045;
      }
      vec2 hd = (uv - (c + axis*.45))*vec2(aspect, 1.);
      float halo = smoothstep(.06, 0., abs(length(hd) - .32));
      col += halo*vec3(.6, .7, 1.)*.035;
      vec2 sd = (uv - sunUv)*vec2(aspect, 1.);
      col += exp(-abs(sd.y)*160.)*exp(-abs(sd.x)*2.5)*vec3(.6, .75, 1.)*.4;
      return col*sunColor;
    }

    void main(){
      vec3 col = texture2D(tColor, vUv).rgb;
      if (rush > .001) {
        // Speed blur: smear toward the edges, strongest at the rim, none in the middle where you aim.
        vec2 dir = (vUv - .5);
        float k = rush*dot(dir, dir)*.35;
        vec3 acc = col;
        for (int i = 1; i < 8; i++) acc += texture2D(tColor, vUv - dir*k*float(i)/7.).rgb;
        col = acc/8.;
      }
      if (hasLook > .5) {
        float w = viewW(texture2D(tDepth, vUv).r);
        vec4 vp = projInv*vec4(vUv*2. - 1., 1., 1.);
        vec3 ray = normalize(vp.xyz/vp.w);
        float dist = min(w/max(-ray.z, 1e-3), 60000.);
        // Haze between the camera and whatever is there: dims it, and scatters sunlight toward us.
        float T = exp(-min(hazeDensity*dist/1000., 1.42));
        float mu = dot(ray, normalize(sunView));
        vec3 inscatter = hazeColor*(.042 + hazeGlow*(hg(mu, .73)*1.7 + hg(mu, .2)*.4))*mix(sunColor, vec3(1.), .22);
        col = col*T + inscatter*(1. - T);
        col += texture2D(tShafts, vUv).rgb*sunColor;
      }
      vec3 glow = texture2D(tBloom, vUv).rgb/6.;
      col = mix(col, glow, bloom);
      // Lens dirt: smudges that only show where bright light blooms across them.
      col += glow*texture2D(tDirt, vUv).r*bloom*2.5;
      vec2 meter = texture2D(tAdapt, vec2(.5)).rg;
      if (hasLook > .5 && sunOn > 0.) col += lensFlare(vUv)*flare*sunOn*meter.g;
      // Eye adaptation, held to a modest range so space still looks dark and suns still dazzle.
      float avg = meter.r;
      float eye = adaptOn > .5 ? clamp(adaptKey/max(avg, 1e-4), .8, 2.6) : 1.;
      col *= exposure*eye*tint;
      col += shadows*(1. - smoothstep(0., .25, dot(col, vec3(.3333))))*.5;
      col = aces(col);
      float l = dot(col, vec3(.2126, .7152, .0722));
      col = max(mix(vec3(l), col, saturation), 0.);
      // Ease contrast into shadow instead of crushing faint gas and starlight.
      vec3 slope = (contrast-1.) * col / (col+.09);
      col = clamp(col + (col-.18)*slope, 0., 1.) + vec3(.001, .0017, .0045);
      gl_FragColor = vec4(toSrgb(col), 1.);
    }`,
});

// Eye adaptation: the log-average brightness of the smallest bloom level, eased over time.
const adaptMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  uniforms: {
    tSrc: { value: null }, tPrev: { value: null }, blend: { value: 1 }, tDepth: { value: null },
    sunUv: { value: new THREE.Vector2() }, logFar: { value: 1 }, sunSize: { value: 0 }, sunW: { value: 0 }, aspect: { value: 1 },
  },
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tSrc, tPrev, tDepth;
    uniform float blend, sunSize, sunW, aspect;
    uniform vec2 sunUv;
    ${LOG_DEPTH}
    void main(){
      float s = 0.;
      for (int x = 0; x < 8; x++) for (int y = 0; y < 8; y++) {
        vec2 uv = (vec2(float(x), float(y)) + .5)/8.;
        // Weight the middle of the screen more, the way a camera meters.
        vec3 c = texture2D(tSrc, uv).rgb;
        s += log(max(dot(c, vec3(.2126, .7152, .0722)), 1e-4));
      }
      float cur = exp(s/64.);
      float prev = texture2D(tPrev, vec2(.5)).r;
      // Sun visibility is identical across the frame. Compute the 25 depth
      // taps here once, instead of for every pixel in the lens pass.
      float vis = 0.;
      if (sunW > 0.) {
        for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
          vec2 q = sunUv + vec2(float(x), float(y))*sunSize*.35/vec2(aspect, 1.);
          bool inside = q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.;
          vis += inside && viewW(texture2D(tDepth, q).r) > sunW*.97 ? 1. : 0.;
        }
      }
      gl_FragColor = vec4(mix(prev, cur, blend), vis/25., 0., 1.);
    }`,
});

const LEVELS = 6;

/** A procedural lens-dirt texture: soft smudges, a few rings and fine specks. */
function lensDirt(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 288;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  let s = 1234567;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  const blob = (x: number, y: number, r: number, a: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 40; i++) blob(rnd() * 512, rnd() * 288, 20 + rnd() * 70, 0.05 + rnd() * 0.12);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 8; i++) {
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    g.arc(rnd() * 512, rnd() * 288, 6 + rnd() * 18, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 300; i++) blob(rnd() * 512, rnd() * 288, 1 + rnd() * 3, 0.2 + rnd() * 0.4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  private hdr!: THREE.WebGLRenderTarget;
  private shafts!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private adapt: THREE.WebGLRenderTarget[];
  private readonly type: THREE.TextureDataType;
  readonly samples: number;
  private adaptFresh = true;
  private dirt = lensDirt();
  private lastLook: unknown = null;
  readonly output: THREE.WebGLRenderTarget;
  private quad = new FullScreenQuad();
  private size = new THREE.Vector2();
  /** Render scale, quality().minScale..1. Drops when frames run slow, creeps back when there is headroom. */
  scale = 1;
  private frameMs = 16;
  private frames = 0;
  private last = 0;
  private failedAt = 2;
  private failedTime = 0;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const floats = supportsHDR(renderer);
    this.type = floats ? THREE.HalfFloatType : THREE.UnsignedByteType;
    // Some mobile drivers advertise 4x for RGBA8 but none for RGBA16F.
    const samples = (format: number): number[] => Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? []);
    const depth = samples(gl.DEPTH_COMPONENT24);
    const supported = samples(floats ? gl.RGBA16F : gl.RGBA8).filter(n => depth.includes(n) && n <= quality().msaa);
    this.samples = Math.max(0, ...supported);
    this.adapt = [rt(1, 1, this.type), rt(1, 1, this.type)];
    shaftsMat.defines.SHAFT_SAMPLES = quality().tier === 'high' ? 48 : quality().tier === 'medium' ? 28 : 16;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.output = rt(1, 1, THREE.UnsignedByteType);
    this.resize();
  }

  releaseGraphics() {
    for (const target of [this.hdr, this.shafts, this.output, ...this.adapt, ...this.mips]) target.dispose();
    for (const pass of [downMat, upMat, shaftsMat, compositeMat, adaptMat]) pass.dispose();
    this.dirt.dispose();
    this.quad.dispose();
    this.adaptFresh = true;
    this.last = 0;
    this.frames = 0;
    this.frameMs = 16;
  }

  resize() {
    const s = this.renderer.getDrawingBufferSize(this.size);
    const w = Math.max(1,Math.floor(s.x * this.scale)), h = Math.max(1,Math.floor(s.y * this.scale));
    if (this.hdr?.width === w && this.hdr.height === h) return;
    this.hdr?.dispose();
    this.shafts?.dispose();
    for (const m of this.mips) m.dispose();
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.hdr = new THREE.WebGLRenderTarget(w, h, { type: this.type, samples: this.samples, depthTexture: depth, colorSpace: this.type === THREE.UnsignedByteType ? THREE.SRGBColorSpace : THREE.NoColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const divisor = quality().tier === 'high' ? 2 : 3;
    this.shafts = rt(Math.floor(w/divisor), Math.floor(h/divisor), this.type);
    this.mips = Array.from({ length: LEVELS }, (_, i) => rt(w >> (i + 1), h >> (i + 1), this.type));
    this.output.setSize(w, h);
  }

  private pass(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  /** The eye's current brightness reading. For tuning in the console. */
  meter(): number {
    const b = this.type === THREE.HalfFloatType ? new Uint16Array(4) : new Uint8Array(4);
    this.renderer.readRenderTargetPixels(this.adapt[0], 0, 0, 1, 1, b);
    return b instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(b[0]) : b[0] / 255;
  }

  /** Watch frame times and step the render scale with some hysteresis. */
  private adaptScale() {
    const now = performance.now();
    const dt = now - this.last;
    this.last = now;
    if (dt <= 0 || dt > 500) return;
    this.frameMs += (dt - this.frameMs) * 0.05;
    if (++this.frames < (this.frameMs > 40 ? 24 : 90)) return;
    this.frames = 0;
    let next = this.scale;
    if (this.frameMs > (quality().tier === 'high' ? 21 : 29) && this.scale > quality().minScale + 1e-3) {
      this.failedAt = this.scale;
      this.failedTime = now;
      next = Math.max(quality().minScale, this.scale - 0.1);
    } else if (this.frameMs < 17.5 && this.scale < 1) {
      // Don't climb back to a scale that was too slow in the last 30 seconds.
      const blocked = this.scale + 0.1 >= this.failedAt - 1e-3 && now - this.failedTime < 30000;
      if (!blocked) next = Math.min(1, this.scale + 0.1);
    }
    if (next !== this.scale) {
      this.scale = Math.round(next * 10) / 10;
      this.resize();
    }
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (scene.userData.menu) this.last = 0;
    else this.adaptScale();
    const r = this.renderer;
    const look = scene.userData.look as SystemLook | undefined;
    const sun = scene.userData.sun as SunInfo | undefined;
    const logFar = Math.log2(camera.far + 1);

    r.setRenderTarget(this.hdr);
    r.render(scene, camera);

    // Where the sun is on screen, and whether it is in front of us at all.
    const sunUv = new THREE.Vector2(-9, -9);
    let sunOn = 0, sunW = 0, sunSize = 0.01;
    const sunView = new THREE.Vector3(0, 0, -1);
    if (look && sun) {
      sunView.copy(sun.pos).applyMatrix4(camera.matrixWorldInverse);
      sunW = -sunView.z;
      const ndc = sun.pos.clone().project(camera);
      if (sunW > 0) {
        sunUv.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5);
        const off = Math.max(0, Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) - 1);
        sunOn = Math.exp(-off * 3);
        sunSize = Math.min(0.2, (sun.radius / sunView.length()) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      }
      const su = shaftsMat.uniforms;
      su.tColor.value = this.hdr.texture;
      su.tDepth.value = this.hdr.depthTexture;
      su.sunUv.value.copy(sunUv);
      su.aspect.value = camera.aspect;
      su.strength.value = look.rays * sunOn * 0.32;
      su.logFar.value = logFar;
      su.sunW.value = sunW;
      if (sunOn > 0.001) this.pass(shaftsMat, this.shafts);
      else { r.setRenderTarget(this.shafts); r.setClearColor(0x000000, 1); r.clear(); }
    }

    // Bloom chain.
    let src: THREE.WebGLRenderTarget = this.hdr;
    for (let i = 0; i < LEVELS; i++) {
      const m = this.mips[i];
      downMat.uniforms.tSrc.value = src.texture;
      downMat.uniforms.texel.value.set(1 / src.width, 1 / src.height);
      downMat.uniforms.first.value = i === 0 ? 1 : 0;
      this.pass(downMat, m);
      src = m;
    }
    // Meter the scene before the upsample adds into the levels. A new look starts fresh, without easing.
    if (look !== this.lastLook) { this.lastLook = look; this.adaptFresh = true; }
    const [prevA, nextA] = this.adapt;
    adaptMat.uniforms.tSrc.value = this.mips[LEVELS - 1].texture;
    adaptMat.uniforms.tPrev.value = prevA.texture;
    adaptMat.uniforms.tDepth.value = this.hdr.depthTexture;
    adaptMat.uniforms.logFar.value = logFar;
    adaptMat.uniforms.sunW.value = sunW;
    adaptMat.uniforms.sunSize.value = sunSize;
    adaptMat.uniforms.sunUv.value.copy(sunUv);
    adaptMat.uniforms.aspect.value = camera.aspect;
    adaptMat.uniforms.blend.value = this.adaptFresh ? 1 : 0.04;
    this.adaptFresh = false;
    this.pass(adaptMat, nextA);
    this.adapt = [nextA, prevA];

    for (let i = LEVELS - 1; i > 0; i--) {
      const from = this.mips[i], to = this.mips[i - 1];
      upMat.uniforms.tSrc.value = from.texture;
      upMat.uniforms.texel.value.set(1 / from.width, 1 / from.height);
      r.autoClear = false;
      this.pass(upMat, to);
      r.autoClear = true;
    }

    const u = compositeMat.uniforms;
    u.tColor.value = this.hdr.texture;
    u.tDepth.value = this.hdr.depthTexture;
    u.tBloom.value = this.mips[0].texture;
    u.tShafts.value = this.shafts.texture;
    u.tAdapt.value = this.adapt[0].texture;
    u.tDirt.value = this.dirt;
    const speed = (scene.userData.camSpeed as number | undefined) ?? 0;
    u.rush.value = scene.userData.calm ? 0 : THREE.MathUtils.smoothstep(speed, 500, 2600) * .6;
    u.adaptOn.value = look ? 1 : 0;
    u.logFar.value = logFar;
    u.projInv.value.copy(camera.projectionMatrixInverse);
    u.aspect.value = camera.aspect;
    u.hasLook.value = look && sun ? 1 : 0;
    if (look && sun) {
      u.sunView.value.copy(sunView);
      u.sunUv.value.copy(sunUv);
      u.sunOn.value = sunOn;
      u.sunColor.value.copy(sun.color);
      u.hazeColor.value.set(look.haze.color);
      u.hazeDensity.value = look.haze.density;
      u.hazeGlow.value = look.haze.glow;
      u.flare.value = look.flare;
      u.bloom.value = 0.12 * look.bloom;
      u.exposure.value = look.exposure * 1.35;
      u.tint.value.set(look.grade.tint);
      u.shadows.value.set(look.grade.shadows);
      u.saturation.value = look.grade.saturation;
      u.contrast.value = look.grade.contrast;
    } else {
      u.bloom.value = 0.15;
      u.exposure.value = 1;
      u.tint.value.setRGB(1, 1, 1);
      u.shadows.value.setRGB(0, 0, 0);
      u.saturation.value = 1;
      u.contrast.value = 1;
    }
    this.pass(compositeMat, this.output);
  }
}
