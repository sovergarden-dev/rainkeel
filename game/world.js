import * as T from './vendor/three.module.min.js';
import { DAM, FRONTS, RAD, clamp, coastDistance, lakeExtent, terrain } from './state.js';
import { block, paint, part } from './aircraft.js';

function seedRandom(seed) {
  return () => { seed = (Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296; };
}
const basic = color => new T.MeshBasicMaterial({color});
function beam(parent, material, a, b, width) {
  const direction=new T.Vector3().subVectors(b,a);
  const m=part(parent,new T.BoxGeometry(width,width,direction.length()),material);
  m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),direction.normalize());
  return m;
}
function instances(scene,geometry,material,items) {
  const mesh = new T.InstancedMesh(geometry,material,items.length);
  const p=new T.Object3D();
  items.forEach(([x,y,z,w,h,d,angle,color],i)=>{
    p.position.set(x,y,z);p.scale.set(w,h,d);p.rotation.set(0,angle,0);p.updateMatrix();
    mesh.setMatrixAt(i,p.matrix);if(color!==undefined)mesh.setColorAt(i,new T.Color(color));
  });
  scene.add(mesh); return mesh;
}
function ring(scene,x,y,n,r,h) {
  const group=new T.Group();scene.add(group);group.position.set(x,y,-n);group.rotation.y=-h*RAD;
  part(group,new T.TorusGeometry(r,.85,6,64),basic(0x186665));
  for(let i=0;i<8;i++) {
    const arc=part(group,new T.TorusGeometry(r,.64,6,10,.60),basic(i%2?0xffedb1:0x87fff0),0,0,.46);arc.rotation.z=i*Math.PI/4;
  }
  return group;
}

