import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, htmlFacts, resolveGamePath, sourceImports } from '../vendor/makefun-game.ts';

const repo=fileURLToPath(new URL('../',import.meta.url)),[sha,first,second]=process.argv.slice(2);
assert.match(sha,/^[a-f0-9]{40}$/);
const git=(...args)=>execFileSync('git',args,{cwd:repo,maxBuffer:64*1024*1024});
const hash=data=>createHash('sha256').update(data).digest('hex');
function inventory(root) {
  const entries=new Map();
  function walk(parent){
    for(const name of readdirSync(join(root,parent)).sort()){
      const path=parent?parent+'/'+name:name,full=join(root,path),stat=lstatSync(full);
      assert.ok(stat.isDirectory()||stat.isFile(),'Special file '+path);
      entries.set(path,stat.isDirectory()?null:readFileSync(full));
      if(stat.isDirectory())walk(path);
    }
  }
  walk('');
  return entries;
}
const a=inventory(resolve(first)),b=inventory(resolve(second));
assert.deepEqual([...a.keys()],[...b.keys()]);
let total=0,gameBytes=0,gameEntries=0,gamePaths=0;
for(const [p,data] of a){
  assert.deepEqual(data,b.get(p),p);
  if(p.startsWith('game/')){gameEntries++;gamePaths=Math.max(gamePaths,Buffer.byteLength(p.slice(5)));if(data)gameBytes+=data.length;}
  if(!data)continue;
  total+=data.length;
  if(p!=='dossier.json')assert.deepEqual(data,git('show',sha+':'+p),p);
}
assert.ok(a.size<=1000&&total<=67108864&&gameEntries<=993&&gameBytes<=50331648&&gamePaths<=1000&&a.get('game/index.html').length<=1048576);
const facts=htmlFacts(a.get('game/index.html').toString());
const reached=new Set(['index.html']);
function visit(ref,from){
  if(ref.startsWith('data:'))return;
  const p=resolveGamePath(ref,from);assert.ok(p&&a.get('game/'+p),'Bad reference '+ref+' from '+from);
  if(reached.has(p))return;
  reached.add(p);
  if(/\.m?js$/.test(p))for(const s of sourceImports(a.get('game/'+p).toString()))visit(s,p);
}
assert.equal(facts.importMaps.length,0);
for(const s of facts.scripts){assert.ok(s.src);visit(s.src,'index.html');}
for(const l of facts.links)visit(l.href,'index.html');
for(const r of facts.resources)visit(r.src,'index.html');
for(const p of a.keys())if(p.startsWith('game/')&&/\.m?js$/.test(p)){assert.ok(reached.has(p.slice(5)),p);execFileSync(process.execPath,['--check',join(first,p)]);}
const caps={text_max_bytes:163840,screenshots:{max:4,max_bytes:262144},game_max_files:993,game_max_bytes:50331648,game_path_max_bytes:1000};
const raw=a.get('dossier.json');assert.ok(raw.length<=1572864);
assert.deepEqual(Buffer.from(buildDossier(first,caps)),raw);
const d=JSON.parse(raw),shots=JSON.parse(git('show',sha+':shots.json'));
assert.deepEqual(d.images.map(im=>im.name),shots.map(s=>s.file));
for(const [i,im] of d.images.entries()){
  const data=Buffer.from(im.base64,'base64'),shot=shots[i];
  assert.ok(data.length<=262144);assert.deepEqual(data,a.get('screenshots/'+im.name));assert.equal(hash(data),im.sha256);
  const tape=JSON.parse(git('show',sha+':'+shot.replay));assert.ok(Object.values(tape.marks).includes(shot.tick));
  console.log(im.name,data.length,im.sha256);
}
const root=git('rev-list','--max-parents=0',sha).toString().trim();
assert.match(root,/^[a-f0-9]{40}$/);
const owner={wallet:'A34D7Pex4WhaDBm6SPYnKZi4pHYN3dsrfs9d9sxjmk74'};
for(const rev of [sha,root])assert.deepEqual(JSON.parse(git('show',rev+':.makefun/owner.json')),owner);
const vendor=hash(git('show',sha+':vendor/makefun-game.ts'));
assert.equal(vendor,'dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129');
console.log(JSON.stringify({sha,root,vendor,gameEntries,gameBytes,gamePaths,indexBytes:a.get('game/index.html').length,outputEntries:a.size,outputBytes:total,dossierBytes:raw.length,dossierHash:hash(raw),sourceBytes:Buffer.byteLength(d.text),reachable:[...reached],checks:['game_files','references','screenshots','dossier_matches','js_parses']},null,2));
