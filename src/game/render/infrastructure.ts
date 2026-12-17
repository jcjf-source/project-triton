import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Lane } from '../world';
import { fitUV, hullMaterial } from './materials';
import { quality } from './quality';

const turn = Math.PI * 2;

function block(r: number, a: number, z: number, size: [number,number,number]) {
  return new THREE.BoxGeometry(...size).translate(r,0,z).rotateZ(a);
}

function arc(r: number, tube: number, start: number, length: number, z: number, segments: number) {
  return new THREE.TorusGeometry(r,tube,6,segments,length).rotateZ(start).translate(0,0,z);
}

function colour(geo: THREE.BufferGeometry, tint: THREE.Color, intensity: number) {
  const count = geo.attributes.position.count;
  const rgb = new THREE.Float32BufferAttribute(new Float32Array(count*3),3);
  for (let i=0; i<count; i++) rgb.setXYZ(i,tint.r*intensity,tint.g*intensity,tint.b*intensity);
  return geo.setAttribute('color',rgb);
}

/** Split steel arches and timing sensors for the three visible race rings.
 * Lamp colour is per instance so only the leading ring glows amber. */
export function trialFrames() {
  const metal: THREE.BufferGeometry[] = [], lamps: THREE.BufferGeometry[] = [];
  const steel = new THREE.Color('#8da4b8'), ivory = new THREE.Color('#dce2e8');
  for (let i = 0; i < 8; i++) {
    const a = i * turn / 8;
    metal.push(colour(arc(1.119, .031, a + .065, turn / 8 - .13, 0, 10), steel, .63));
    metal.push(colour(arc(1.157, .012, a + .116, turn / 8 - .232, 0, 9), steel, 1));
    metal.push(colour(block(1.124, a, 0, [.142, .184, .19]), steel, .42));
    metal.push(colour(block(1.184, a, 0, [.09, .116, .26]), ivory, 1));
    for (const sign of [-1, 1]) {
      metal.push(colour(block(1.116, a + sign * .098, 0, [.105, .036, .157]), ivory, .89));
      metal.push(colour(block(1.114, a, sign * .124, [.08, .063, .076]), steel, .7));
      lamps.push(block(1.114, a, sign * .165, [.058, .034, .01]));
      lamps.push(arc(1.11, .008, a + .145, turn / 8 - .29, sign * .032, 8));
    }
  }
  const frame = new THREE.InstancedMesh(mergeGeometries(metal),
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .51, roughness: .45, emissive: '#08111d' }), 3);
  const strip = new THREE.InstancedMesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial(), 3);
  // Matrices move to the next three gates on every pass.
  frame.frustumCulled = strip.frustumCulled = false;
  return { frame, strip };
}

/** Eight segmented induction coils and reinforced feet, with red and green
 * position lamps. At most four calls per lane regardless of ring count. */
