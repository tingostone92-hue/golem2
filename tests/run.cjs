const {spawnSync}=require('node:child_process');
const path=require('node:path');
for(const name of ['memory.test.cjs','computer-model.test.cjs','gemini-config.test.cjs','golem-planner-core.test.js','golem-calendar-core.test.js','studio.test.cjs','studio-ui.test.cjs']){
  const r=spawnSync(process.execPath,[path.join(__dirname,name)],{stdio:'inherit'});
  if(r.status!==0)process.exitCode=1;
}
