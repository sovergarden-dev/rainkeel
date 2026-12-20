import * as T from './vendor/three.module.min.js';
import { RAD, clamp, terrain } from './state.js';
import { parcelPosition } from './water.js';
import { gearContacts } from './landing.js';

const fract = x => x - Math.floor(x);
const noise = i => fract(Math.sin(i * 73.17 + 19.8) * 4102.39);
const waterTones=[0x165c83,0x318eae,0xb2efed,0xf4ffff,0x328db1,0x176b90,0xb4f6f1].map(hex=>new T.Color(hex));
const aeratedWater=new T.Color(0xe1ffff);
const sampleCoverage=`float sampleCoverage(){
  return fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
}`;
function surfaceWash() {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(96,96);
  for(let i=0;i<96*96;i++){
    const x=(i%96-47.5)/48,y=(Math.floor(i/96)-47.5)/48,angle=Math.atan2(y,x);
    const edge=.83+.07*Math.sin(angle*5)+.04*Math.cos(angle*9+.4);
    const coverage=clamp((edge-Math.hypot(x,y))/.35,0,1);
    pixels.data.set([255,255,255,Math.round(255*coverage*(.82+.18*noise(i)))],4*i);
  }
  ctx.putImageData(pixels,0,0);
  const texture=new T.CanvasTexture(canvas);
  return new T.ShaderMaterial({
    uniforms:{wash:{value:texture}},
    vertexShader:`varying vec2 patchUV; varying vec3 pigment;
      void main(){patchUV=uv;pigment=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D wash; varying vec2 patchUV; varying vec3 pigment;
      ${sampleCoverage}
      void main(){float coverage=texture2D(wash,patchUV).a;if(coverage<=sampleCoverage())discard;gl_FragColor=vec4(pigment,1.);
        #include <colorspace_fragment>
      }`
  });
}
function smokeMaterial() {
  return new T.ShaderMaterial({
    vertexShader:`attribute float density;
      varying vec2 cloudUV; varying vec4 tint;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        center.xy+=position.xy*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
        gl_Position=projectionMatrix*center; cloudUV=uv*2.-1.; tint=vec4(instanceColor,density);
      }`,
    fragmentShader:`varying vec2 cloudUV; varying vec4 tint;
      ${sampleCoverage}
      void main(){
        vec2 p=cloudUV;
        float boundary=length(p)+.075*sin(p.x*8.+p.y*4.)*cos(p.y*7.);
        float body=1.-smoothstep(.12,1.,boundary);
        float coverage=tint.a*body;if(coverage<=sampleCoverage())discard;
        gl_FragColor=vec4(tint.rgb*(.86+.14*p.y),1.);
        #include <colorspace_fragment>
      }`
  });
}