export function laneRings(lane: Lane): THREE.Group {
  const out = new THREE.Group();
  const { from, dir, length, def } = lane;
  out.position.copy(from);
  out.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),dir);
  const metal = hullMaterial({ color: '#8196a6', seed: 3, bare: true, emissive:'#376b87', emissiveIntensity:.18 });
  const chassis: THREE.BufferGeometry[] = [fitUV(arc(61,3.7,0,turn,0,48),10)];
  const inlays: THREE.BufferGeometry[] = [];
  const blue = new THREE.Color('#53c9ff');
  for (let i=0; i<8; i++) {
    const a = turn*i/8;
    chassis.push(fitUV(block(62,a,0,[12,7,15]),10));
    if (i%2 === 0) {
      chassis.push(fitUV(block(69,a,0,[5,12,22]),10));
      for (const z of [-10,10]) chassis.push(fitUV(block(63,a,z,[10,4,3]),10));
    }
    const c = new THREE.Color(i === 0 ? '#ff6048' : i === 4 ? '#3effb9' : '#ffd9a1');
    inlays.push(colour(block(61,a,0,[4,4,16]),c,3.1));
    inlays.push(colour(arc(56.9,.92,a+.062,turn/8-.124,0,6),blue,1.5));
    for (const z of [-3.6,3.6]) inlays.push(colour(arc(60,.75,a+.12,.15,z,3),blue,2.2));
  }
  // The hub and lit bands each use a single shared mesh down the line.
  const instance = (geometry: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(geometry,mat,def.rings);
    mesh.userData.noShadow = true;
    out.add(mesh);
    return mesh;
  };
  const hub = instance(mergeGeometries(chassis),metal);
  const bands = instance(mergeGeometries(inlays),new THREE.MeshBasicMaterial({vertexColors:true}));
  // Beyond a few km the details are subpixel. These inexpensive hoops stay
  // luminous and preserve the direction of the highway in the distance.
  const far = instance(new THREE.RingGeometry(56,66,32), new THREE.MeshBasicMaterial({
    side:THREE.DoubleSide, color: new THREE.Color(.08,.27,.44),
  }));
  const step = length / (def.rings-1);
  const radius = { low:4200, medium:6400, high:8900 }[quality().tier];
  const point = new THREE.Vector3(), matrix = new THREE.Matrix4();
  let first = -1, last = -1;
  out.userData.update = (_time: number, cam: THREE.Vector3) => {
    // Intersect the straight line of rings with the camera's detail sphere.
    // Only rebuild the buffers when a ring enters or leaves that sphere.
    const along = point.copy(cam).sub(from).dot(dir);
    const half = radius * radius - point.addScaledVector(dir,-along).lengthSq();
    const reach = Math.sqrt(Math.max(0,half));
    let start = Math.max(0,Math.ceil((along-reach)/step));
    let end = Math.min(def.rings-1,Math.floor((along+reach)/step));
    if (half <= 0 || start > end) { start = 0; end = -1; }
    if (first === start && last === end) return;
    first = start; last = end;
    let nearCount = 0, farCount = 0;
    for (let i=0; i<def.rings; i++) {
      matrix.makeTranslation(0,0,i*step);
      if (i >= first && i <= last) {
        hub.setMatrixAt(nearCount, matrix);
        bands.setMatrixAt(nearCount++, matrix);
      } else far.setMatrixAt(farCount++,matrix);
    }
    for (const mesh of [hub,bands,far]) {
      mesh.count = mesh === far ? farCount : nearCount;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.visible) mesh.computeBoundingSphere();
    }
  };

  // A point sprite for each lamp replaces two separate quads per hoop.
  const g = new THREE.BufferGeometry();
  const p: number[] = [], c: number[] = [];
  for (let i=0; i<def.rings; i++) for (const s of [-1,1]) {
    p.push(s*61,0,length*i/(def.rings-1));
    c.push(...(s<0 ? [.06,1,.52] : [1,.1,.04]));
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  const lamps = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors:true,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 tint;
      void main(){
        vec4 at = modelViewMatrix*vec4(position,1.);
        tint = color*(1.-smoothstep(6000.,14000.,-at.z));
        gl_Position = projectionMatrix*at;
        gl_PointSize = clamp(18000./max(1.,-at.z),3.,52.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 tint;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p = gl_PointCoord-.5;
        float r2 = dot(p,p);
        gl_FragColor=vec4(tint*(exp(-22.*r2)+2.*exp(-175.*r2)),1.);
      }`,
  });
  out.add(new THREE.Points(g,lamps));
  return out;
}

/** A gate has two runs of steel conduits, ceramic coil casings and amber
 * safety marks. The saturated inner lights follow the gate's condition. */
export function gateHousing(g: THREE.Group, steel: THREE.Material, field: THREE.Material) {
  const ceramic = hullMaterial({ color:'#ced4cf',seed:2 });
  const warning = new THREE.MeshBasicMaterial({color:new THREE.Color(2.3,.63,.12)});
  const inset = hullMaterial({color:'#273743',seed:1,bare:true});
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => g.add(new THREE.Mesh(fitUV(geo,22),mat));
  add(arc(234,20,0,turn,0,96),steel);
  add(arc(204,3.4,0,turn,0,96),field);
  for (const z of [-21,21]) add(arc(245,4,0,turn,z,80),inset);
  for (let i=0; i<12; i++) {
    const a = turn*i/12;
    const major = i%2 === 0;
    add(block(major?259:243,a,0,major?[91,35,94]:[60,24,63]),inset);
    add(block(major?283:258,a,0,major?[38,43,71]:[28,26,54]),steel);
    for (const sign of [-1,1]) {
      add(block(237,a,sign*(major?47:32),[52,27,8]),ceramic);
      add(block(major?289:263,a,sign*(major?37:29),[10,26,4]),warning);
      add(arc(226,4.6,a+.085,.35,sign*19,8),ceramic);
      add(arc(213,1.8,a+.103,.31,sign*12,8),field);
      for (let k=0; k<3; k++) add(block(245,a+.109+.03*k,sign*25,[14,4,4]),steel);
    }
    add(block(207,a,0,[13,12,54]),field);
  }
}
