import { DT, angleError, startFlight } from './state.js';
import { step } from './missions.js';
import { flightControls } from './input.js';
import { instruments } from './ui.js';
import { createChaseCamera, projectDam } from './cameras.js';
import { makeAircraft } from './aircraft.js';
import { createWorld } from './world.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import * as T from './vendor/three.module.min.js';

const canvas=document.querySelector('#viewport');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene(),camera=createChaseCamera(),world=createWorld(scene),plane=makeAircraft(scene),effects=createEffects(scene),audio=createAudio();
let s=startFlight(),previous={},tape=null,change=0,current,acc=0,lastTime=performance.now(),manual=false;
const poseKeys=['x','y','n','heading','bank','pitch'];
function rememberPose(){for(const k of poseKeys)previous[k]=s[k];}
function restart(mission){s=startFlight(mission);tape=null;manual=false;acc=0;lastTime=performance.now();controls.clear();camera.reset(s);rememberPose();draw(1);}
function pause(){if(!s.running)return;s.paused=!s.paused;controls.clear();lastTime=performance.now();acc=0;draw(1);}
function mute(){ui.sound(audio.toggle());}
function openReplay(data,stepped=false){
  if(data.version!==1||!['FIRE RUN','WATER LIFT'].includes(data.mission)||!Array.isArray(data.changes)||!data.changes.length||data.changes[0][0]!==0||!Number.isSafeInteger(data.end)||data.end<1||data.end>216000)throw Error('Invalid flight recording');
  let prior=-1;
  for(const row of data.changes){if(!Array.isArray(row)||row.length!==9||!Number.isSafeInteger(row[0])||row[0]<=prior||row[0]>=data.end||row.slice(1,4).some(v=>!Number.isFinite(v)||Math.abs(v)>1)||row.slice(4).some(v=>v!==0&&v!==1))throw Error('Invalid input change');prior=row[0];}
  restart(data.mission);tape=data;change=0;current=null;manual=stepped;
}
const controls=flightControls(canvas,{pause,retry:()=>{if(!s.running||s.paused)restart(s.mission);},mute,audio:audio.start,blur:()=>{if(s.running&&!s.paused&&!manual)pause();}});
const ui=instruments({pause,retry:()=>restart(s.mission),restart,mute,load:openReplay});
function tick(){
  rememberPose();
  let u;
  if(tape){
    const row=tape.changes[change];if(row&&row[0]===s.tick){current=row;change++;}
    const [,roll,nose,throttle,scoop,drop,brake,gear,view]=current;
    u={roll,nose,throttle,scoop:!!scoop,drop:!!drop,brake:!!brake,gear:!!gear,view:!!view};
  }else u=controls.read();
  step(s,u);camera.tick(s);
}
function draw(alpha){
  const pose={};
  for(const k of poseKeys)pose[k]=previous[k]+(k==='heading'?angleError(s[k],previous[k]):s[k]-previous[k])*alpha;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const pixel=renderer.getPixelRatio();
  if(canvas.width!==Math.floor(w*pixel)||canvas.height!==Math.floor(h*pixel))renderer.setSize(w,h,false);
  plane.update(s,pose);world.update(s);effects(s,world.sun.position);camera.draw(s,pose,w,h);
  ui.draw(s, s.mission==='WATER LIFT' && !s.passedDam ? projectDam(camera.camera,w,h) : null);
  audio.update(s);
  renderer.render(scene,camera.camera);
}
function frame(time){
  const elapsed=Math.min(.25,Math.max(0,(time-lastTime)/1000));lastTime=time;
  if(!manual&&!s.paused&&s.running){
    acc+=elapsed;while(acc>=DT&&s.running){tick();acc-=DT;}
    draw(acc/DT);
  }
  requestAnimationFrame(frame);
}
function status(){return {mission:s.mission,tick:s.tick,won:s.won,result:s.result,water:s.water,fuel:s.fuel,scoops:s.scoops,fires:s.out,letGo:s.letGo,paused:s.paused,touchdown:s.touchdown,heading:s.heading,bank:s.bank,throttle:s.throttle,view:s.camera,gear:s.gearDown};}
window.rainkeel=Object.freeze({status,loadReplay:data=>openReplay(data,true),advanceTo(target){
  if(!manual||!Number.isSafeInteger(target)||target<s.tick||target>tape.end)throw Error('Replay advances from its current tick');
  while(s.tick<target && s.running && !s.paused)tick();draw(1);return status();
}});
window.addEventListener('resize',()=>draw(1));
camera.reset(s);rememberPose();draw(1);requestAnimationFrame(frame);
