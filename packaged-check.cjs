// Non-interactive smoke checks for the packaged runtime.
async function check(root){
  const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
  const C=require('./studio-core.js'),D=require('./document-tools.js'),P=require('./ai-providers.cjs');
  const checks=[];
  for(const f of ['index.html','studio.js','studio.css','memory-view.js','penthouse.js','planner-core.js'])
    assert.ok(fs.existsSync(path.join(root,f)),f+' missing');
  checks.push('application files');
  let t=C.task('Check',['Review']);t=C.changeTask(t,'start');t=C.markStep(t,t.steps[0].id,true);
  assert.equal(t.status,'done');checks.push('task lifecycle');
  assert.match(await D.importOffice(D.word('Test','Hello'),'docx'),/Hello/);checks.push('Office import');
  const pdf=require('./pdf-text.cjs');assert.match(await pdf.extract(D.pdf('Test','Hello PDF')),/Hello PDF/);
  checks.push('PDF extraction');
  const req=P.bodyFor(P.resolve({provider:'ollama'}),{model:'test'},[{role:'user',content:'Hello'}]);
  assert.equal(req.path,'/api/chat');checks.push('provider request');
  return {ok:true,runtime:process.versions,checks};
}
module.exports={check};
