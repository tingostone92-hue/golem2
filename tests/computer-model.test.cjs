const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../app.js'),'utf8');
const functions=source.slice(source.indexOf('function compModel()'),source.indexOf('/* ---------- Computer mode'));
function setup(reply,profile=null){
  const calls=[];
  const window={GolemGemini:{get:()=>profile||{provider:'gemini',model:'gemini-3.5-flash-lite',key:'test'}},GolemAI:{profile:()=>profile,chat:async (...args)=>{calls.push(args);return {text:reply};},cancel:async()=>{}}};
  const context=vm.createContext({window,Error,JSON,Promise,String});
  vm.runInContext(functions,context);
  return {context,calls};
}
test('computer planning uses the shared Gemini model',()=>{
  const {context}=setup('');
  assert.equal(context.compModel().provider,'gemini');
  assert.equal(context.compModel().model,'gemini-3.5-flash-lite');
});
test('computer mode uses its own selected model and parses fenced JSON',async()=>{
  const profile={provider:'gemini',model:'test-vision',key:'test'};
  const {context,calls}=setup('```json\n{\"action\":{\"type\":\"done\"}}\n```',profile);
  const r=await context.compJson('test');
  assert.equal(r.action.type,'done');assert.equal(calls[0][0],profile);
});
test('invalid computer response and cancellation are reported',async()=>{
  const {context}=setup('not json');
  await assert.rejects(context.compJson('test'),e=>e.code==='invalid_json');
  await assert.rejects(context.compJson('test',{signal:{aborted:true}}),e=>e.code==='cancelled');
});