export function createWorld(scene) {
  const rng=seedRandom(13057);
  const sky=new T.Mesh(new T.SphereGeometry(9500,32,18),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sunset:{value:0}},vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 dir;uniform float sunset;void main(){float h=normalize(dir).y;vec3 low=mix(vec3(.93,.83,.68),vec3(.96,.68,.48),sunset);vec3 high=mix(vec3(.29,.62,.76),vec3(.44,.44,.66),sunset);gl_FragColor=vec4(mix(low,high,smoothstep(-.045,.4,h)),1.);}' }));
  scene.add(sky);scene.fog=new T.FogExp2(0xb8cbca,.00048);
  scene.add(new T.HemisphereLight(0xeaf5ff,0x829a89,1.58));
  const sun=new T.DirectionalLight(0xffe5c5,1.94);sun.position.set(-750,1100,-430);scene.add(sun);
  const land=new T.PlaneGeometry(11800,11800,295,295);land.rotateX(-Math.PI/2);land.translate(850,0,-320);
  const pos=land.attributes.position,colors=[],earth=new T.Color();
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),n=-pos.getZ(i),y=terrain(x,n);pos.setY(i,y-.04);
    const q=lakeExtent(x,n),high=clamp((y-30)/360,0,1), variation=.022*(Math.sin(x*.016)+Math.cos(n*.022))+.025*rng();
    earth.setHex(q<1.05 || Math.abs(coastDistance(x,n))<22?0xb6a77e:0x84986c).lerp(new T.Color(0x777d80),high).multiplyScalar(1+variation*2);
    colors.push(earth.r,earth.g,earth.b);
  }
  land.setAttribute('color',new T.Float32BufferAttribute(colors,3));land.computeVertexNormals();
  part(scene,land,new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1}));
  const lake=part(scene,new T.CircleGeometry(1,100),paint(0x207e9f),0,.07,0);lake.rotation.x=-Math.PI/2;lake.scale.set(350*.975,527*.975,1);
  const sea=part(scene,new T.PlaneGeometry(14000,14000),paint(0x3b8a9c),1100,.015,-1600);sea.rotation.x=-Math.PI/2;
  const ripples=[], trees=[], trunks=[],clouds=[],rocks=[];
  for(let i=0;i<930;i++){const a=rng()*Math.PI*2,r=Math.sqrt(rng())*.94;ripples.push([Math.cos(a)*r*350,.09,Math.sin(a)*r*527,1+rng()*6,1,.14+rng()*.35,rng()*.32,rng()<.65?0x3a93ac:0x6aafbd]);}
  for(let i=0;i<1500;i++){const x=650+rng()*2400,n=1590+rng()*1100;if(coastDistance(x,n)>8)ripples.push([x,.05,-n,2+rng()*14,1,.25+rng()*.38,.2,0x76b7b2]);}
  instances(scene,new T.BoxGeometry(1,.01,1),basic(0xffffff),ripples);
  for(let i=0;i<620;i++){
    const cx=rng()*6200-2250,cn=rng()*5500-2100;
    for(let j=0;j<9;j++){
      const x=cx+(rng()-.5)*150,n=cn+(rng()-.5)*150;
      if(coastDistance(x,n)>-18 || lakeExtent(x,n)<1.06 || (x>350&&x<1900&&Math.abs(n+400)<80) || (Math.abs(x)<60&&n<1130) || (Math.abs(n-1550)<34&&Math.abs(x-1050)<420) || (Math.abs(x-2000)<34&&Math.abs(n-650)<400))continue;
      const h=7+rng()*13,y=terrain(x,n);
      trunks.push([x,y+h*.17,-n,h*.065,h*.34,h*.065,0]);
      for (let k=0;k<2;k++) trees.push([x,y+h*(.44+k*.27),-n,h*(.29-k*.085),h*(.70-k*.12),h*(.28-k*.075),rng()*6,k?0x367265:0x255748]);
    }
  }
  instances(scene,new T.ConeGeometry(1,1,6),paint(0xffffff),trees);
  instances(scene,new T.BoxGeometry(1,1,1),paint(0x5c5344),trunks);
  for(let i=0;i<260;i++){
    const a=rng()*Math.PI*2,r=2650+rng()*1000;
    const h=150+rng()*400,x=850+Math.cos(a)*r,n=400+Math.sin(a)*r;
    if(coastDistance(x,n)<-220)rocks.push([x,terrain(x,n)-24,-n,160+rng()*260,h*.55,140+rng()*190,rng()*6,rng()<.5?0x81776d:0x667b74]);
  }
  instances(scene,new T.IcosahedronGeometry(1,0),paint(0xffffff),rocks);
  for(let i=0;i<48;i++){
    const x=rng()*8700-3500,n=rng()*7600-3500,y=320+rng()*370;
    for(let j=0;j<4;j++)clouds.push([x+j*68,y+rng()*16,-n+rng()*45,80+rng()*70,17+rng()*23,48+rng()*39,rng()*6]);
  }
  instances(scene,new T.IcosahedronGeometry(1,1),paint(0xf8e5cd),clouds);
  const ivory=paint(0xf3e1b6),yellow=paint(0xffb334),red=paint(0xc54838),steel=paint(0x285859),asphalt=paint(0x424c50);
  for(const side of [-1,1])for(let n=-196;n<=196;n+=49){
    const buoy=part(scene,new T.ConeGeometry(2.25,3.6,8),yellow,side*33,1.3,-n);block(buoy,ivory,0,.4,0,1,.42,1);
  }
  block(scene,asphalt,950,4.03,400,900,.19,48);
  for(let x=522;x<1389;x+=35)block(scene,ivory,x,4.15,400,18,.04,.68);
  for(const x of [516,1384])for(let z=-18;z<=18;z+=5)block(scene,ivory,x,4.16,400+z,16,.05,2);
  for(const z of [375,425])for(let x=506;x<1400;x+=29)block(scene,basic(0xffd26a),x,4.45,z,1.12,.62,1.12);
  const marker=document.createElement('canvas');marker.width=256;marker.height=192;
  const ctx=marker.getContext('2d');ctx.fillStyle='#f1e6c8';ctx.font='bold 136px Arial';ctx.textAlign='center';ctx.fillText('27',128,145);
  const number=part(scene,new T.PlaneGeometry(26,37),new T.MeshBasicMaterial({map:new T.CanvasTexture(marker),transparent:true,depthWrite:false}),1280,4.22,400);number.rotation.order='YXZ';number.rotation.x=-Math.PI/2;number.rotation.y=Math.PI/2;
  for(const x of [1015,1090]){block(scene,steel,x,11.7,475,56,15,37);const roof=block(scene,ivory,x,19.7,475,61,2,41);block(scene,asphalt,x,10.4,455.8,36,12,.4);}
  block(scene,ivory,1335,10.1,445,.36,12,.36);
  const sock=new T.Group();scene.add(sock);sock.position.set(1335,16.1,445);
  for(let j=0;j<5;j++){const band=part(sock,new T.CylinderGeometry(1.15-j*.15,1.30-j*.15,1.7,8),j%2?ivory:red,j*1.62,.5-j*.18,0);band.rotation.z=-1.67;}
  const towerX=1167,towerN=1634;
  for(let j=0;j<6;j++)part(scene,new T.CylinderGeometry(4.7-j*.32,5.05-j*.32,5,12),j%2?red:ivory,towerX,6.5+j*5,-towerN);
  part(scene,new T.CylinderGeometry(5.9,4,2,12),steel,towerX,34.5,-towerN);
  part(scene,new T.CylinderGeometry(3.6,3.6,4.3,10),basic(0xffdd8c),towerX,37.5,-towerN);
  part(scene,new T.ConeGeometry(5.1,4.5,12),red,towerX,42,-towerN);
  for(let i=0;i<9;i++){const x=2018+i*17;block(scene,steel,x,12.4,-615,17.4,2,9);
    for(const off of [-4,4]){const a=new T.Vector3(x-8,13,-615+off),b=new T.Vector3(x,21,-615+off),c=new T.Vector3(x+8,13,-615+off);beam(scene,red,a,b,.72);beam(scene,red,b,c,.72);block(scene,red,x,21,-615+off,17,.62,.62);}
    if(i%3===0)block(scene,ivory,x,7.3,-615,5,10,11);
  }
  const concrete=paint(0x82928c);
  for(const x of [-68,68]){
    block(scene,concrete,x,10,-DAM.n,98,14,12);
    block(scene,ivory,x,17.28,-DAM.n,100,.65,13.5);
    for(let i=-4;i<=4;i++)block(scene,steel,x+i*10,9.4,-DAM.n+6.4,1.4,13,.9);
  }
  const damRing=ring(scene,DAM.x,DAM.y,DAM.n,DAM.radius,0);
  const fireRings=FRONTS.map(f=>ring(scene,f.x+Math.sin(f.heading*RAD)*169,22,f.n+Math.cos(f.heading*RAD)*169,14,f.heading));
  const lamp=part(scene,new T.SphereGeometry(2,8,6),basic(0xffffbf),towerX,37.5,-towerN+3);
  return {update(s){
    lamp.position.x=towerX+Math.cos(s.time*1.6)*3.5;lamp.position.z=-towerN+Math.sin(s.time*1.6)*3.5;
    sky.position.set(s.x,0,-s.n);sky.material.uniforms.sunset.value=clamp(s.time/210,0,1);
    damRing.visible=s.mission==='WATER LIFT';fireRings.forEach((r,i)=>r.visible=s.mission==='FIRE RUN' && !s.fronts[i].cells.every(v=>v>=200-1e-7));sock.rotation.y=.45+Math.sin(s.time*1.8)*.08;
  }};
}
