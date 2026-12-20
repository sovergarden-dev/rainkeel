import * as T from './vendor/three.module.min.js';
import { RAD } from './state.js';

export const paint = color => new T.MeshStandardMaterial({ color, roughness: 0.54, metalness: 0.15, flatShading: true });
export function part(parent, geo, material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, material);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}
export function block(parent, material, x, y, z, w, h, d) {
  return part(parent, new T.BoxGeometry(w, h, d), material, x, y, z);
}
function joint(parent, x, y, z) {
  const obj = new T.Group(); parent.add(obj); obj.position.set(x, y, z); return obj;
}
function loft(parent, sections, faceMaterials, materials) {
  const points = [], slots = [];
  for (let i = 1; i < sections.length; i++) {
    const ring = sections[i], last = sections[i - 1];
    for (let j = 0; j < ring.length; j++) {
      const k = (j + 1) % ring.length;
      points.push(...last[j], ...last[k], ...ring[j], ...last[k], ...ring[k], ...ring[j]);
      slots.push(faceMaterials[j]);
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  slots.forEach((m, i) => geom.addGroup(i * 6, 6, m));
  geom.computeVertexNormals();
  for (const m of materials) m.side = T.DoubleSide;
  return part(parent, geom, materials);
}
function spindle(parent, mat, x, y, z, w, h, d) {
  const m = part(parent, new T.SphereGeometry(1, 12, 8), mat, x, y, z);
  m.scale.set(w, h, d); return m;
}

export function makeAircraft(scene) {
  const root = joint(scene, 0, 0, 0);
  root.rotation.order = 'YXZ';
  const gold = paint(0xf8ae1e), yellow = paint(0xffca46), cream = paint(0xfff1c5);
  const teal = paint(0x165253), dark = paint(0x183237), glass = paint(0x70b8bb), rubber = paint(0x20272c);
  const material = [teal, gold, yellow, cream, dark];
  const hull = [[-7.9, 0.09, 1.6, 2.2], [-6.7, 1.0, 0.65, 2.6], [-4.5, 1.52, 0.15, 3.0], [-1.0, 1.72, 0, 3.25], [2.4, 1.6, 0.25, 3.15], [5.5, 1.15, 1.3, 3.1], [9.5, 0.22, 2.6, 3.25], [10.1, 0.04, 2.9, 3.2]];
  loft(root, hull.map(([z,w,k,t]) => [[0,k,z],[w,k+0.65,z],[w,t-0.62,z],[w*0.63,t,z],[-w*0.63,t,z],[-w,t-0.62,z],[-w,k+0.65,z]]), [0,1,2,2,2,1,0], material);
  loft(root, [[-6.7,.42,2.47],[-5.5,1.12,3.42],[-3.5,1.32,3.72],[-2.8,1.12,3.36]].map(([z,w,t]) => [[-w,2.46,z],[-w*.72,t,z],[w*.72,t,z],[w,2.46,z]]), [0,1,0,0], [glass,teal]);
  for (const z of [-5.45,-4.15,-3.45]) block(root, teal, 0, 3.18, z, 2.16, .11, .12);
  for (const side of [-1,1]) {
    for (const z of [-2.2,-1.05,0.12,1.3]) block(root, glass, side*1.66, 2.35, z, .08,.58,.73);
    block(root, cream, side*1.62, 1.43, -.15, .09,.22,6.8);
  }
  const props = [], ailerons = [], floats = [], wheels = [], doors = [];
  for (const side of [-1,1]) {
    const wingCross = (x, front, tail, y) => [[x,y,front],[x,y+.23,front+.38],[x,y+.19,tail-.6],[x,y+.025,tail],[x,y-.12,front+.5]];
    loft(root, [[0,-2.4,1.9,3.65],[3.6,-2.4,1.9,3.67],[9.9,-2.05,1.54,3.85],[12.25,-1.75,1.26,3.98],[13,-1.48,.86,4.0]].map(([x,f,t,y])=>wingCross(side*x,f,t,y)), [0,1,1,0,0],[teal,yellow]);
    const stripe = block(root, cream, side*9.25,4.038,-.1,.66,.075,3.34); stripe.rotation.z=side*.027;
    block(root, teal, side*10.15,4.065,-.09,.34,.08,3.22);
    const tip=block(root,gold,side*12.46,4.15,-.25,.58,.08,2.37);tip.rotation.y=side*.09;
    const flap = joint(root,side*8.1,3.96,1.27); block(flap,gold,0,0,.26,6.0,.16,.56); ailerons.push(flap);
    const engine = spindle(root, gold, side*4.6,3.94,-1.63,1.02,1.02,2.38);
    const cowl = part(root,new T.CylinderGeometry(.9,.99,.58,16),teal,engine.position.x,3.94,-3.35); cowl.rotation.x=Math.PI/2;
    for(const z of [-2.98,-2.77,-2.56]){
      const seam=part(root,new T.TorusGeometry(.95,.045,5,20),dark,side*4.6,3.94,z);seam.scale.setScalar(1-(z+2.56)*.15);
    }
    const exhaust=part(root,new T.CylinderGeometry(.21,.27,.88,9),dark,side*5.43,3.72,-.85);exhaust.rotation.x=1.32;
    const prop = joint(root,side*4.6,3.94,-3.82); props.push(prop);
    part(prop,new T.CircleGeometry(1.82,28),new T.MeshBasicMaterial({color:0x2c4748,side:T.DoubleSide,transparent:true,opacity:.13,depthWrite:false}));
    spindle(prop,cream,0,0,-.12,.42,.42,.55);
    for (let i=0;i<3;i++) {
      const blade=joint(prop,0,0,0); blade.rotation.z=i*2*Math.PI/3;
      const paddle=block(blade,dark,.085,1.0,0,.27,1.48,.13); paddle.rotation.z=-.11;
      block(blade,cream,.15,1.67,0,.27,.31,.14);
    }
    block(root,teal,side*10.95,2.32,.08,.21,2.9,.32);
    const brace=block(root,cream,side*10.40,2.51,.17,.12,2.72,.16);brace.rotation.z=side*.38;
    spindle(root,teal,side*10.95,1.03,-.05,.57,.55,2.14);
    spindle(root,gold,side*10.95,1.24,-.12,.61,.4,2.08);
    const lamp=spindle(root,new T.MeshBasicMaterial({color:side<0?0xff3933:0x48ff9d}),side*12.86,4.0,-.29,.18,.15,.23); floats.push(lamp);
    const door=joint(root,side*.88,.67,.78); block(door,dark,-side*.44,0,0,.9,.14,2.15); doors.push(door);
    const leg=joint(root,side*2.8,1.35,1.6); block(leg,cream,0,-.95,0,.15,1.95,.18);
    const tire=part(leg,new T.CylinderGeometry(.53,.53,.35,16),rubber,0,-2.02,0); tire.rotation.z=Math.PI/2; wheels.push(leg);
    const hub=part(tire,new T.CylinderGeometry(.26,.26,.38,12),cream);block(hub,teal,.07,0,.04,.09,.4,.3);
    block(leg,teal,0,-.48,0,.25,.87,.29);
  }
  const noseLeg=joint(root,0,1.35,-4.3); block(noseLeg,cream,0,-.95,0,.16,1.95,.16);
  const noseWheel=part(noseLeg,new T.CylinderGeometry(.43,.43,.34,14),rubber,0,-2.1,0); noseWheel.rotation.z=Math.PI/2; wheels.push(noseLeg);
  const tailShape=new T.Shape(); tailShape.moveTo(1.6,2.8);tailShape.lineTo(6.1,5.4);tailShape.lineTo(7.3,8.35);tailShape.lineTo(9.0,8.55);tailShape.lineTo(9.7,3.1);tailShape.closePath();
  const fin=part(root,new T.ExtrudeGeometry(tailShape,{depth:.36,bevelEnabled:false}),gold,.18,0,0);fin.rotation.y=-Math.PI/2;
  const rudder=joint(root,0,4.9,8.82);block(rudder,teal,0,.63,.23,.39,4.9,.61);
  for (const side of [-1,1]) {
    block(root,cream,side*.205,6.98,8.15,.05,.43,2.28);
    block(root,teal,side*.21,6.49,8.12,.06,.23,2.46);
    const stab=block(root,yellow,side*2.55,5.23,7.24,5.1,.21,1.8);stab.rotation.y=-side*.11;
  }
  const elevator=joint(root,0,5.23,8.18);block(elevator,teal,0,0,.19,9.7,.16,.49);
  const scoop=joint(root,0,.62,2.37);block(scoop,teal,0,-.45,.2,.63,.96,.57);
  return { root, update(s, pose) {
    root.position.set(pose.x,pose.y,-pose.n); root.rotation.set(pose.pitch*RAD,-pose.heading*RAD,-pose.bank*RAD,'YXZ');
    props.forEach(p=>p.rotation.z=s.propTurn);
    ailerons.forEach((a,i)=>a.rotation.x=(i?1:-1)*s.bank*RAD*.42);
    elevator.rotation.x=s.pitch*RAD*.8;rudder.rotation.y=s.bank*RAD*.22;
    doors.forEach((d,i)=>d.rotation.z=(i?-1:1)*(s.dropOpen?1.15:0));
    wheels.forEach(w=>{w.visible=s.gear>.06;w.rotation.x=(1-s.gear)*1.5;w.position.y=1.35+(s.onRunway?.11:0);w.children[1].rotation.x=s.wheelTurn;});
    scoop.rotation.x=(1-s.scoop)*1.45;
  }};
}
