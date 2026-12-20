import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAPACITY, DT, FRONTS, neutralInput, startFlight, terrain } from '../game/state.js';
import { advanceFlight } from '../game/flight.js';
import { releaseWater, predictImpact, scoopWater } from '../game/water.js';
import { step } from '../game/missions.js';
import { surfaceContact } from '../game/landing.js';
import { track } from './flight-recorder.mjs';

function near(actual,want,epsilon){assert.ok(Math.abs(actual-want)<=epsilon,JSON.stringify({actual,want,epsilon}));}
const controls=neutralInput();

function flyBeaconPass(closeAt) {
  const tape=JSON.parse(readFileSync(new URL('../replays/fire-run.json',import.meta.url)));
  const s=startFlight(tape.mission), frames=new Map();
  let index=0,row;
  while(s.tick<5205){
    if(tape.changes[index]?.[0]===s.tick)row=tape.changes[index++];
    const [,roll,nose,throttle,scoop,valve,brake,gear,view]=row;
    const drop=s.tick>=5147 && closeAt!==null ? s.tick<closeAt : valve;
    step(s,{roll,nose,throttle,scoop,drop,brake,gear,view});
    if([5147,5148,5149,5205].includes(s.tick))frames.set(s.tick,{
      forecast:s.forecasts[1],out:s.out,water:s.water,open:s.dropOpen,close:s.letGo
    });
  }
  return frames;
}
const beacon=flyBeaconPass(null),cover=beacon.get(5148),end=beacon.get(5205);
near(beacon.get(5147).forecast.cells[2].falling,193+1/3,1e-7);
assert.equal(beacon.get(5147).close,false);
assert.deepEqual([cover.close,cover.open,cover.out],[true,true,1]);
near(cover.water,1626+2/3,1e-7);near(cover.forecast.falling,380,1e-7);
for(const [i,[landed,falling]] of [[240,0],[200/3,180],[0,200]].entries()){
  const cell=cover.forecast.cells[i];
  near(cell.landed,landed,1e-7);near(cell.falling,falling,1e-7);
  near(cell.wet+cell.incoming,1,1e-7);
}
assert.deepEqual([beacon.get(5149).open,beacon.get(5149).close,beacon.get(5149).out],[false,false,1]);
assert.ok(beacon.get(5149).forecast.falling>0);assert.equal(end.out,2);
for(const [i,want] of [240,246+2/3,200].entries())near(end.forecast.cells[i].landed,want,1e-7);
near(end.water,cover.water,1e-7);
const short=flyBeaconPass(5147).get(5205),long=flyBeaconPass(5205).get(5205);
assert.equal(short.out,1);near(short.forecast.cells[2].landed,193+1/3,1e-7);
near(end.water-long.water,380,1e-7);assert.equal(long.out,2);
console.log('Beacon valve window',JSON.stringify({falling:cover.forecast.falling,water:end.water,earlyFires:short.out,lateCost:end.water-long.water}));
function pass(s,seconds,speed,offset=0,lateral=0){
  const front=FRONTS[0];
  Object.assign(s,{x:front.x+lateral,n:front.n,y:terrain(front.x,front.n)+11.35,vx:0,vn:speed,vy:0,heading:0});
  const prediction=predictImpact(s);
  s.n+=front.n-prediction.impact.n+offset+1e-4;
  for(let i=0;i<Math.round(seconds/DT);i++){s.tick++;releaseWater(s,{drop:true});s.n+=speed*DT;}
  const falling=s.parcels.reduce((l,p)=>l+p.litres,0),cue=s.letGo,contact=s.fronts[0].cells.slice();
  for(let i=0;i<90;i++){s.tick++;releaseWater(s,controls);s.n+=speed*DT;}
  near(s.water+s.released,CAPACITY,1e-6);near(s.released,s.credited+s.spilled,1e-6);assert.equal(s.letGo,false);
  return {t:prediction.life,range:prediction.impact.n-prediction.n,falling,cue,contact,litres:s.fronts[0].cells.map(Math.round),out:s.out};
}
function testDrop(seconds,speed,offset=0,lateral=0){const s=startFlight();s.water=CAPACITY;return pass(s,seconds,speed,offset,lateral);}
const exact=testDrop(1.75,40);
near(exact.t,.948,.002);near(exact.range,28.45,.07);near(40*exact.t-exact.range,9.48,.05);
assert.deepEqual(exact.litres,[240,240,220]);assert.equal(exact.cue,true);near(exact.falling,379,7);
assert.equal(exact.contact.filter(v=>v>=200-1e-7).length,1);
const early=testDrop(1.6,40),fast=testDrop(1.55,50),late=testDrop(1.75,40,10),side=testDrop(1.75,40,0,16);
assert.deepEqual(early.litres,[240,240,160]);assert.equal(early.cue,false);
for(const volume of fast.litres)near(volume,192,7);assert.equal(fast.out,0);
assert.ok(late.litres[0]<200);assert.deepEqual(side.litres,[0,0,0]);
const retry=startFlight();retry.water=CAPACITY;pass(retry,1.60,40);pass(retry,.40,40,48);assert.equal(retry.out,1);pass(retry,.40,40,48);assert.equal(retry.out,1);
console.log('Ballistics and cue',JSON.stringify({exact,early,fast,late,side}));

