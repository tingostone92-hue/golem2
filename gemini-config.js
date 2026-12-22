/* Shared Gemini settings for every AI task. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GolemGemini=api.create(root.localStorage);
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const defaultModel='gemini-3.5-flash-lite';
  function create(storage){
    const read=k=>{try{return storage.getItem(k)||'';}catch{return '';}};
    return {
      get:()=>({provider:'gemini',model:read('golem.gemini.model')||defaultModel,key:read('golem.gemini.key')}),
      save:(key,model)=>{
        if(key.trim())storage.setItem('golem.gemini.key',key.trim());
        else storage.removeItem('golem.gemini.key');
        storage.setItem('golem.gemini.model',model.trim()||defaultModel);
      }
    };
  }
  return {create,defaultModel};
});
