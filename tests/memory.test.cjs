const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const dir=path.join(__dirname,'..');
const recall=require('../memory-recall.js');
const facts='Main sport: Lacrosse\nPosition: Attack\nMusic: Jazz\nSchool: Example';
assert.match(recall.select(facts,'What is my main sport?'),/Main sport: Lacrosse/);
assert.match(recall.select(facts,'What position do I play?'),/Position: Attack/);
assert.doesNotMatch(recall.select(facts,'What position do I play?'),/Music/);
assert.equal(recall.select(facts,'What is 2 + 2?'),'');
assert.equal(recall.select(facts,'music',0),'');
const source=fs.readFileSync(path.join(dir,'app.js'),'utf8');
const init=source.slice(source.indexOf('let memoryReady ='),source.indexOf('function golemMemory()'));
async function boot(disk,cache={}) {
  const storage={getItem:k=>Object.hasOwn(cache,k)?cache[k]:null,setItem:(k,v)=>cache[k]=v};
  const context={
    localStorage:storage,GOLEM_STARTER_MEMORY:['Main sport: Lacrosse'],GOLEM_SYSTEM_MEMORY:['Style: concise'],
    window:{golemMemoryStore:{load:async()=>disk.p??null,loadSystem:async()=>disk.s??null}},
    persistGolemMemory:v=>{disk.p=v;cache['golem.memory']=v;},
    persistGolemSystemMemory:v=>{disk.s=v;cache['golem.system.memory']=v;}
  };
  vm.createContext(context);
  await vm.runInContext(init+'\n;memoryReady',context);
  return disk;
}
(async()=>{
  const disk=await boot({});
  assert.equal(disk.p,'Main sport: Lacrosse');
  disk.p='Main sport: Tennis';disk.s='Style: direct';
  await boot(disk);
  assert.equal(disk.p,'Main sport: Tennis');assert.equal(disk.s,'Style: direct');
  disk.p='';disk.s='';
  await boot(disk);
  assert.equal(disk.p,'');assert.equal(disk.s,'');
  console.log('Memory recall and restart tests passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