const lake=startFlight();Object.assign(lake,{n:0,y:.3,speed:39,scoop:1});
for(let i=0;i<240;i++)scoopWater(lake,{scoop:true});assert.equal(lake.water,3000);
for(let i=0;i<40;i++)scoopWater(lake,{scoop:true});assert.equal(lake.scoops,1);
scoopWater(lake,controls);lake.water=2700;scoopWater(lake,{scoop:true});assert.equal(lake.scoops,2);
lake.n=220;scoopWater(lake,{scoop:true});lake.n=0;scoopWater(lake,{scoop:true});assert.equal(lake.scoops,3);
lake.y=1.6;scoopWater(lake,{scoop:true});lake.y=.4;scoopWater(lake,{scoop:true});assert.equal(lake.scoops,4);
for(const [speed,bank,gear,hint] of [[31,0,0,'ADD POWER'],[46,0,0,'SLOW DOWN'],[39,10,0,'LEVEL WINGS'],[39,0,1,'RETRACT GEAR']]){
  const l=startFlight();Object.assign(l,{n:0,y:.5,speed,bank,gear,scoop:1});scoopWater(l,{scoop:true});assert.equal(l.water,0);assert.equal(l.scoopHint,hint);
}
const light=startFlight(),heavy=startFlight();heavy.water=3000;
for(let i=0;i<180;i++){advanceFlight(light,{...controls,nose:.6});advanceFlight(heavy,{...controls,nose:.6});}
assert.ok(light.y>heavy.y);assert.ok(heavy.stallSpeed>light.stallSpeed);
const stall=startFlight();Object.assign(stall,{speed:23,power:.08,throttle:.08,y:100});
for(let i=0;i<120;i++)advanceFlight(stall,{...controls,roll:.7});assert.ok(stall.stalled);assert.ok(stall.bank>20);assert.ok(stall.pitch<0);
for(let i=0;i<320;i++)advanceFlight(stall,{...controls,nose:-.2,throttle:1});assert.equal(stall.stalled,false);
const glide=startFlight();Object.assign(glide,{fuel:0,power:0,y:100});for(let i=0;i<120;i++)advanceFlight(glide,controls);assert.ok(glide.n>-750&&glide.y<99);
const turn=startFlight();for(let i=0;i<630;i++)advanceFlight(turn,{...controls,roll:35/53});assert.ok(turn.fuel<96&&turn.heading>70);
console.log('Scoop re-entry, loaded climb, stall recovery, glide and fuel',JSON.stringify({scoops:lake.scoops,lightHeight:light.y,loadedHeight:heavy.y,recoveredSpeed:stall.speed,glideHeight:glide.y,turnFuel:turn.fuel}));

