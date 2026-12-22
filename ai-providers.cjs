// Model transports. Providers return text and tool proposals for display to the caller.
const specs={
  ollama:{label:'Ollama',base:'http://127.0.0.1:11434',kind:'ollama'},
  openai:{label:'OpenAI',base:'https://api.openai.com/v1',kind:'compatible'},
  openrouter:{label:'OpenRouter',base:'https://openrouter.ai/api/v1',kind:'compatible'},
  custom:{label:'Compatible endpoint',base:'',kind:'compatible'},
  anthropic:{label:'Anthropic',base:'https://api.anthropic.com/v1',kind:'anthropic'},
  gemini:{label:'Google Gemini',base:'https://generativelanguage.googleapis.com/v1beta',kind:'gemini'}
};
function resolve(config={}){
  const spec=specs[config.provider];
  if(!spec)throw new Error('Choose a supported provider.');
  let base=spec.base;
  if(config.provider==='custom'){
    let url;try{url=new URL(config.base);}catch{throw new Error('Enter a valid API base URL.');}
    if(!['http:','https:'].includes(url.protocol))throw new Error('Use an HTTP or HTTPS API base URL.');
    base=url.href;
  }
  const key=String(config.key||'');
  if(config.provider!=='ollama'&&config.provider!=='custom'&&!key)throw new Error('Enter an API key for this session.');
  const headers={'Content-Type':'application/json'};
  if(key&&spec.kind==='compatible')headers.Authorization='Bearer '+key;
  if(spec.kind==='anthropic'){headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';}
  if(spec.kind==='gemini')headers['x-goog-api-key']=key;
  return {...spec,base:base.replace(/\/+$/,''),headers};
}
async function checked(response){
  if(!response.ok)throw new Error('Provider returned HTTP '+response.status+'. Check the model and provider settings.');
  return response;
}
async function models(config,signal,fetcher=fetch){
  const p=resolve(config);
  const r=await checked(await fetcher(p.base+(p.kind==='ollama'?'/api/tags':'/models'),{headers:p.headers,signal}));
  const data=await r.json();
  if(p.kind==='ollama')return (data.models||[]).map(m=>({id:m.name,capabilities:[]}));
  if(p.kind==='gemini')return (data.models||[]).filter(m=>m.supportedGenerationMethods?.includes('generateContent'))
    .map(m=>({id:m.name.replace(/^models\//,''),capabilities:[]}));
  return (data.data||[]).map(m=>({id:m.id,capabilities:[]}));
}
async function capabilities(config,signal,fetcher=fetch){
  const p=resolve(config);
  if(p.kind!=='ollama')return {known:false,items:[]};
  const r=await checked(await fetcher(p.base+'/api/show',{method:'POST',headers:p.headers,
    body:JSON.stringify({model:config.model}),signal}));
  return {known:true,items:(await r.json()).capabilities||[]};
}
function assembleTools(parts){
  const calls=new Map();
  for(const part of parts){
    const index=part.index??calls.size;
    if(part.function){
      const f=part.function,entry=calls.get(index)||{id:'',name:'',arguments:''};
      entry.id=part.id||entry.id;entry.name+=f.name||'';
      entry.arguments+=f.arguments==null?'':typeof f.arguments==='string'?f.arguments:JSON.stringify(f.arguments);
      calls.set(index,entry);
    }else if(part.type==='tool_use'){
      calls.set(index,{id:part.id||'',name:part.name||'',arguments:JSON.stringify(part.input||{} )});
    }else if(part.partial_json!=null){
      const entry=calls.get(index)||{id:'',name:'',arguments:''};
      if(entry.arguments==='{}')entry.arguments='';
      entry.arguments+=part.partial_json;calls.set(index,entry);
    }else if(part.name){
      calls.set(index,{id:'',name:part.name,arguments:JSON.stringify(part.args||{})});
    }
  }
  return [...calls.values()].map(x=>{let args=x.arguments;try{args=JSON.parse(args||'{}');}catch{}return {...x,arguments:args};});
}
function imagePart(image){
  const m=String(image||'').match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  return m?{mime:m[1],data:m[2]}:null;
}
function bodyFor(p,config,messages,options={}){
  const model=String(config.model||'').trim();
  if(!model)throw new Error('Choose a model first.');
  const clean=(Array.isArray(messages)?messages:[]).filter(m=>['system','user','assistant'].includes(m.role))
    .map(m=>({role:m.role,content:String(m.content||'').slice(0,60000),image:imagePart(m.image)}));
  if(!clean.length)throw new Error('Add a message first.');
  const system=clean.filter(m=>m.role==='system').map(m=>m.content).join('\n');
  const rest=clean.filter(m=>m.role!=='system');
  const tools=Array.isArray(options.tools)?options.tools:undefined;
  if(p.kind==='ollama'){
    const body={model,stream:true,messages:clean.map(m=>({role:m.role,content:m.content,...(m.image?{images:[m.image.data]}:{})}))};
    if(tools)body.tools=tools;
    if(typeof options.think==='boolean')body.think=options.think;
    return {path:'/api/chat',body,format:'ndjson'};
  }
  if(p.kind==='compatible'){
    const body={model,stream:true,messages:clean.map(m=>({role:m.role,content:m.image?
      [{type:'text',text:m.content},{type:'image_url',image_url:{url:'data:'+m.image.mime+';base64,'+m.image.data}}]:m.content}))};
    if(tools)body.tools=tools;
    if(['low','medium','high'].includes(options.reasoning))body.reasoning_effort=options.reasoning;
    return {path:'/chat/completions',body,format:'sse'};
  }
  if(p.kind==='anthropic'){
    const body={model,stream:true,max_tokens:4096,system,messages:rest.map(m=>({role:m.role,content:[
      ...(m.image?[{type:'image',source:{type:'base64',media_type:m.image.mime,data:m.image.data}}]:[]),
      {type:'text',text:m.content}]}))};
    if(tools)body.tools=tools.map(t=>({name:t.function.name,description:t.function.description,input_schema:t.function.parameters}));
    return {path:'/messages',body,format:'sse'};
  }
  const body={contents:rest.map(m=>({role:m.role==='assistant'?'model':'user',parts:[
    {text:m.content},...(m.image?[{inlineData:{mimeType:m.image.mime,data:m.image.data}}]:[])]})),
    ...(system?{systemInstruction:{parts:[{text:system}]}}:{})};
  if(tools)body.tools=[{functionDeclarations:tools.map(t=>({name:t.function.name,description:t.function.description,parameters:t.function.parameters}))}];
  return {path:'/models/'+encodeURIComponent(String(config.model).replace(/^models\//,''))+':streamGenerateContent?alt=sse',body,format:'sse'};
}
function unpack(kind,item){
  if(item.error)throw new Error('The provider reported a response error.');
  if(kind==='ollama')return {text:item.message?.content||'',tools:item.message?.tool_calls||[]};
  if(kind==='compatible'){
    const d=item.choices?.[0]?.delta||{};
    return {text:d.content||'',tools:d.tool_calls||[]};
  }
  if(kind==='anthropic'){
    const d=item.delta||{};
    return {text:d.type==='text_delta'?d.text||'':'',tools:item.content_block?.type==='tool_use'?[{...item.content_block,index:item.index}]:
      d.type==='input_json_delta'?[{index:item.index,partial_json:d.partial_json}]:[]};
  }
  const parts=item.candidates?.[0]?.content?.parts||[];
  return {text:parts.map(p=>p.text||'').join(''),tools:parts.filter(p=>p.functionCall).map(p=>p.functionCall)};
}
async function* records(response,format){
  const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',data=[];
  function parse(line){try{return JSON.parse(line);}catch{throw new Error('The provider returned an invalid stream.');}}
  try{
    while(true){
      const {value,done}=await reader.read();
      pending+=decoder.decode(value||new Uint8Array(),{stream:!done});
      const lines=pending.split(/\r?\n/);pending=lines.pop()||'';
      if(done&&pending)lines.push(pending);
      for(const line of lines){
        if(format==='ndjson'){if(line.trim())yield parse(line);continue;}
        if(line.startsWith('data:'))data.push(line.slice(5).trimStart());
        else if(!line&&data.length){const joined=data.join('\n');data=[];if(joined!=='[DONE]')yield parse(joined);}
      }
      if(done)break;
    }
    if(data.length&&data.join('\n')!=='[DONE]')yield parse(data.join('\n'));
  }finally{reader.releaseLock();}
}
async function* chat(config,messages,options={},signal,fetcher=fetch){
  const p=resolve(config),request=bodyFor(p,config,messages,options);
  const response=await checked(await fetcher(p.base+request.path,{method:'POST',headers:p.headers,
    body:JSON.stringify(request.body),signal}));
  for await(const item of records(response,request.format)){
    const chunk=unpack(p.kind,item);
    if(chunk.text||chunk.tools.length)yield chunk;
  }
}
module.exports={specs,resolve,models,capabilities,assembleTools,bodyFor,records,unpack,chat};
