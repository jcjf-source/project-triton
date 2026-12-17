import * as THREE from 'three';
import { joinPlates } from './render/assembly';

type Point = [number, number];
type Material = THREE.Material;

/** Build the canopy in planes between 1.15 and 2.8 metres from the eye.
 * The frame follows the view, with a small head displacement under thrust.
 * Outer armour catches the local sun, while the instrument lights are unlit. */
export class Cockpit {
  readonly frame = new THREE.Group();
  private caution = new THREE.MeshBasicMaterial({ color: 0xff9b48 });
  private guidance = new THREE.MeshBasicMaterial({ color: 0x92e8ff });

  constructor() {
    const metal = (color: string, sheen = .6) => new THREE.MeshStandardMaterial({
      color, roughness: .56, metalness: sheen, emissive: new THREE.Color(color).multiplyScalar(.19),
    });
    const black = metal('#0a101b', .2), bevel = metal('#55677e'), frame = metal('#243145');
    const inset = metal('#151e2b'), rubber = metal('#070e16', .05), copper = metal('#ad572c', .4);
    const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(.12, 1.1, 1.5) });
    const dim = new THREE.MeshBasicMaterial({ color: '#386480' });

    // Each point is a projection on the design plane. Extrude away from the eye.
    const slab = (m: Material, d: number, points: Point[], thickness = .035, radius = 1) => {
      const k = d / 450;
      const shape = new THREE.Shape(points.map(([x,y]) => new THREE.Vector2((x - 800) * k, (450 - y) * k)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelSize: radius*k,
        bevelThickness: radius*k, bevelSegments: 1, bevelEnabled: radius > 0 });
      geo.translate(0,0,-d-thickness);
      this.frame.add(new THREE.Mesh(geo, m));
    };
    const dash = (m: Material, d: number, x: number, y: number, w: number, h: number) =>
      slab(m,d,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],.008,0);
    for (const sign of [-1,1]) {
      const x = (v: number) => sign < 0 ? v : 1600 - v;
      const panel = (m: Material, d: number, p: Point[], edge = 1) =>
        slab(m,d,p.map(([a,b]) => [x(a),b]),.038,edge);
      // The inner lip runs across the windscreen and down into the coaming.
      panel(bevel, 2.72, [[-60,-60],[512,-60],[448,16],[196,29],[62,142],[74,390],[151,670],[224,760],[-60,900]], 2);
      panel(black, 2.57, [[-60,-60],[505,-60],[445,9],[195,24],[55,135],[69,390],[145,673],[212,760],[-60,906]]);
      panel(frame, 2.35, [[-60,-60],[258,-60],[175,18],[39,132],[52,390],[126,666],[197,774],[-60,900]], 3);
      panel(inset, 2.06, [[-42,-60],[195,-60],[1,111],[10,395],[83,669],[161,784],[-45,902]]);
      panel(copper, 2.22, [[28,419],[35,419],[92,630],[85,630]]);
      panel(bevel, 2.13, [[25,85],[34,79],[44,377],[36,393],[31,381]]);
      panel(rubber, 2.0, [[-20,222],[17,212],[28,457],[-20,463]]);
      for (let i = 0; i < 9; i++) {
        const y = 495 + i * 13;
        panel(black, 1.96, [[14+i*3,y],[35+i*3,y-5],[37+i*3,y+2],[16+i*3,y+7]]);
      }
      for (let i = 0; i < 4; i++) {
        const a = 80 + i * 26, b = 79 - i*21;
        panel(i === 0 ? this.caution : dim, 2.04, [[a,b],[a+20,b-16],[a+23,b-13],[a+3,b+3]],0);
      }
      // Sloped console, rubber sun shade, clamps and vents.
      panel(frame, 1.96, [[-65,650],[155,712],[422,751],[490,799],[805,869],[805,968],[-65,968]],3);
      panel(bevel, 1.84, [[-50,650],[173,716],[396,749],[460,792],[358,772],[169,745],[-50,685]]);
      panel(black, 1.77, [[-58,649],[154,715],[382,749],[455,805],[803,863],[803,971],[-58,971]]);
      panel(inset, 1.62, [[-66,692],[195,748],[320,792],[365,963],[-65,964]],3);
      panel(rubber, 1.53, [[-63,717],[186,762],[298,801],[340,964],[-63,967]]);
      panel(dim, 1.6, [[192,729],[358,753],[363,757],[194,733]],0);
      for (let i=0; i<12; i++) {
        const a = 206 + i*12, y = 718 + 1.73*i;
        panel(black,1.74,[[a,y],[a+6,y+1],[a+15,y+10],[a+9,y+9]],0);
      }
      panel(bevel,1.48,[[304,773],[410,788],[477,872],[455,934],[360,933]],2);
      panel(inset,1.44,[[310,779],[407,793],[471,872],[450,936],[366,932]]);
      for (let i=0; i<6; i++) {
        const y = 803+i*14, a = 334+i*5;
        panel(i < 2 ? this.guidance : dim,1.38,[[a,y],[a+16,y],[a+18,y+4],[a+2,y+4]],0);
        panel(black,1.39,[[a+25,y-1],[a+61,y-1],[a+64,y+5],[a+28,y+5]],0);
      }
      for (const [a,b] of [[37,183],[43,340],[68,506],[97,612],[178,732],[329,790]]) {
        const geo = new THREE.CylinderGeometry(.015,.015,.012,8);
        geo.rotateX(Math.PI/2);
        geo.translate((x(a)-800)*.003, (450-b)*.003, -1.35);
        this.frame.add(new THREE.Mesh(geo,bevel));
      }
    }

    slab(bevel,1.32,[[381,972],[440,816],[509,747],[1091,747],[1160,816],[1219,972]],.045,3);
    slab(inset,1.28,[[392,972],[450,821],[513,753],[1087,753],[1150,821],[1208,972]],.035,2);
    slab(rubber,1.23,[[451,971],[484,828],[536,769],[1064,769],[1116,828],[1149,971]]);
    dash(dim,1.21,556,763,488,2);
    for (const start of [512,1034]) {
      for (let i=0;i<3;i++) dash(i === 0 ? this.caution : light,1.19,start+i*20,760,14,5);
    }
    dash(this.guidance,1.18,775,759,50,3);
    joinPlates(this.frame);
    for (const part of this.frame.children) part.userData.noShadow = true;
  }

  align(cam: THREE.PerspectiveCamera, ang: THREE.Vector3, damaged: boolean, auto: boolean, calm: boolean) {
    const scale = Math.tan(THREE.MathUtils.degToRad(cam.fov*.5));
    this.frame.quaternion.copy(cam.quaternion);
    this.frame.position.copy(cam.position);
    if (!calm) {
      this.frame.translateX(THREE.MathUtils.clamp(ang.y * .018, -.03,.03) * Math.min(1, cam.aspect));
      this.frame.translateY(THREE.MathUtils.clamp(ang.x * .016, -.03,.03));
      this.frame.rotateZ(ang.z * .005);
    }
    this.frame.scale.set(scale * cam.aspect * 9/16, scale, 1);
    this.caution.color.set(damaged ? '#ff3520' : '#ff9b48').multiplyScalar(1.45);
    this.guidance.color.set(auto ? '#61ffc1' : '#92e8ff').multiplyScalar(1.3);
  }
}
