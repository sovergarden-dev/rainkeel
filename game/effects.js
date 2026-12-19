import * as T from './vendor/three.module.min.js';
import { RAD, clamp, terrain } from './state.js';
import { parcelPosition } from './water.js';

const fract = x => x - Math.floor(x);
const noise = i => fract(Math.sin(i * 73.17 + 19.8) * 4102.39);
function pool(scene, geo, size, material) {
  const mesh=new T.InstancedMesh(geo,material,size);
  const obj=new T.Object3D(),color=new T.Color();mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);
  return {clear(){mesh.count=0;},put(x,y,n,w,h,d,angle,shade,lean=0){
    if(mesh.count===size)return;
    obj.position.set(x,y,-n);obj.rotation.set(lean,angle,0);obj.scale.set(w,h,d);obj.updateMatrix();
    mesh.setMatrixAt(mesh.count,obj.matrix);mesh.setColorAt(mesh.count++,color.set(shade));
  },flush(){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}};
}
const flat = color => new T.MeshBasicMaterial({color});
const matte = () => new T.MeshStandardMaterial({color:0xffffff,flatShading:true,roughness:1});
export function createEffects(scene) {
  const flames=pool(scene,new T.ConeGeometry(1,2,7),1300,flat(0xffffff));
  const smokeMat=matte();smokeMat.transparent=true;smokeMat.opacity=.48;smokeMat.depthWrite=false;
  const smoke=pool(scene,new T.IcosahedronGeometry(1,1),580,smokeMat);
  const earth=pool(scene,new T.CylinderGeometry(1,1,.12,10),170,matte());
  const foam=pool(scene,new T.IcosahedronGeometry(1,0),780,flat(0xffffff));
  const spray=pool(scene,new T.BoxGeometry(1,1,1),200,flat(0xffffff));
  const guide=pool(scene,new T.BoxGeometry(1,1,1),8,flat(0xffffff));
  const sides=7,maxRows=1200;
  const vertices=new Float32Array(maxRows*sides*3),faceColors=new Float32Array(maxRows*sides*3),faces=[];
  const c=new T.Color();
  for(let i=0;i<maxRows;i++)for(let j=0;j<sides;j++){
    c.set([0x168da1,0x7fe5e4,0xe1ffff,0x54dadd,0x1ca3b9,0x45d4d9,0xd4fffa][j]).toArray(faceColors,(i*sides+j)*3);
    if(i){const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;faces.push(a,b,a+sides,b,b+sides,a+sides);}
  }
  const ribbonGeo=new T.BufferGeometry();
  ribbonGeo.setAttribute('position',new T.BufferAttribute(vertices,3));ribbonGeo.setAttribute('color',new T.BufferAttribute(faceColors,3));ribbonGeo.setIndex(faces);ribbonGeo.setDrawRange(0,0);
  const ribbon=new T.Mesh(ribbonGeo,[new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})]);ribbon.frustumCulled=false;scene.add(ribbon);
  const shadowMat=new T.MeshBasicMaterial({color:0x183b40,opacity:.28,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  const shadow=new T.Group();scene.add(shadow);
  for(const [w,d,z] of [[24,3,0],[2.9,16,0],[8,1.5,7]]) {
    const piece=new T.Mesh(new T.PlaneGeometry(w,d),shadowMat);piece.rotation.x=-Math.PI/2;piece.position.z=z;shadow.add(piece);
  }
  return function draw(s){
    for(const p of [flames,smoke,earth,foam,spray,guide])p.clear();
    if(s.mission==='FIRE RUN')s.fronts.forEach((front,fi)=>{
      const h=front.heading*RAD;
      for(let cell=0;cell<3;cell++){
        const heat=clamp(1-front.cells[cell]/200,0,1);
        for(let j=0;j<22;j++){
          const id=fi*90+cell*22+j;
          const along=cell*24+1+noise(id+2)*22,across=(noise(id+108)-.5)*18;
          const x=front.x+along*Math.sin(h)+across*Math.cos(h),n=front.n+along*Math.cos(h)-across*Math.sin(h),g=terrain(x,n);
          if(j<12)earth.put(x,g+.08,n,3+noise(id)*3,1,2.5+noise(id+1)*3,noise(id)*6,heat>.8?0x71523b:0x334640);
          if(j%4===0){
            const treeH=(2.3+noise(id+39)*1.5);
            flames.put(x,g+treeH,n,.23,treeH,.26,0,0x3d3730,.08);
            flames.put(x,g+treeH*1.35,n,1.35,treeH*.71,1.38,noise(id)*4,heat>.75?0x476044:0x424e41);
            flames.put(x,g+treeH*1.89,n,.89,treeH*.56,.81,noise(id)*4,heat>.75?0x536c47:0x485448);
          }
          if(heat>1e-7){
            const flicker=.83+.17*Math.sin(s.time*9+id*.7),height=(2.1+noise(id+24)*2.6)*flicker*(.45+.55*heat);
            flames.put(x,g+height*.74,n,2.25,height*.88,1.9,noise(id)*5,0xe04b24,.25);
            flames.put(x-.55,g+height*.54,n-.72,1.68,height*.65,1.48,noise(id)*5,0xff9221,-.13);
            flames.put(x-.85,g+height*.35,n-1.10,1.1,height*.44,1.12,0,0xffdb65,.12);
            if(j%4===0){const t=fract(s.time*.23+noise(id)),r=.68+t*1.8;smoke.put(x+4.4*t,g+3.2+t*8,n+3.4*t,r,r*1.32,r,noise(id)*5,t<.6?0x82796d:0xa7a396);}
          }
        }
      }
    });
    const parcels=s.parcels;
    let rows=0;
    for(let i=0;i<parcels.length && rows<maxRows;i++){
      const p=parcels[i],q=parcelPosition(p,p.age),h=Math.atan2(p.vx,p.vn);
      const width=.55+Math.min(p.age,1.7)*1.2;
      for(let j=0;j<sides;j++){
        const theta=j/sides*2*Math.PI,side=Math.cos(theta)*width*(.92+noise(i+j)*.22),thick=Math.sin(theta)*width*.44;
        const off=(rows*sides+j)*3;
        vertices[off]=q.x+side*Math.cos(h)+thick*Math.sin(h);vertices[off+1]=q.y+thick*.48;vertices[off+2]=-q.n+side*Math.sin(h)-thick*Math.cos(h);
      }
      if(i%3===0&&p.age>.13)foam.put(q.x+Math.cos(h)*width*1.24,q.y+.12,q.n-Math.sin(h)*width*1.24,.17,.27,.16,i,0xd0fffc);
      rows++;
    }
    ribbonGeo.attributes.position.needsUpdate=true;ribbonGeo.setDrawRange(0,Math.max(0,rows-1)*sides*6);
    ribbonGeo.clearGroups();
    let begin=0;
    for(let i=1;i<=rows;i++){
      if(i<rows && parcels[i].tick===parcels[i-1].tick+1)continue;
      if(i-begin>1)ribbonGeo.addGroup(begin*sides*6,(i-begin-1)*sides*6,0);
      begin=i;
    }
    for(const p of s.splashes){
      const t=(s.tick-p.tick)/42;
      for(let j=0;j<4;j++){
        const a=noise(p.tick*4+j)*Math.PI*2,r=(.5+noise(p.tick+j)*3.8)*t;
        const size=(1-t)*(.52+noise(j+p.tick*.3)*.72);
        foam.put(p.x+Math.cos(a)*r,p.y+.2+Math.sin(t*Math.PI)*(p.hit?2.8:1.8),p.n+Math.sin(a)*r,size,size*1.4,size,a,p.hit?0xe2f1de:0xdbfff8);
      }
    }
    const h=s.heading*RAD,ground=terrain(s.x,s.n);
    if(s.skim){
      for(let i=0;i<26;i++)for(const side of [-1,1]){
        const t=i/26,along=-3-t*45,lateral=side*(1.35+t*12.8),w=1+t*.7;
        const x=s.x+Math.sin(h)*along+Math.cos(h)*lateral,n=s.n+Math.cos(h)*along-Math.sin(h)*lateral;
        spray.put(x,.13+noise(i)*.04,n,w,.10,2.7,-h+side*.27,i%4?0xa7e0df:0xf2fff5);
        if(i<13)foam.put(x,.22+(1-t)*.35,n,.42,.34,.9,h,0xdbfff4);
      }
    }
    if(s.touchdown && s.tick-s.touchdown.tick<38)for(let i=0;i<10;i++){
      const dt=(s.tick-s.touchdown.tick)/60,t=dt+i*.018,r=.20+t*.9;
      smoke.put(s.touchdown.x+i*.4,4.3+t*1.5,s.touchdown.n+(i%2?2.8:-2.8),r*1.8,r,r,i,0xd1cbc2);
    }
    if(s.prediction && s.water>0 && !s.skim && !s.onRunway){
      const p=s.prediction.impact;
      for(const side of [-1,1]){guide.put(p.x+side*3.3,p.y+.16,p.n,.34,.09,2.5,0,0xe1ffdc);guide.put(p.x+side*2.8,p.y+.16,p.n+1.2,1.35,.09,.32,0,0xe1ffdc);}
    }
    shadow.rotation.y=-h;const lift=Math.max(0,s.y-ground);shadow.position.set(s.x+lift*.30,ground+.21,-s.n+lift*.12);shadowMat.opacity=clamp(.36-lift*.005,.04,.36);
    for(const p of [flames,smoke,earth,foam,spray,guide])p.flush();
  };
}
