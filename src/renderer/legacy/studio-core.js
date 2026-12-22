/* Project and research records used by the Golem workspace center. */
((root,factory)=>{
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GolemStudioCore=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  let serial=0;
  const id=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+(++serial).toString(36);
  const now=()=>new Date().toISOString();
  const text=(v,max=4000)=>String(v??'').trim().slice(0,max);
  const empty=()=>({version:1,projects:[],tasks:[],sources:[],workflows:[],documents:[],agents:[]});
  const requireText=(v,name,max)=>{const s=text(v,max);if(!s)throw new Error(name+' is required.');return s;};
  const event=(action,detail='')=>({at:now(),action,detail:text(detail)});
  function project(title,notes=''){
    return {id:id(),title:requireText(title,'Project name',160),notes:text(notes,20000),created:now()};
  }
  function task(title,steps,projectId=''){
    const items=(Array.isArray(steps)?steps:String(steps||'').split('\n')).map(x=>text(x,500)).filter(Boolean).slice(0,100);
    if(!items.length)throw new Error('Add at least one step.');
    return {id:id(),title:requireText(title,'Task name',160),projectId:text(projectId,100),
      status:'draft',steps:items.map(label=>({id:id(),label,done:false})),created:now(),
      completed:null,history:[event('created')]};
  }
  const transitions={draft:['start','cancel'],running:['pause','stop','cancel','fail'],
    paused:['resume','stop','cancel'],stopped:['retry','cancel'],failed:['retry','cancel'],cancelled:['retry'],done:['retry']};
  function changeTask(item,action,detail=''){
    if(!transitions[item.status]?.includes(action))throw new Error('That action is unavailable for this task.');
    if(action==='fail'&&!text(detail))throw new Error('Describe the issue before recording it.');
    const status={start:'running',pause:'paused',resume:'running',stop:'stopped',cancel:'cancelled',retry:'running',fail:'failed'}[action];
    const next={...item,status,completed:null,steps:item.steps.map(s=>({...s})),
      history:[...item.history,event(action,detail)]};
    if(action==='retry'&&item.status==='done')next.steps.forEach(s=>s.done=false);
    return next;
  }
  function markStep(item,stepId,done){
    if(item.status!=='running')throw new Error('Start or resume the task first.');
    if(!item.steps.some(s=>s.id===stepId))throw new Error('Step not found.');
    const steps=item.steps.map(s=>s.id===stepId?{...s,done:!!done}:{...s});
    const finished=steps.every(s=>s.done);
    return {...item,steps,status:finished?'done':'running',completed:finished?now():null,
      history:[...item.history,event(done?'step completed':'step reopened',steps.find(s=>s.id===stepId).label),
        ...(finished?[event('completed')]:[])]};
  }
  function source(title,url,notes='',projectId=''){
    let parsed;try{parsed=new URL(url);}catch{throw new Error('Enter a valid source URL.');}
    if(!['https:','http:'].includes(parsed.protocol))throw new Error('Use an HTTP or HTTPS source URL.');
    return {id:id(),title:requireText(title,'Source title',200),url:parsed.href,
      notes:text(notes,20000),projectId:text(projectId,100),created:now()};
  }
  function workflow(title,steps){
    const labels=(Array.isArray(steps)?steps:String(steps||'').split('\n')).map(x=>text(x,500)).filter(Boolean).slice(0,100);
    if(!labels.length)throw new Error('Add at least one workflow step.');
    return {id:id(),title:requireText(title,'Workflow name',160),steps:labels,created:now()};
  }
  function document(title,body='',projectId=''){
    return {id:id(),title:requireText(title,'Document name',160),body:String(body||'').slice(0,100000),
      projectId:text(projectId,100),created:now(),updated:now(),revisions:[]};
  }
  function revise(doc,title,body){
    return {...doc,title:requireText(title,'Document name',160),body:String(body||'').slice(0,100000),updated:now(),
      revisions:[...doc.revisions,{title:doc.title,body:doc.body,at:now()}].slice(-10)};
  }
  function agent(title,objective,workflowId,frequency='daily',time='09:00'){
    if(!['daily','weekly','document'].includes(frequency))throw new Error('Choose a schedule.');
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('Choose a valid time.');
    const a={id:id(),title:requireText(title,'Agent name',160),objective:requireText(objective,'Objective',2000),
      workflowId:text(workflowId,100),frequency,time,enabled:false,next:null,history:[]};
    a.next=nextRun(a,new Date());return a;
  }
  function nextRun(a,from){
    if(a.frequency==='document')return null;
    const [h,m]=a.time.split(':').map(Number),d=new Date(from);
    d.setHours(h,m,0,0);
    if(d<=from)d.setDate(d.getDate()+(a.frequency==='weekly'?7:1));
    return d.toISOString();
  }
  function runAgents(state,at=new Date(),trigger='schedule',only=''){
    const next={...state,tasks:[...state.tasks],agents:[]};let count=0;
    for(const original of state.agents||[]){
      const a={...original,history:[...original.history]};
      const due=only?a.id===only:trigger==='document'?a.frequency==='document':
        a.frequency!=='document'&&a.next&&new Date(a.next)<=at;
      if((a.enabled||only)&&due){
        const w=state.workflows.find(x=>x.id===a.workflowId);
        const t=task(a.title+' · '+at.toLocaleDateString(),w?.steps||[a.objective]);
        next.tasks.push(t);a.history.push({at:at.toISOString(),taskId:t.id,trigger:only?'manual':trigger});
        a.history=a.history.slice(-100);a.next=nextRun(a,at);count++;
      }
      next.agents.push(a);
    }
    return {state:next,count};
  }
  function replace(list,item){return list.map(x=>x.id===item.id?item:x);}
  function removeProject(state,projectId){
    return {...state,projects:state.projects.filter(x=>x.id!==projectId),
      tasks:state.tasks.map(x=>x.projectId===projectId?{...x,projectId:''}:x),
      sources:state.sources.map(x=>x.projectId===projectId?{...x,projectId:''}:x),
      documents:(state.documents||[]).map(x=>x.projectId===projectId?{...x,projectId:''}:x)};
  }
  function report(state,projectId=''){
    const project=state.projects.find(x=>x.id===projectId);
    const lines=['# '+(project?.title||'Golem research report'),''];
    if(project?.notes)lines.push(project.notes,'');
    const sources=state.sources.filter(x=>!projectId||x.projectId===projectId);
    lines.push('## Sources','');
    sources.forEach((s,i)=>lines.push((i+1)+'. ['+s.title+']('+s.url+')',s.notes||'No notes recorded.',''));
    if(!sources.length)lines.push('No sources recorded.','');
    const tasks=state.tasks.filter(x=>!projectId||x.projectId===projectId);
    lines.push('## Tasks','');
    tasks.forEach(t=>{lines.push('### '+t.title+' ('+t.status+')');t.steps.forEach(s=>lines.push('- ['+(s.done?'x':' ')+'] '+s.label));lines.push('');});
    lines.push('## Documents','');
    (state.documents||[]).filter(d=>!projectId||d.projectId===projectId).forEach(d=>lines.push('### '+d.title,d.body,''));
    return lines.join('\n');
  }
  function restore(value){
    if(!value||value.version!==1||!['projects','tasks','sources','workflows'].every(k=>Array.isArray(value[k])&&value[k].length<=2000))
      throw new Error('This is not a supported workspace backup.');
    const str=(x,n=4000)=>typeof x==='string'&&x.length<=n;
    const base=x=>x&&str(x.id,100)&&x.id&&str(x.title,200)&&str(x.created,100);
    if(!value.projects.every(x=>base(x)&&str(x.notes,20000))||
      !value.tasks.every(x=>base(x)&&Object.hasOwn(transitions,x.status)&&str(x.projectId,100)&&
        Array.isArray(x.steps)&&x.steps.length>0&&x.steps.length<=100&&x.steps.every(s=>s&&str(s.id,100)&&str(s.label,500)&&typeof s.done==='boolean')&&
        Array.isArray(x.history)&&x.history.every(e=>e&&str(e.at,100)&&str(e.action,100)&&str(e.detail)))||
      !value.sources.every(x=>{try{return base(x)&&str(x.notes,20000)&&str(x.projectId,100)&&['http:','https:'].includes(new URL(x.url).protocol);}catch{return false;}})||
      !value.workflows.every(x=>base(x)&&Array.isArray(x.steps)&&x.steps.length>0&&x.steps.length<=100&&x.steps.every(s=>str(s,500))))
      throw new Error('The backup contains invalid records.');
    const result=JSON.parse(JSON.stringify(value));
    result.documents=result.documents||[];
    if(!Array.isArray(result.documents)||result.documents.length>1000||!result.documents.every(x=>
      base(x)&&str(x.body,100000)&&str(x.projectId,100)&&str(x.updated,100)&&Array.isArray(x.revisions)&&
      x.revisions.length<=10&&x.revisions.every(r=>r&&str(r.title,200)&&str(r.body,100000)&&str(r.at,100))))
      throw new Error('The backup contains invalid documents.');
    result.agents=result.agents||[];
    if(!Array.isArray(result.agents)||result.agents.length>200||!result.agents.every(a=>
      a&&str(a.id,100)&&str(a.title,160)&&str(a.objective,2000)&&str(a.workflowId,100)&&
      ['daily','weekly','document'].includes(a.frequency)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)&&
      typeof a.enabled==='boolean'&&(a.next===null||str(a.next,100))&&Array.isArray(a.history)&&a.history.length<=100&&
      a.history.every(h=>h&&str(h.at,100)&&str(h.taskId,100)&&str(h.trigger,100))))
      throw new Error('The backup contains invalid agents.');
    return result;
  }
  return {empty,project,task,changeTask,markStep,source,workflow,document,revise,agent,nextRun,runAgents,replace,removeProject,report,restore,transitions,text};
});
