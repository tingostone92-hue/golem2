const test=require('node:test');
const assert=require('node:assert/strict');
const G=require('../gemini-config.js');
test('shared Gemini settings preserve existing keys and model',()=>{
  const data=new Map([['golem.gemini.key','existing']]);
  const c=G.create({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)});
  assert.deepEqual(c.get(),{provider:'gemini',model:G.defaultModel,key:'existing'});
  c.save(' new-key ',' custom-model ');
  assert.deepEqual(c.get(),{provider:'gemini',model:'custom-model',key:'new-key'});
  c.save('','');assert.equal(c.get().key,'');assert.equal(c.get().model,G.defaultModel);
});