const ring=startFlight();Object.assign(ring,{n:1068.9,y:22});step(ring,controls);assert.equal(ring.out,0);
const lift=startFlight('WATER LIFT');Object.assign(lift,{n:684.8,y:37,x:0,water:2390});step(lift,controls);assert.equal(lift.passedDam,false);assert.ok(lift.lowLoad);
Object.assign(lift,{n:684.8,water:2400});step(lift,controls);assert.ok(lift.passedDam);step(lift,{...controls,drop:true});assert.equal(lift.passedDam,false);
const crash=startFlight();Object.assign(crash,{n:-400,x:1250,y:3.95,heading:270});surfaceContact(crash,controls);assert.equal(crash.result,'Gear-up landing');
const restart=startFlight();assert.equal(restart.fuel,96);assert.equal(restart.parcels.length+restart.scoops+restart.water+restart.gear+restart.out,0);assert.equal(restart.result,'');
for(const [name,hz] of [['fire-run',30],['fire-run',144],['water-lift',75]]){
  const tape=JSON.parse(readFileSync(new URL('../replays/'+name+'.json',import.meta.url)));const s=startFlight(tape.mission);
  let idx=0,row=null,acc=0;
  while(s.running&&s.tick<tape.end){
    acc+=1/hz;
    while(acc>=DT&&s.running&&s.tick<tape.end){if(tape.changes[idx]?.[0]===s.tick)row=tape.changes[idx++];
      const [,roll,nose,throttle,scoop,drop,brake,gear,view]=row;step(s,{roll,nose,throttle,scoop,drop,brake,gear,view});acc-=DT;}
  }
  assert.equal(s.won,true);assert.equal(s.tick,tape.end);assert.equal(s.scoops,1);near(s.fuel,tape.events.at(-1).fuel,.006);
  console.log('Replay',name,hz+' Hz',s.tick,s.result);
}

const drill=startFlight(),drillTape=JSON.parse(readFileSync(new URL('../replays/fire-run.json',import.meta.url)));
let segment=0,lastInput,stage='outbound',eastOffset=0,crossed=false;
while(drill.running && drill.tick<24000){
  let u;
  if(stage==='outbound'){
    if(drillTape.changes[segment]?.[0]===drill.tick)lastInput=drillTape.changes[segment++];
    const [,roll,nose,throttle,scoop]=lastInput;
    u={...controls,roll,nose,throttle,scoop};
    if(drill.n>1070){assert.equal(drill.out,0);stage='east';}
  }else if(stage==='east'){
    u=track(drill,90,1150-drill.n,28,39);
    u.drop=drill.water>0;
    if(drill.x>410){eastOffset=drill.x+175;stage='south';}
  }else if(stage==='south'){
    u=track(drill,180,eastOffset-drill.x,28,39);
    if(drill.n < -535)stage='west';
  }else if(stage==='west'){
    u=track(drill,270,drill.n+750,23,39);
    if(drill.x<198)stage='refill';
  }else if(stage==='refill'){
    u=track(drill,0,drill.x,drill.n<-500?23:.39,38.8);
    u.scoop=drill.n>-240;
    if(drill.water>=CAPACITY){assert.equal(drill.scoops,2);stage='repeat';}
  }else{
    u=track(drill,0,drill.x,15.35,38.9);
    const impact=drill.prediction.impact.n;
    u.drop=impact>=900&&impact<971;
    if(drill.out){crossed=true;break;}
  }
  step(drill,u);
}
assert.ok(crossed,JSON.stringify({stage,eastOffset,tick:drill.tick,x:drill.x,n:drill.n,y:drill.y,result:drill.result,water:drill.water,cells:drill.fronts[0].cells}));
console.log('Missed exit ring, returned to lake, refilled and extinguished the missed front',drill.tick,drill.scoops,drill.fuel.toFixed(2)+' L fuel');
