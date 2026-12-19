import { CAPACITY, RAD, RUNWAY, clamp, terrain, toKnots } from './state.js';
import { objective } from './missions.js';

export function instruments(actions) {
  const el=Object.fromEntries([...document.querySelectorAll('[id]')].map(node=>[node.id,node]));
  const set=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  el.menuButton.onclick=actions.pause;el.resume.onclick=actions.pause;el.retry.onclick=actions.retry;
  el.sound.onclick=actions.mute;el.menu.oncancel=e=>{e.preventDefault();actions.pause();};
  for(const btn of document.querySelectorAll('[data-mission]'))btn.onclick=()=>actions.restart(btn.dataset.mission);
  el.replay.onchange=async()=>{try{actions.load(JSON.parse(await el.replay.files[0].text()));}catch(err){set(el.report,err.message);}finally{el.replay.value='';}};
  return {sound(muted){set(el.sound,muted?'Sound off':'Sound on');},draw(s){
    const paused=s.paused||!s.running;
    if(paused && !el.menu.open)el.menu.showModal();if(!paused && el.menu.open)el.menu.close();
    if(paused){set(el.menuTitle,s.running?'Flight paused':s.result);set(el.report,s.running?'Resume this sortie or choose a mission.':s.out+' fires out · '+Math.round(s.water)+' L aboard · '+s.scoops+' scoop'+(s.scoops===1?'':'s'));el.resume.hidden=!s.running;}
    const target=objective(s),dist=Math.hypot(s.x-target.x,s.n-target.n),heading=(Math.round(s.heading)%360+360)%360;
    set(el.mission,s.mission);set(el.objective,target.label+' · '+(dist>=1000?(dist/1000).toFixed(1)+' km':Math.round(dist)+' m'));
    set(el.hdg,String(heading).padStart(3,'0')+'°');el.ticks.style.transform='translateX(-'+(s.heading%10)*1.2+'px)';
    set(el.alt,''+Math.max(0,Math.round(s.y-terrain(s.x,s.n))));set(el.spd,''+Math.round(toKnots(s.speed)));
    el.needle.style.left=clamp((toKnots(s.speed)-50)/60*100,0,100)+'%';
    set(el.progress,s.mission==='FIRE RUN'?'FIRES OUT  '+s.out+'/3':s.passedDam?'DAM RING  ✓':'LIFT  2,400 L');
    set(el.fuel,Math.ceil(s.fuel)+' L');set(el.thr,Math.round(s.throttle*100)+'%');
    const home=Math.hypot(RUNWAY.east-s.x,RUNWAY.north-s.n)/Math.max(12,s.speed)*(.17+.65*s.power**2);
    set(el.home,'HOME ≈ '+Math.ceil(home)+' L');set(el.gear,s.gearDown?'GEAR DOWN':'GEAR UP');
    set(el.water,Math.round(s.water).toLocaleString('en-US'));set(el.cue,s.letGo?'LET GO':'');el.fill.style.width=s.water/CAPACITY*100+'%';
    set(el.scoops,s.scoops+' SCOOP'+(s.scoops===1?'':'S'));
    set(el.waterStatus,s.dropOpen?'VALVE OPEN':s.scooping&&s.water<CAPACITY?'INTAKE OPEN':s.water>=CAPACITY?'TANK FULL':'VALVE CLOSED');
    const angle=(Math.atan2(target.x-s.x,target.n-s.n)/RAD+360)%360;
    let hint='';
    if(s.stalled && !s.onRunway)hint='STALL · lower nose, add power';
    else if(s.lowLoad)hint='LOAD SHORT · refill and cross dam again';
    else if(s.onRunway)hint='B · brake';
    else if(s.scoop>.1&&s.water<CAPACITY)hint=s.scoopHint||'SCOOPING · hold 68–84 KT';
    else if(s.skim && s.water>=CAPACITY)hint='TANK FULL · raise nose to climb';
    else if(!s.scoops&&s.time<9)hint='↓ Descend to the buoys   ·   Hold Shift to scoop';
    else if(!s.scoops && Math.abs(s.x)<70 && Math.abs(s.n)<250)hint='SHIFT · scoop at 68–84 KT';
    else if(s.water>0 && dist<380 && s.mission==='FIRE RUN' && s.out<3 && !s.dropOpen)hint='SPACE · hold to drop';
    else if(dist>380)hint='STEER '+String(Math.round(angle)%360).padStart(3,'0')+'°';
    set(el.hint,hint);
  }};
}
