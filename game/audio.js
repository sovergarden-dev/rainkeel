export function createAudio() {
  let context,engine,gain,air,water,last=false,muted=false;
  function start(){
    if(context){if(context.state==='suspended')context.resume();return;}
    context=new AudioContext();
    engine=context.createOscillator();engine.type='sawtooth';
    const low=context.createBiquadFilter();low.type='lowpass';low.frequency.value=190;
    gain=context.createGain();gain.gain.value=0;engine.connect(low).connect(gain).connect(context.destination);engine.start();
    const noise=context.createBuffer(1,context.sampleRate*2,context.sampleRate),a=noise.getChannelData(0);
    for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    const source=context.createBufferSource();source.buffer=noise;source.loop=true;
    air=context.createGain();air.gain.value=0;water=context.createBiquadFilter();water.type='bandpass';water.frequency.value=1300;
    source.connect(water).connect(air).connect(context.destination);source.start();
  }
  return {start,toggle(){muted=!muted;return muted;},update(s){
    if(!context)return;
    const now=context.currentTime,active=!muted&&!s.paused&&s.running;
    engine.frequency.setTargetAtTime(29+55*s.power,now,.1);
    gain.gain.setTargetAtTime(active?.045*s.power:0,now,.09);
    water.frequency.setTargetAtTime(s.scooping?620:s.dropOpen?1700:2800,now,.11);
    air.gain.setTargetAtTime(active?(s.dropOpen?.14:s.scooping&&s.water<3000?.1:s.speed*.00025):0,now,.09);
    const signal=!!s.touchdown||!s.running||s.stalled;
    if(signal&&!last&&!muted){const ch=context.createOscillator(),g=context.createGain();ch.frequency.value=s.stalled?230:480;g.gain.setValueAtTime(.045,now);g.gain.exponentialRampToValueAtTime(.001,now+.18);ch.connect(g).connect(context.destination);ch.start();ch.stop(now+.19);}
    last=signal;
  }};
}
