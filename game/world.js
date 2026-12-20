import * as T from './vendor/three.module.min.js';
import { DAM, FRONTS, RAD, clamp, coastDistance, lakeExtent, terrain } from './state.js';
import { block, paint, part } from './aircraft.js';
import { frontOut } from './fires.js';

function seedRandom(seed) {
  return () => { seed = (Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296; };
}
const basic = color => new T.MeshBasicMaterial({color});
function meadowTexture(random) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#f4f3e9';ctx.fillRect(0,0,192,192);
  for(let i=0;i<2300;i++){
    const x=random()*192,y=random()*192;
    ctx.fillStyle=i%3?'rgba(105,96,64,.14)':'rgba(255,254,244,.8)';
    ctx.fillRect(x,y,1+random()*3,.6+random()*1.4);
  }
  const texture=new T.CanvasTexture(canvas);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(370,370);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}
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
  const sky=new T.Mesh(new T.SphereGeometry(9500,32,18),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sunset:{value:0}},vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 dir;uniform float sunset;void main(){vec3 d=normalize(dir);float west=smoothstep(-.2,1.,-d.x);vec3 low=mix(vec3(.91,.83,.70),mix(vec3(.49,.49,.58),vec3(.95,.58,.39),west),sunset);vec3 high=mix(vec3(.29,.62,.76),vec3(.17,.21,.35),sunset);gl_FragColor=vec4(mix(low,high,smoothstep(-.035,.34,d.y)),1.);}' }));
  scene.add(sky);scene.fog=new T.FogExp2(0xb8cbca,.00048);
  const ambient=new T.HemisphereLight(0xeaf5ff,0x63735b,1.43);scene.add(ambient);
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
  part(scene,land,new T.MeshStandardMaterial({vertexColors:true,map:meadowTexture(seedRandom(63)),flatShading:true,roughness:1}));
  const lake=part(scene,new T.CircleGeometry(1,100),paint(0x135d7b),0,.07,0);lake.rotation.x=-Math.PI/2;lake.scale.set(350*.975,527*.975,1);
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
  for(let i=0;i<100;i++){
    const x=840+rng()*570,n=1594+rng()*53,y=terrain(x,n),height=4+rng()*7;
    if(coastDistance(x,n)>-8 || Math.abs(n-1618)<6)continue;
    trunks.push([x,y+height*.18,-n,.38,height*.36,.38,0]);
    trees.push([x,y+height*.40,-n,height*.28,height*.60,height*.26,rng()*6,0x315b4b],
      [x,y+height*.66,-n,height*.21,height*.55,height*.19,rng()*6,0x426953],
      [x,y+height*.83,-n,height*.14,height*.42,height*.13,rng()*6,0x56745a]);
  }
  instances(scene,new T.ConeGeometry(1,1,6),paint(0xffffff),trees);
  instances(scene,new T.BoxGeometry(1,1,1),paint(0x5c5344),trunks);
  for(let i=0;i<260;i++){
    const a=rng()*Math.PI*2,r=2650+rng()*1000;
    const h=150+rng()*400,x=850+Math.cos(a)*r,n=400+Math.sin(a)*r;
    if(coastDistance(x,n)<-220)rocks.push([x,terrain(x,n)-24,-n,160+rng()*260,h*.55,140+rng()*190,rng()*6,rng()<.5?0x81776d:0x667b74]);
  }
  const surf=[],trail=[];
  for(let x=680;x<1850;x+=4){
    const coast=1640+38*Math.sin((x-850)/150)+16*Math.sin(x/77);
    const n=coast+rng()*9;
    rocks.push([x,.35,-n,3+rng()*4,.8+rng()*2,2+rng()*3,rng()*6,0x696e66]);
    surf.push([x,.12,-n-4-rng()*4,4+rng()*6,.08,.3+rng(),rng()*.22,0xc1e1d6]);
    if(rng()<.55)surf.push([x,.10,-coast-17-2*Math.sin(x/23),5+rng()*8,.08,.4+rng()*.55,.19*Math.cos(x/115),0x9cd2cf]);
    if(x<1160){const path=1614+5*Math.sin(x/36)+42*T.MathUtils.smoothstep(x,1060,1150);trail.push([x,terrain(x,path)+.06,-path,5.5,.05,2.8,.12*Math.cos(x/36),0xad9f76]);}
  }
  instances(scene,new T.BoxGeometry(1,1,1),basic(0xffffff),surf);
  instances(scene,new T.BoxGeometry(1,1,1),paint(0xffffff),trail);
  instances(scene,new T.IcosahedronGeometry(1,0),paint(0xffffff),rocks);
  for(let i=0;i<48;i++){
    const x=rng()*8700-3500,n=rng()*7600-3500,y=320+rng()*370;
    for(let j=0;j<4;j++)clouds.push([x+j*68,y+rng()*16,-n+rng()*45,80+rng()*70,17+rng()*23,48+rng()*39,rng()*6]);
  }
  instances(scene,new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial({color:0xf1dec5}),clouds);
  const ivory=paint(0xf3e1b6),yellow=paint(0xffb334),red=paint(0xc54838),steel=paint(0x285859),asphalt=paint(0x424c50);
  asphalt.roughness=.98;asphalt.metalness=0;
  const runwayPaint=new T.MeshLambertMaterial({color:0xeee2cd});
  for(const side of [-1,1])for(let n=-196;n<=196;n+=49){
    const buoy=part(scene,new T.ConeGeometry(2.25,3.6,8),yellow,side*33,1.3,-n);block(buoy,ivory,0,.4,0,1,.42,1);
  }
  block(scene,asphalt,950,4.03,400,900,.19,48);
  for(const z of [377.5,422.5])block(scene,runwayPaint,950,4.15,z,898,.035,.32);
  for(let x=545;x<1323;x+=35)block(scene,runwayPaint,x,4.15,400,18,.04,.68);
  for(const x of [516,1384])for(let z=-18;z<=18;z+=5)block(scene,runwayPaint,x,4.16,400+z,16,.05,2);
  const bulbs=[],halos=[];
  for(const z of [376,424])for(let x=506;x<1400;x+=24){
    bulbs.push([x,4.44,z,.46,.36,.46,0]);halos.push([x,4.18,z,1.45,.04,1.45,0]);
  }
  const lamps=basic(0xffdfa6),glow=new T.MeshBasicMaterial({color:0xffc37b,transparent:true,opacity:.20,depthWrite:false});
  instances(scene,new T.SphereGeometry(1,8,6),lamps,bulbs);
  instances(scene,new T.CylinderGeometry(1,1,1,12),glow,halos);
  const marker=document.createElement('canvas');marker.width=256;marker.height=192;
  const ctx=marker.getContext('2d');ctx.fillStyle='#f1e6c8';ctx.font='bold 136px Arial';ctx.textAlign='center';ctx.fillText('27',128,145);
  const numberMap=new T.CanvasTexture(marker);numberMap.anisotropy=8;numberMap.colorSpace=T.SRGBColorSpace;
  const number=part(scene,new T.PlaneGeometry(32,36),new T.MeshLambertMaterial({map:numberMap,transparent:true,depthWrite:false}),1345,4.22,400);number.rotation.order='YXZ';number.rotation.x=-Math.PI/2;number.rotation.y=Math.PI/2;
  for(const x of [1015,1090]){block(scene,steel,x,11.7,475,56,15,37);const roof=block(scene,ivory,x,19.7,475,61,2,41);block(scene,asphalt,x,10.4,455.8,36,12,.4);}
  block(scene,ivory,1335,10.1,445,.36,12,.36);
  const sock=new T.Group();scene.add(sock);sock.position.set(1335,16.1,445);
  for(let j=0;j<5;j++){const band=part(sock,new T.CylinderGeometry(1.15-j*.15,1.30-j*.15,1.7,8),j%2?ivory:red,j*1.62,.5-j*.18,0);band.rotation.z=-1.67;}
  const towerX=1168,towerN=1657;
  for(let j=0;j<6;j++)part(scene,new T.CylinderGeometry(4.7-j*.32,5.05-j*.32,5,12),j%2?red:ivory,towerX,6.5+j*5,-towerN);
  part(scene,new T.CylinderGeometry(5.9,4,2,12),steel,towerX,34.5,-towerN);
  part(scene,new T.CylinderGeometry(3.6,3.6,4.3,10),basic(0xffdd8c),towerX,37.5,-towerN);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;block(scene,steel,towerX+3.53*Math.cos(a),37.5,-towerN+3.53*Math.sin(a),.29,4.4,.29);}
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
  return {sun,update(s){
    lamp.position.x=towerX+Math.cos(s.time*1.6)*3.5;lamp.position.z=-towerN+Math.sin(s.time*1.6)*3.5;
    const dusk=T.MathUtils.smoothstep(s.time,85,169);
    sky.position.set(s.x,0,-s.n);sky.material.uniforms.sunset.value=dusk;
    ambient.intensity=1.43-dusk*.47;sun.intensity=1.94-dusk*.82;
    sun.color.setRGB(1,.85-dusk*.25,.64-dusk*.24);sun.position.set(-750,1100-810*dusk,-430-180*dusk);
    scene.fog.color.setRGB(.48-dusk*.18,.59-dusk*.30,.59-dusk*.25);
    glow.opacity=.12+.4*dusk;
    damRing.visible=s.mission==='WATER LIFT';fireRings.forEach((r,i)=>r.visible=s.mission==='FIRE RUN' && !frontOut(s.fronts[i]));sock.rotation.y=.45+Math.sin(s.time*1.8)*.08;
  }};
}
