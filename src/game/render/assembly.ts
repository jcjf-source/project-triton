import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { quality } from './quality';

/** A traffic contact only a few pixels wide needs its silhouette and exhaust,
 * not individual floodlights, guns, windows and engine bells. */
export function distantContact(ship: THREE.Group, radius: number, hostile: boolean) {
  const close = new THREE.Group();
  close.add(...ship.children.slice());
  const freighter = radius > 10;
  const geo = new THREE.IcosahedronGeometry(1,0);
  geo.scale(freighter ? 5 : 4.6, freighter ? 2.5 : 1.25, freighter ? 14 : 6);
  const hull = new THREE.Color(hostile ? '#8c5b57' : '#9caabb');
  const engine = new THREE.Color(hostile ? '#ff864a' : '#ffdba5').multiplyScalar(2.4);
  const pos = geo.attributes.position;
  const colors = new THREE.Float32BufferAttribute(new Float32Array(pos.count*3),3);
  for (let i = 0; i < pos.count; i++) {
    const tint = pos.getZ(i) > (freighter ? 10 : 4.7) ? engine : hull;
    colors.setXYZ(i,tint.r,tint.g,tint.b);
  }
  geo.setAttribute('color',colors);
  const far = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({vertexColors:true}));
  far.userData.noShadow = true;
  const distance = radius * (quality().tier === 'low' ? 155 : 240);
  ship.add(new THREE.LOD().addLevel(close,0).addLevel(far,distance,.1));
}

/** Batch rigid parts in their parent's space. Only parts built for this group
 * are eligible. Moving parts, lights and subassemblies keep their transforms. */
export function joinPlates(root: THREE.Group): void {
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of root.children) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh || Array.isArray(child.material) ||
      child.material.transparent || child.geometry.userData.shared) continue;
    const list = batches.get(child.material) ?? [];
    list.push(child);
    batches.set(child.material, list);
  }
  for (const [material, list] of batches) {
    if (list.length < 2) continue;
    const indexed = list.every(m => !!m.geometry.index);
    const parts = list.map(m => {
      m.updateMatrix();
      const g = !indexed && m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      return g.applyMatrix4(m.matrix);
    });
    const geometry = mergeGeometries(parts);
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    for (const m of list) {
      root.remove(m);
      m.geometry.dispose();
    }
    root.add(mesh);
  }
}

/** A bevelled plate in the ship's XZ plane, measured in metres. */
export function plateShape(points: [number, number][], thickness: number, bevel = .035): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(-Math.PI / 2);
  // The default UVs of an extrusion are in world units. Scale before fitUV.
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 6, uv.getY(i) / 6);
  return geo;
}
