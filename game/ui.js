import { CAPACITY, RAD, RUNWAY, clamp, terrain, toKnots } from './state.js';
import { objective } from './missions.js';
import { intakeSpeedBand } from './water.js';

function dropReadout(s) {
  if (s.mission !== 'FIRE RUN' || s.onRunway || !s.forecasts) return null;
  const recent = s.lastExtinguished;
  const justOut = recent && s.tick - recent.tick < 95;
  const fronts = s.forecasts;
  const ready = fronts.findIndex(front => front.enough);
  const plume = fronts.findIndex(front => front.falling > 0 && front.cells.some(cell => !cell.complete));
  const aimed = s.impactFront >= 0 && fronts[s.impactFront].cells.some(cell => !cell.complete);
  let index = ready >= 0 ? ready : s.dropOpen && aimed ? s.impactFront : plume;
  if (index < 0 && justOut) index = recent.front;
  if (index < 0 && !s.dropOpen && !s.parcels.length) return null;
  if (index < 0) {
    const closest = s.fronts.reduce((best, front, i) => {
      const distance = Math.hypot(s.x-front.x,s.n-front.n);
      return distance < best.distance && fronts[i].cells.some(cell => !cell.complete) ? { i, distance } : best;
    }, { i: -1, distance: Infinity });
    index = closest.i;
  }
  const forecast = fronts[index];
  const out = forecast?.cells.every(cell => cell.complete);
  const action = out ? 'FRONT OUT' : s.letGo ? 'CLOSE VALVE' : s.dropOpen ? aimed ? 'KEEP DROPPING' : 'REALIGN PASS' : 'VALVE CLOSED';
  return { action, forecast, out, front:s.fronts[index] };
}

