import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DAM, FRONTS, RAD, angleError, clamp, neutralInput, startFlight, terrain } from '../game/state.js';
import { frontCoordinates, frontOut } from '../game/fires.js';
import { step } from '../game/missions.js';

function steer(s, absoluteHeading, height, speed, maxDescent = 2.1) {
  const u = neutralInput();
  const bank = clamp(angleError(absoluteHeading, s.heading) * 1.9, -42, 42);
  u.roll = bank / 53;
  const climb = clamp((height - s.y) * .68, -maxDescent, 7);
  const angle = Math.asin(clamp((climb + (1 - Math.cos(s.bank * RAD)) * 4.5) / s.speed,-.28,.28)) / RAD;
  u.nose = clamp((angle + (angle - s.pitch) * .4) / 17, -1, 1);
  const setpoint = (speed - 18 + s.water / 3000 * 1.3 + s.gear * 3.2 + (s.skim?1.1:0)) / 40;
  const target = clamp(setpoint + .047*(speed-s.speed),0,1);
  u.throttle = Math.abs(target-s.throttle)<.004 ? 0 : Math.sign(target-s.throttle);
  u.roll = Math.round(u.roll * 250) / 250;
  u.nose = Math.round(u.nose * 250) / 250;
  return u;
}

export function track(s, course, across, height, speed, descent) {
  const h=course*RAD;
  const crosswind=s.wind.x*Math.cos(h)-s.wind.n*Math.sin(h);
  const correction=Math.atan2(-across,120)/RAD;
  return steer(s,course+clamp(correction,-68,68)-Math.asin(crosswind/s.speed)/RAD,height,speed,descent);
}

function record(mission) {
  const s=startFlight(mission);
  const tape={version:1,mission,changes:[],marks:{},events:[]};
  let stage='lake', targetIndex=0, valve=false, last='', previousOut=0;
  let switchView=false;
  const event=(name)=>tape.events.push({name,tick:s.tick,x:+s.x.toFixed(2),n:+s.n.toFixed(2),water:+s.water.toFixed(2),fuel:+s.fuel.toFixed(2),scoops:s.scoops});
  while(s.running && s.tick<30000) {
    let u;
    if(stage==='lake'){
      u=track(s,0,s.x,s.n<-580?21:.37,38.8);
      u.scoop=s.n>-245 && s.water<3000;
      if(s.water>=3000){ stage=mission==='FIRE RUN'?'fire':'dam';event('Tank full');}
    }else if(stage==='dam'){
      u=track(s,0,s.x,DAM.y-2,39.3);
      if(s.n>DAM.n+60){if(!s.passedDam)throw Error('Dam missed '+JSON.stringify([s.x,s.y]));stage='east';event('Dam cleared');}
    }else if(stage==='east'){
      u=track(s,90,900-s.n,50,42);
      if(s.x>1770)stage='south';
    }else if(stage==='south'){
      u=track(s,180,2000-s.x,35,42);
      if(s.n<-115)stage='runway';
    }else if(stage==='fire'){
      const f=FRONTS[targetIndex],local=frontCoordinates(f,s.x,s.n);
      let course=f.heading,across=local.across;
      if(targetIndex===1 && s.n<1280 && s.x<40){course=0;across=s.x;}
      if(targetIndex===2 && s.x<1700 && s.n>1450){course=90;across=1550-s.n;}
      u=track(s,course,across,terrain(s.x,s.n)+11.35,38.9);
      if(targetIndex===1 && !switchView){u.view=true;switchView=true;}
      const p=frontCoordinates(f,s.prediction.impact.x,s.prediction.impact.n);
      if(!valve && !frontOut(s.fronts[targetIndex]) && p.along>=-.1 && p.along<5 && Math.abs(p.across)<10)valve=true;
      if(s.letGo)valve=false;
      u.drop=valve;
      if(local.along>90){
        if(!frontOut(s.fronts[targetIndex]))throw Error('Front missed '+JSON.stringify({targetIndex,local,cells:s.fronts[targetIndex].cells,tick:s.tick,heading:s.heading,x:s.x,n:s.n}));
        targetIndex++;valve=false;
        if(targetIndex===3)stage='south';
      }
    }else{
      const aim=mission==='WATER LIFT'?1435:1468;
      const h=s.x>1680?18:Math.max(4.2,4.65+(s.x-aim)*.065);
      u=track(s,270,s.n+400,h,34.2,1.9);
      u.gear=!s.gearDown;
      if(s.camera)u.view=true;
      u.brake=true;
      if(s.onRunway)u.throttle=-1;
    }
    const bits=[u.roll,u.nose,u.throttle,+u.scoop,+u.drop,+u.brake,+u.gear,+u.view];
    const key=bits.join(',');
    if(key!==last){tape.changes.push([s.tick,...bits]);last=key;}
    step(s,u);
    if(!tape.marks.scoop && s.scooping && s.water>=1700){tape.marks.scoop=s.tick;event('Scooping');}
    if(s.out!==previousOut){event('Front extinguished');previousOut=s.out;}
    if(s.letGo && targetIndex===1 && !tape.marks.drop){tape.marks.drop=s.tick;event('Release cue');}
    if(s.touchdown && !tape.marks.landing && s.tick>=s.touchdown.tick+3){tape.marks.landing=s.tick;event('Wheels down');}
  }
  if(!s.won || s.scoops!==1)throw Error(JSON.stringify({mission,stage,result:s.result,x:s.x,n:s.n,y:s.y,bank:s.bank,heading:s.heading,scoops:s.scoops,water:s.water,tick:s.tick,events:tape.events}));
  tape.end=s.tick;event(s.result);
  const dir=fileURLToPath(new URL('../replays/',import.meta.url));mkdirSync(dir,{recursive:true});
  writeFileSync(dir+(mission==='FIRE RUN'?'fire-run':'water-lift')+'.json',JSON.stringify(tape)+'\n');
  console.log(JSON.stringify({mission,marks:tape.marks,result:s.result,fronts:s.fronts.map(f=>f.cells.map(Math.round)),touchdown:s.touchdown,changes:tape.changes.length,events:tape.events}));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  record('FIRE RUN');
  record('WATER LIFT');
}
