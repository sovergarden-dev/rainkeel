import { clamp, neutralInput } from './state.js';

export function flightControls(canvas, actions) {
  const keys=new Set();
  let stick=null, roll=0,nose=0,valve=false,gear=false,view=false,wheel=0;
  function clear(){keys.clear();stick=null;roll=0;nose=0;valve=false;gear=false;view=false;wheel=0;}
  const accepted=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight','Space','KeyW','KeyS','KeyG','KeyB','KeyC','KeyP','Escape','KeyR','KeyM'];
  window.addEventListener('keydown',e=>{
    if(!accepted.includes(e.code)||e.target.tagName==='INPUT')return;
    e.preventDefault();actions.audio();
    if(!e.repeat){
      if(e.code==='KeyP'||e.code==='Escape'){actions.pause();return;}
      if(e.code==='KeyR'){actions.retry();return;}
      if(e.code==='KeyM')actions.mute();
      if(e.code==='KeyG')gear=true;if(e.code==='KeyC')view=true;
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{e.preventDefault();wheel=clamp(wheel-Math.sign(e.deltaY)*12,-30,30);},{passive:false});
  canvas.addEventListener('pointerdown',e=>{actions.audio();canvas.setPointerCapture(e.pointerId);if(e.button===0)stick=[e.clientX,e.clientY];if(e.button===2)valve=true;});
  canvas.addEventListener('pointermove',e=>{
    if(!stick)return;
    const axis=v=>Math.abs(v)<6?0:clamp((v-Math.sign(v)*6)/80,-1,1);
    roll=axis(e.clientX-stick[0]);nose=axis(stick[1]-e.clientY);
  });
  canvas.addEventListener('pointerup',e=>{if(e.button===0){stick=null;roll=0;nose=0;}if(e.button===2)valve=false;});
  canvas.addEventListener('pointercancel',clear);
  window.addEventListener('blur',()=>{clear();actions.blur();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clear();actions.blur();}});
  return {clear,read(){
    const u=neutralInput();
    u.roll=clamp(roll+Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')),-1,1);
    u.nose=clamp(nose+Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown')),-1,1);
    u.throttle=clamp(Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+Math.sign(wheel),-1,1);
    u.scoop=keys.has('ShiftLeft')||keys.has('ShiftRight');u.drop=keys.has('Space')||valve;u.brake=keys.has('KeyB');u.gear=gear;u.view=view;
    gear=false;view=false;wheel-=Math.sign(wheel);return u;
  }};
}
