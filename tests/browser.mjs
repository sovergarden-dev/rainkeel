import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';

const repo=fileURLToPath(new URL('../',import.meta.url));
const [rootArg='game',shotArg='screenshots',scratchArg]=process.argv.slice(2);
if(!scratchArg)throw Error('Specify a scratch directory for the isolated Chrome profile');
const site=resolve(rootArg),shots=resolve(shotArg),scratch=resolve(scratchArg);
mkdirSync(scratch,{recursive:true});mkdirSync(shots,{recursive:true});
const profile=mkdtempSync(join(scratch,'chrome-'));
const errors=[],external=[],badFiles=[];
const server=createServer((req,res)=>{
  const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const f=resolve(site,'.'+(p==='/'?'/index.html':p));
  if(!f.startsWith(site+sep)){res.writeHead(403).end();return;}
  try{const b=readFileSync(f);res.writeHead(200,{'Content-Type':{'.html':'text/html','.css':'text/css','.js':'text/javascript'}[extname(f)]||'application/octet-stream'}).end(b);}
  catch{badFiles.push(p);res.writeHead(404).end();}
}).listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const chrome=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-background-networking','--no-first-run','--disable-default-apps','--disable-extensions','--hide-scrollbars','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
const ended=once(chrome,'exit');
let socket;
try {
  const browser=await new Promise((ok,no)=>{
    let buf='';const timer=setTimeout(()=>no(Error('Chrome did not open DevTools')),20000);
    chrome.stderr.on('data',c=>{buf=(buf+c).slice(-8000);const m=buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//);if(m){clearTimeout(timer);ok(m[1]);}});
    chrome.once('error',no);
  });
  const tabs=await(await fetch('http://127.0.0.1:'+browser+'/json/list')).json();
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await once(socket,'open');
  let seq=0;const pending=new Map();
  const call=(method,params={})=>new Promise((ok,no)=>{
    const id=++seq;const timer=setTimeout(()=>{pending.delete(id);no(Error('Chrome timeout '+method));},30000);
    pending.set(id,res=>{clearTimeout(timer);res.error?no(Error(res.error.message)):ok(res.result);});
    socket.send(JSON.stringify({id,method,params}));
  });
  socket.addEventListener('message',e=>{
    const msg=JSON.parse(e.data);if(msg.id){pending.get(msg.id)?.(msg);pending.delete(msg.id);return;}
    const p=msg.params;
    if(msg.method==='Runtime.exceptionThrown')errors.push(p.exceptionDetails.exception?.description||p.exceptionDetails.text);
    if(msg.method==='Runtime.consoleAPICalled' && ['error','warning'].includes(p.type))errors.push(p.args.map(a=>a.value??a.description).join(' '));
    if(msg.method==='Log.entryAdded' && p.entry.level==='error')errors.push(p.entry.text);
    if(msg.method==='Fetch.requestPaused'){
      const url=p.request.url;
      if(url.startsWith(origin+'/')||url.startsWith('data:'))void call('Fetch.continueRequest',{requestId:p.requestId});
      else{external.push(url);void call('Fetch.failRequest',{requestId:p.requestId,errorReason:'BlockedByClient'});}
    }
  });
  const js=async expression=>{const q=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(q.exceptionDetails)throw Error(q.exceptionDetails.exception?.description||q.exceptionDetails.text);return q.result.value;};
  await call('Runtime.enable');await call('Log.enable');await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  await call('Fetch.enable',{patterns:[{urlPattern:'*'}]});await call('Page.navigate',{url:origin+'/'});
  for(let tries=0;!await js('Boolean(window.rainkeel)');tries++){if(tries>150||errors.length)throw Error('Game did not start '+errors.join(' / '));await sleep(100);}
  assert.equal(await js("document.querySelector('canvas').getContext('webgl2').getParameter(7938).includes('WebGL 2')"),true);
  const key=async(code,down)=>call('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key:code});
  await key('ArrowRight',true);await sleep(400);await key('ArrowRight',false);assert.ok((await js('rainkeel.status()')).bank>0);
  await call('Input.dispatchMouseEvent',{type:'mousePressed',x:500,y:300,button:'left',buttons:1,clickCount:1});
  await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:410,y:300,button:'left',buttons:1});
  await sleep(600);await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:410,y:300,button:'left',buttons:0,clickCount:1});assert.ok((await js('rainkeel.status()')).bank<0);
  await js("window.dispatchEvent(new Event('blur'))");assert.equal((await js('rainkeel.status()')).paused,true);
  await key('KeyP',true);await key('KeyP',false);assert.equal((await js('rainkeel.status()')).paused,false);
  const checkpoint=async tick=>js('rainkeel.advanceTo('+tick+')');
  for(const id of ['fire-run','water-lift']){
    const tape=JSON.parse(readFileSync(join(repo,'replays',id+'.json')));
    await js('rainkeel.loadReplay('+JSON.stringify(tape)+')');
    const moments=id==='fire-run'?[['01-drop.jpg',tape.marks.drop],['03-landing.jpg',tape.marks.landing]]:[['02-scoop.jpg',tape.marks.scoop]];
    for(const [name,tick] of moments){
      const state=await checkpoint(tick);assert.equal(state.tick,tick);
      if(name==='01-drop.jpg'){assert.equal(state.letGo,true);assert.equal(state.fires,1);}
      if(name==='03-landing.jpg'){assert.ok(state.touchdown);assert.equal(state.fires,3);}
      if(name==='02-scoop.jpg')assert.ok(state.water>0&&state.water<2400);
      await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
      let bytes;
      for(const quality of [90,85,80,72,65]){const pic=await call('Page.captureScreenshot',{format:'jpeg',quality,fromSurface:true});bytes=Buffer.from(pic.data,'base64');if(bytes.length<=250000)break;}
      assert.ok(bytes.length<=262144);writeFileSync(join(shots,name),bytes);
      console.log(name,bytes.length,JSON.stringify(state));
    }
    const final=await checkpoint(tape.end);assert.equal(final.won,true);assert.equal(final.scoops,1);
    console.log(id,final.tick,final.result);
  }
  await call('Emulation.setDeviceMetricsOverride',{width:800,height:560,deviceScaleFactor:1,mobile:false});
  await key('KeyR',true);await key('KeyR',false);assert.equal((await js('rainkeel.status()')).scoops,0);
  assert.equal(await js('document.querySelector("canvas").width'),800);
  await js("rainkeel.loadReplay({version:1,mission:'FIRE RUN',end:600,changes:[[0,0,-1,0,0,0,0,0,0]]})");
  const crash=await checkpoint(600);assert.ok(crash.result&& !crash.won);
  await key('KeyR',true);await key('KeyR',false);
  const fresh=await js('rainkeel.status()');assert.deepEqual([fresh.result,fresh.water,fresh.scoops,fresh.fires,fresh.gear],['',0,0,0,false]);
  console.log('Crash and retry',crash.result,'fresh dispatch',fresh.mission);
  console.log('Chrome',await js('navigator.userAgent'),'HTTP failures',badFiles,'blocked external requests',external,'runtime errors',errors);
  assert.deepEqual([badFiles,external,errors],[[],[],[]]);
}finally{
  socket?.close();chrome.kill();await ended;server.closeAllConnections();server.close();
  rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:180});
}