export function instruments(actions) {
  const el=Object.fromEntries([...document.querySelectorAll('[id]')].map(node=>[node.id,node]));
  const set=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  el.menuButton.onclick=actions.pause;el.resume.onclick=actions.pause;el.retry.onclick=actions.retry;
  el.sound.onclick=actions.mute;el.menu.oncancel=e=>{e.preventDefault();actions.pause();};
  for(const btn of document.querySelectorAll('[data-mission]'))btn.onclick=()=>actions.restart(btn.dataset.mission);
  el.replay.onchange=async()=>{try{actions.load(JSON.parse(await el.replay.files[0].text()));}catch(err){set(el.report,err.message);}finally{el.replay.value='';}};
  const strips=Array.from({length:3},()=>{
    const strip=document.createElement('i');
    strip.innerHTML='<span></span><b></b><em>✓</em>';
    el.strips.append(strip);
    return strip;
  });
  return {sound(muted){set(el.sound,muted?'Sound off':'Sound on');},draw(s,dam){
    const paused=s.paused||!s.running;
    if(paused && !el.menu.open)el.menu.showModal();if(!paused && el.menu.open)el.menu.close();
    if(paused){set(el.menuTitle,s.running?'Flight paused':s.result);set(el.report,s.running?'Resume this sortie or choose a mission.':s.out+' fires out · '+Math.round(s.water)+' L aboard · '+s.scoops+' scoop'+(s.scoops===1?'':'s'));el.resume.hidden=!s.running;}
    const drop=dropReadout(s),target=drop?.front ?? objective(s);
    const dist=Math.hypot(s.x-target.x,s.n-target.n),heading=(Math.round(s.heading)%360+360)%360;
    set(el.mission,s.mission);set(el.objective,s.onRunway?'Runway 27 · rollout':(target.name ?? target.label)+' · '+(dist>=1000?(dist/1000).toFixed(1)+' km':Math.round(dist)+' m'));
    set(el.hdg,String(heading).padStart(3,'0')+'°');el.ticks.style.transform='translateX(-'+Math.round((s.heading%10)*1.2)+'px)';
    set(el.alt,''+Math.max(0,Math.round(s.y-terrain(s.x,s.n))));set(el.spd,''+Math.round(toKnots(s.speed)));
    const speed=toKnots(s.speed);
    el.needle.style.left=clamp((speed-50)/60*100,0,100)+'%';
    el.speedStrip.classList.toggle('intake',s.scoop>.1 && !s.onRunway);
    el.speedStrip.dataset.range=intakeSpeedBand(speed);
    const landed=Boolean(s.touchdown);
    set(el.progress,s.mission==='FIRE RUN'?(landed?s.out+' FIRES OUT':'FIRES OUT '+s.out+'/3'):s.passedDam?'DAM CLEARED':'DAM AHEAD');
    el.damGuide.hidden=!dam || dam.radius>=31 || landed;
    if(!el.damGuide.hidden){
      el.damGuide.style.left=dam.x+'px';el.damGuide.style.top=dam.y+'px';
      el.damGuide.style.width=el.damGuide.style.height=Math.max(57,2*dam.radius+8)+'px';
      el.damGuide.style.opacity=clamp((31-dam.radius)/9,0,1);
    }
    set(el.fuel,Math.ceil(s.fuel)+' L');set(el.thr,Math.round(s.throttle*100)+'%');
    const home=Math.hypot(RUNWAY.east-s.x,RUNWAY.north-s.n)/Math.max(12,s.speed)*(.17+.65*s.power**2);
    set(el.home,'HOME ≈ '+Math.ceil(home)+' L');set(el.gear,s.gearDown?'GEAR DOWN':'GEAR UP');
    set(el.water,Math.round(s.water).toLocaleString('en-US'));el.fill.style.width=s.water/CAPACITY*100+'%';
    set(el.scoops,s.scoops+' SCOOP'+(s.scoops===1?'':'S'));
    const delivery=s.mission==='WATER LIFT';
    el.fill.parentElement.classList.toggle('delivery',delivery);
    const loadText=s.water<2400?' / 2,400 L':' L · LOAD MET';
    set(el.waterStatus,delivery ? Math.round(s.water).toLocaleString('en-US')+loadText : '');
    el.fill.parentElement.parentElement.classList.toggle('cargo',delivery);
    el.dropReadout.hidden=!drop;
    if(drop){
      set(el.cue,drop.action);el.dropReadout.classList.toggle('ready',s.letGo);
      const falling=drop.forecast?.falling ?? 0;
      set(el.falling,drop.out && !falling?'ALL STRIPS WET':falling===0?'0 L ON TARGET':Math.round(falling)+' L FALLING');
      strips.forEach((strip,i)=>{
        const cell=drop.forecast?.cells[i];
        strip.children[0].style.width=(cell?.wet ?? 0)*100+'%';
        strip.children[1].style.width=(cell?.incoming ?? 0)*100+'%';
        strip.children[2].hidden=!cell?.complete;
      });
    }
    el.contactReadout.hidden=!landed || s.tick-s.touchdown.tick>210;
    if(!el.contactReadout.hidden)set(el.descent,Math.abs(s.touchdown.descent).toFixed(1)+' m/s ↓');
    const angle=(Math.atan2(target.x-s.x,target.n-s.n)/RAD+360)%360;
    let hint='';
    if(s.stalled && !s.onRunway)hint='STALL · lower nose, add power';
    else if(s.lowLoad)hint='LOAD SHORT · refill and cross dam again';
    else if(s.onRunway)hint=el.contactReadout.hidden?'B · brake':'';
    else if(drop)hint='';
    else if(s.scoop>.1&&s.water<CAPACITY)hint=s.scoopHint||'SCOOPING · hold 68–84 KT';
    else if(s.skim && s.water>=CAPACITY)hint='TANK FULL · raise nose to climb';
    else if(!s.scoops&&s.time<9)hint='↓ Descend to the buoys   ·   Hold Shift to scoop';
    else if(!s.scoops && Math.abs(s.x)<70 && Math.abs(s.n)<250)hint='SHIFT · scoop at 68–84 KT';
    else if(s.water>0 && dist<380 && s.mission==='FIRE RUN' && s.out<3 && !s.dropOpen)hint='SPACE · hold to drop';
    else if(dist>380)hint='STEER '+String(Math.round(angle)%360).padStart(3,'0')+'°';
    set(el.hint,hint);
  }};
}