function pool(scene, geo, size, material, varyDensity=false) {
  const density=varyDensity ? new T.InstancedBufferAttribute(new Float32Array(size),1) : null;
  if(density)geo.setAttribute('density',density);
  const mesh=new T.InstancedMesh(geo,material,size);
  const obj=new T.Object3D(),color=new T.Color();mesh.setColorAt(0,color);
  mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);
  return {clear(){mesh.count=0;},put(x,y,n,w,h,d,angle,shade,lean=0,opacity=1){
    if(mesh.count===size)return;
    obj.position.set(x,y,-n);obj.rotation.set(lean,angle,0);obj.scale.set(w,h,d);obj.updateMatrix();
    if(density)density.setX(mesh.count,opacity);
    mesh.setMatrixAt(mesh.count,obj.matrix);mesh.setColorAt(mesh.count++,color.set(shade));
  },flush(){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;if(density)density.needsUpdate=true;}};
}
const flat = color => new T.MeshBasicMaterial({color});
const matte = () => new T.MeshStandardMaterial({color:0xffffff,flatShading:true,roughness:1});
export function createEffects(scene) {
  const tongue=new T.LatheGeometry([[-.001,-1],[.68,-.92],[1,-.53],[.77,.03],[.42,.44],[.13,.83],[.009,1]].map(([x,y])=>new T.Vector2(x,y)),8);
  const points=tongue.attributes.position;
  for(let i=0;i<points.count;i++){const y=points.getY(i);points.setX(i,points.getX(i)+.35*y*y*y);}
  const flames=pool(scene,tongue,1600,flat(0xffffff));
  const smoke=pool(scene,new T.PlaneGeometry(2,2),900,smokeMaterial(),true);
  const flatPatch=new T.PlaneGeometry(2,2);flatPatch.rotateX(-Math.PI/2);
  const earth=pool(scene,flatPatch,680,surfaceWash());
  const wake=pool(scene,flatPatch,340,surfaceWash());
  const wood=pool(scene,new T.CylinderGeometry(.68,1,2,6),250,matte());
  const foam=pool(scene,new T.IcosahedronGeometry(1,0),780,flat(0xffffff));
  const guide=pool(scene,new T.BoxGeometry(1,1,1),8,flat(0xffffff));
  const sides=7,maxRows=1200;
  const vertices=new Float32Array(maxRows*sides*3),faceColors=new Float32Array(maxRows*sides*3),faces=[];
  const c=new T.Color();
  for(let i=0;i<maxRows;i++)for(let j=0;j<sides;j++){
    waterTones[j].toArray(faceColors,(i*sides+j)*3);
    if(i){const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;faces.push(a,b,a+sides,b,b+sides,a+sides);}
  }
  const ribbonGeo=new T.BufferGeometry();
  ribbonGeo.setAttribute('position',new T.BufferAttribute(vertices,3));ribbonGeo.setAttribute('color',new T.BufferAttribute(faceColors,3));ribbonGeo.setIndex(faces);ribbonGeo.setDrawRange(0,0);
  const ribbon=new T.Mesh(ribbonGeo,[new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})]);ribbon.frustumCulled=false;scene.add(ribbon);
  const shadowMat=new T.MeshBasicMaterial({color:0x183b40,opacity:.28,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  const shadow=new T.Group();scene.add(shadow);
  const planform=new T.Shape();
  const outline=[[0,-7.9],[1.65,-5],[1.7,-2.4],[5.3,-2.35],[12.9,-1.5],[13,.85],[1.7,1.9],[.56,6.4],[4.9,6.6],[4.8,8.1],[.33,8.4],[0,10.1]];
  const contour=outline.concat(outline.slice(1,-1).reverse().map(([x,z])=>[-x,z]));
  contour.forEach(([x,z],i)=>i?planform.lineTo(x,-z):planform.moveTo(x,-z));planform.closePath();
  const silhouette=new T.Mesh(new T.ShapeGeometry(planform),shadowMat);silhouette.rotation.x=-Math.PI/2;shadow.add(silhouette);
  return function draw(s,sun){
    const pools=[flames,smoke,earth,foam,guide,wake,wood];
    for(const p of pools)p.clear();
    if(s.mission==='FIRE RUN')s.fronts.forEach((front,fi)=>{
      const h=front.heading*RAD;
      for(let cell=0;cell<3;cell++){
        const heat=clamp(1-front.cells[cell]/200,0,1);
        for(let j=0;j<22;j++){
          const id=fi*90+cell*22+j;
          const along=cell*24+1+noise(id+2)*22,across=(noise(id+108)-.5)*18;
          const x=front.x+along*Math.sin(h)+across*Math.cos(h),n=front.n+along*Math.cos(h)-across*Math.sin(h),g=terrain(x,n);
          earth.put(x,g+.07+j*.002,n,3.8+noise(id)*3.8,1,3.4+noise(id+1)*3.7,noise(id)*6,heat>.8?0x654433:0x302e2a);
          if(heat<.9 && j%2===0)earth.put(x,g+.17+j*.002,n,2.1+noise(id)*2.4,.4,1.8+noise(id+1)*1.8,noise(id)*5,heat<.05?0x53746e:0x453c34);
          if(j%4===0){
            const treeH=(2.3+noise(id+39)*1.5);
            wood.put(x,g+treeH*.66,n,.29,treeH*.69,.32,0,0x322f2a,.08);
            wood.put(x+.22,g+treeH*.9,n-.12,.14,treeH*.32,.15,noise(id)*5,0x463c32,.62);
            if(heat>.6){
              flames.put(x,g+treeH*1.34,n,1.16,treeH*.60,1.22,noise(id)*4,0x48533e);
              flames.put(x,g+treeH*1.79,n,.72,treeH*.44,.76,noise(id)*4,0x566146);
            }
          }
          if(heat>1e-7){
            const flicker=.84+.16*Math.sin(s.time*(5+noise(id)*4)+id*.7);
            const recentHit=s.splashes.some(p=>p.hit && Math.abs(x-p.x)<4.5 && Math.abs(n-p.n)<5.5);
            const height=(1.3+noise(id+24)**1.5*4.8)*flicker*(.40+.60*heat)*(recentHit ? .22 : across>3 ? .70 : 1);
            const width=.75+noise(id+49)*1.45,lean=.16+Math.sin(s.time*4+id)*.16;
            earth.put(x,g+.19+j*.002,n,width*1.8,.4,width*1.6,noise(id)*6,0xa34e26);
            flames.put(x,g+height*.85,n,width,height,width*.84,noise(id)*5,0xd84720,lean);
            flames.put(x-.23,g+height*.6,n-.46,width*.86,height*.74,width*.78,noise(id)*4,0xff9724,-lean);
            flames.put(x-.43,g+height*.35,n-.81,width*.60,height*.49,width*.56,0,0xffe78d,lean);
            if(j%5===0)for(let layer=0;layer<4;layer++){
              const t=fract(s.time*(.18+noise(id)*.06)+noise(id)+layer/4);
              const r=.85+2.8*t,twist=t*7+id;
              smoke.put(x+2.8*t+Math.sin(twist)*t,g+height*1.4+t*11,n+6*t+Math.cos(twist)*t,r*1.45,r*1.3,1,0,t<.36?0x554740:0x9e978e,0,Math.sin(Math.PI*t)*.55);
            }
          }else if(j%5===2 && s.splashes.some(p=>p.hit && Math.hypot(x-p.x,n-p.n)<11)){
            const t=fract(s.time*.69+noise(id));
            smoke.put(x+1.4*t,g+.6+t*2.1,n+1.8*t,1+t*1.4,.5+t*1.1,1,0,0xe0e7d9,0,.38*Math.sin(Math.PI*t));
          }
        }
      }
    });
    const parcels=s.parcels;
    let rows=0;
    for(let i=0;i<parcels.length && rows<maxRows;i++){
      const p=parcels[i],q=parcelPosition(p,p.age),h=Math.atan2(p.vx,p.vn);
      const dispersion=clamp(p.age/p.life,0,1);
      const width=.65+dispersion*dispersion*(1.9+.48*Math.sin(p.tick*.86));
      for(let j=0;j<sides;j++){
        const theta=j/sides*2*Math.PI,side=Math.cos(theta)*width*(.89+noise(p.tick+j)*.26),thick=Math.sin(theta)*width*.47;
        const off=(rows*sides+j)*3;
        vertices[off]=q.x+side*Math.cos(h)+thick*Math.sin(h);vertices[off+1]=q.y+thick*.48;vertices[off+2]=-q.n+side*Math.sin(h)-thick*Math.cos(h);
        c.copy(waterTones[j]).lerp(aeratedWater,dispersion*.48*noise(p.tick+j)).toArray(faceColors,off);
      }
      if(p.age>.08)for(const edge of [-1,1]){
        const spread=edge*width*(.78+noise(p.tick+edge)*.78),size=.06+noise(p.tick*.7)*.29*dispersion;
        foam.put(q.x+Math.cos(h)*spread,q.y+.12-noise(p.tick)*.24,q.n-Math.sin(h)*spread,size,size*1.5,size,p.tick,0xc6f7ff);
      }
      rows++;
    }
    ribbonGeo.attributes.position.needsUpdate=true;ribbonGeo.attributes.color.needsUpdate=true;ribbonGeo.setDrawRange(0,Math.max(0,rows-1)*sides*6);
    ribbonGeo.clearGroups();
    let begin=0;
    for(let i=1;i<=rows;i++){
      if(i<rows && parcels[i].tick===parcels[i-1].tick+1)continue;
      if(i-begin>1)ribbonGeo.addGroup(begin*sides*6,(i-begin-1)*sides*6,0);
      begin=i;
    }
    for(const p of s.splashes){
      const t=(s.tick-p.tick)/42;
      if(p.tick%3===0){
        earth.put(p.x,p.y+.22,p.n,1.1+t*2,.4,1.2+t*2.1,noise(p.tick)*6,0x657e78);
        if(p.hit)smoke.put(p.x+1.8*t,p.y+.4+t*.7,p.n+t,1.2+t*1.7,.65+t*.8,1,0,0xdceee4,0,.24*(1-t));
      }
      for(let j=0;j<4;j++){
        const a=noise(p.tick*4+j)*Math.PI*2,r=(1.6+noise(p.tick+j)*5.4)*t;
        const size=(1-t)*(.27+noise(j+p.tick*.3)*.5);
        foam.put(p.x+Math.cos(a)*r,p.y+.18+Math.sin(t*Math.PI)*(p.hit?1.65:1.35),p.n+Math.sin(a)*r,size*1.25,size*.85,size,a,j%3?0xe4fcf6:0x87c9d0);
      }
    }
    const h=s.heading*RAD,ground=terrain(s.x,s.n);
    if(s.skim || s.scooping && s.water<3000){
      for(let i=0;i<48;i++)for(const side of [-1,1]){
        const t=i/48,along=-1-t*52,lateral=side*(1+t*15.8),w=.6+t*.8;
        const x=s.x+Math.sin(h)*along+Math.cos(h)*lateral,n=s.n+Math.cos(h)*along-Math.sin(h)*lateral;
        const ripple=.5+.5*Math.sin(s.time*6.5-i*.79+side);
        wake.put(x,.15,n,w*(1.3+ripple*.4),1,2.4,-h+side*.30,ripple>.72?0xdaf4eb:0x9ed7d5);
        wake.put(x+side*w*1.7,.14,n,w*.85,1,2.3,-h+side*.32,0x5da8b5);
        if(i<14){
          smoke.put(x,.27+ripple*.26,n,.6+ripple*.4,.32+ripple*.35,1,0,0xe3fcf3,0,.7*(1-t));
          foam.put(x+side*noise(i),.27+ripple*.31,n,.16,.12,.32,-h,0xd5f6ee);
        }
      }
    }
    if(s.touchdown && s.tick-s.touchdown.tick<38)for(let i=0;i<10;i++){
      const dt=(s.tick-s.touchdown.tick)/60,t=dt+i*.018,r=.20+t*.9;
      smoke.put(s.touchdown.x+1.6+i*.37,4.45+t*1.9,s.touchdown.n+(i%2?2.8:-2.8),r*4.1,r*1.95,r,i,0xe7dfd5,0,.71*(1-dt/.65));
    }
    if(s.onRunway && s.touchdown){
      const travel=Math.min(30,Math.hypot(s.x-s.touchdown.x,s.n-s.touchdown.n));
      for(const side of [-1,1])guide.put(s.touchdown.x+1.6-travel*.5,4.19,s.touchdown.n+side*2.8,travel,.055,.42,0,0x282e36);
    }
    if(s.gear>.6)for(const wheel of gearContacts(s)){
      const floor=terrain(wheel.x,wheel.n),height=wheel.y-floor;
      if(height<3)earth.put(wheel.x+.16,Math.max(floor+.20,4.18),wheel.n,.65+height*.18,1,1.05+height*.24,-s.heading*RAD,0x28292c);
    }
    if(s.prediction && s.water>0 && !s.skim && !s.onRunway){
      const p=s.prediction.impact;
      for(const side of [-1,1]){guide.put(p.x+side*3.3,p.y+.16,p.n,.34,.09,2.5,0,0xe1ffdc);guide.put(p.x+side*2.8,p.y+.16,p.n+1.2,1.35,.09,.32,0,0xe1ffdc);}
    }
    shadow.rotation.y=-h;const lift=Math.max(0,s.y-ground);
    shadow.position.set(s.x-lift*sun.x/sun.y,ground+.21,-s.n-lift*sun.z/sun.y);
    shadowMat.opacity=clamp(.36-lift*.005,.04,.36);
    for(const p of pools)p.flush();
  };
}
