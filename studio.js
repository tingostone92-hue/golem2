/* Workspace Center. Changes are stored locally in Golem's browser profile. */
(() => {
  'use strict';
  const C=window.GolemStudioCore,transport=window.golemAITransport;
  const storage='golem.studio.v1',modelStore='golem.models.v1';
  const providers={ollama:'Ollama',openai:'OpenAI',anthropic:'Anthropic',gemini:'Google Gemini',
    openrouter:'OpenRouter',custom:'Compatible endpoint'};
  const roles={conversation:'Conversation',research:'Research',coding:'Coding',documents:'Documents',
    computer:'Computer planning',voice:'Voice'};
  const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}};
  let studioPrefs={theme:'warm',density:'comfortable',notify:true,...load('golem.studio.prefs.v1',{})};
  const pendingKey='golem.memory.pending.v1',labelKey='golem.memory.labels.v1',suggestKey='golem.memory.suggest.v1',
    metaKey='golem.memory.meta.v1';
  const memoryKey=(kind,line)=>JSON.stringify([kind,line]);
  window.GolemMemoryReview={
    describe:(kind,line)=>{
      const k=memoryKey(kind,line),labels=load(labelKey,{}),meta=load(metaKey,{})[k]||{};
      return {classification:labels[k]||'unclassified',origin:meta.origin||'Existing memory',
        importance:meta.importance||1,expires:meta.expires||''};
    },
    offer:notes=>{
      if(localStorage.getItem(suggestKey)==='off'||!Array.isArray(notes))return;
      const pending=load(pendingKey,[]),existing=new Set(golemMemory().split('\n').map(x=>x.trim().toLowerCase()));
      for(const n of notes){const value=String(n||'').trim().slice(0,350);
        if(value&&!existing.has(value.toLowerCase())&&!pending.some(x=>x.toLowerCase()===value.toLowerCase()))pending.push(value);}
      localStorage.setItem(pendingKey,JSON.stringify(pending.slice(-100)));
    },
    retrieve:query=>{
      const meta=load(metaKey,{}),today=new Date().toISOString().slice(0,10);
      const eligible=golemMemory().split('\n').map(x=>x.trim()).filter(x=>{
        const expires=meta[memoryKey('personal',x)]?.expires;return x&&(!expires||expires>=today);
      }).join('\n');
      const matches=window.GolemRecall?.select(eligible,query,32)||'';
      return window.GolemMemoryReview.annotate(matches.split('\n').filter(Boolean).sort((a,b)=>
        (meta[memoryKey('personal',b)]?.importance||1)-(meta[memoryKey('personal',a)]?.importance||1)).slice(0,8).join('\n'));
    },
    annotate:lines=>{
      const labels=load(labelKey,{});
      return String(lines||'').split('\n').filter(Boolean).map(line=>{
        const type=labels[memoryKey('personal',line)]||'unclassified';
        return '['+type+'] '+line;
      }).join('\n');
    }
  };
  let state;try{state=C.restore(load(storage,C.empty()));}catch{state=C.empty();}
  let profiles=load(modelStore,{}),keys={},current=null,activeRequest='',tab='overview',newDrafts=0;
  const save=()=>localStorage.setItem(storage,JSON.stringify(state));
  const saveModels=()=>localStorage.setItem(modelStore,JSON.stringify(profiles));
  const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
  let voicePrefs={mode:'standard',speak:false,rate:1,volume:0.8,voice:'',wake:'Hey Golem',...load('golem.voice.v2',{})};
  let recognizer=null,listening=false,utterance=null,restartTimer=0;
  const voiceStatus=document.createElement('p');voiceStatus.className='gs-muted';voiceStatus.textContent='Microphone off';
  const voiceIndicator=document.createElement('button');voiceIndicator.type='button';voiceIndicator.className='gs-launch';
  voiceIndicator.textContent='Listening · Stop';voiceIndicator.hidden=true;voiceIndicator.onclick=stopVoice;
  function stopVoice(){
    listening=false;clearTimeout(restartTimer);
    if(recognizer){try{recognizer.abort();}catch{}recognizer=null;}
    if('speechSynthesis' in window)speechSynthesis.cancel();
    utterance=null;voiceStatus.textContent='Microphone off';
    voiceIndicator.hidden=true;
  }
  function speak(text){
    if(!('speechSynthesis' in window)||!text)return;
    speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(String(text).slice(0,12000));
    u.rate=Number(voicePrefs.rate);u.volume=Number(voicePrefs.volume);
    const available=speechSynthesis.getVoices().filter(v=>v.localService||voicePrefs.cloud);
    u.voice=available.find(v=>v.voiceURI===voicePrefs.voice)||available[0]||null;
    if(!u.voice){voiceStatus.textContent='No available local voice. Choose a voice or enable browser services.';return;}
    utterance=u;u.onend=u.onerror=()=>{if(utterance===u)utterance=null;};speechSynthesis.speak(u);
  }
  function startVoice(){
    const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Recognition)throw new Error('Browser speech recognition is unavailable. Use the existing Talk button for dictation.');
    if(!voicePrefs.cloud)throw new Error('Enable browser speech service permission first.');
    stopVoice();listening=true;const r=new Recognition();recognizer=r;r.lang=navigator.language||'en-US';
    r.continuous=voicePrefs.mode!=='standard';r.interimResults=false;
    r.onspeechstart=()=>{if(utterance){speechSynthesis.cancel();utterance=null;}};
    r.onresult=async e=>{
      for(let i=e.resultIndex;i<e.results.length;i++){
        if(!e.results[i].isFinal)continue;
        let value=e.results[i][0].transcript.trim();if(!value)continue;
        if(voicePrefs.mode==='background'){
          const wake=String(voicePrefs.wake||'Hey Golem').toLowerCase(),at=value.toLowerCase().indexOf(wake);
          if(at<0)continue;value=value.slice(at+wake.length).replace(/^[ ,.!?]+/,'').trim();if(!value)continue;
        }
        if(voicePrefs.mode==='standard'){
          const box=document.getElementById('cmd');box.value=(box.value+' '+value).trim();box.focus();stopVoice();
        }else{
          if(busy){await window.GolemAI.cancel().catch(()=>{});for(let k=0;k<30&&busy;k++)await new Promise(r=>setTimeout(r,100));}
          if(!busy)sendGolem(value);
        }
      }
    };
    r.onerror=e=>{stopVoice();voiceStatus.textContent='Listening stopped · '+e.error;};
    r.onend=()=>{if(listening&&recognizer===r&&voicePrefs.mode!=='standard'){
      restartTimer=setTimeout(()=>{try{r.start();}catch{stopVoice();}},300);
    }else{listening=false;voiceStatus.textContent='Microphone off';}};
    r.start();voiceStatus.textContent='Listening · '+voicePrefs.mode;voiceIndicator.hidden=false;
  }
  window.GolemVoice={speakingEnabled:()=>!!voicePrefs.speak,reply:speak,stop:stopVoice};
  const active=()=>window.GolemGemini.get();
  async function chat(_config,messages,onText=()=>{},options={}){
    const config=active();
    if(!config.key)throw new Error('Add your Gemini API key in Workspace Center > Models.');
    if(activeRequest)throw new Error('A model request is already running. Stop it or wait for it to finish.');
    const id=uid();activeRequest=id;let text='';
    const off=transport.onChunk(p=>{if(p.id===id){text+=p.text;onText(text);}});
    try{return await transport.chat({id,config,messages,options});}
    finally{off();if(activeRequest===id)activeRequest='';}
  }
  window.GolemAI={active,profile:active,chat,cancel:()=>activeRequest?transport.cancel(activeRequest):Promise.resolve()};
  async function draft(role,instruction,content,preview,options={},image=''){
    const config=active(role);
    const result=await chat(config,[{role:'system',content:instruction},
      {role:'user',content,...(image?{image}:{})}],partial=>{preview.textContent=partial;},options);
    preview.textContent=result.text||JSON.stringify(result.tools,null,2);
    return result;
  }
  const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=value;return n;};
  const button=(label,fn,cls='gs-btn')=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;};
  const field=(label,control)=>{const l=el('label','gs-field');l.append(el('span','',label),control);return l;};
  const input=(placeholder='',value='')=>{const n=el('input');n.placeholder=placeholder;n.value=value;return n;};
  const area=(placeholder='',value='')=>{const n=el('textarea');n.placeholder=placeholder;n.value=value;n.rows=4;return n;};
  const select=(entries,value)=>{const n=el('select');for(const [k,v] of Object.entries(entries))n.add(new Option(v,k));if(value!=null)n.value=value;return n;};
  const row=(...children)=>{const n=el('div','gs-row');n.append(...children);return n;};
  const card=(title,subtitle)=>{const n=el('article','gs-card');n.append(el('h3','',title));if(subtitle)n.append(el('p','gs-muted',subtitle));return n;};
  const status=el('p','gs-status');status.setAttribute('role','status');
  const tell=m=>{status.textContent=m;};
  function persist(message){save();render();tell(message||'Saved locally.');}
  function safely(fn){return (...args)=>{try{const r=fn(...args);if(r?.catch)r.catch(e=>tell(e.message));}catch(e){tell(e.message);}};}
  function download(name,content,type='text/plain'){
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function projectOptions(){return Object.fromEntries([['','No project'],...state.projects.map(p=>[p.id,p.title])]);}
  function projectName(id){return state.projects.find(p=>p.id===id)?.title||'General';}
  const dialog=el('dialog','gs-dialog'),shell=el('div','gs-shell'),head=el('header','gs-head');
  const title=el('div');title.append(el('div','gs-kicker','GOLEM / WORKSPACE'),el('h2','','Workspace Center'));
  head.append(title,row(button('Stop model',safely(async()=>{await window.GolemAI.cancel();tell('Stop requested.');})),
    button('Close',()=>dialog.close())));
  const nav=el('nav','gs-nav'),body=el('section','gs-body');
  nav.setAttribute('aria-label','Workspace sections');
  shell.append(head,nav,body,status);dialog.append(shell);document.body.append(dialog);
  const sections={overview:'Overview',projects:'Projects',tasks:'Tasks',research:'Research',
    documents:'Documents',memory:'Memory',models:'Models',voice:'Voice',workflows:'Workflows',agents:'Agents',settings:'Settings'};
  function go(t){tab=t;render();tell('');}
  function render(){
    nav.replaceChildren(...Object.entries(sections).map(([k,v])=>{
      const b=button(v,()=>go(k),'gs-tab'+(tab===k?' selected':''));b.setAttribute('aria-current',tab===k?'page':'false');return b;
    }));
    dialog.dataset.theme=studioPrefs.theme;dialog.dataset.density=studioPrefs.density;
    body.replaceChildren();({overview,projects,tasks,research:researchView,documents,memory,models,voice,workflows,agents,settings}[tab])();
  }
  function overview(){
    const hero=el('div','gs-hero'),copy=el('div');
    copy.append(el('div','gs-kicker','COMMAND CENTER'),el('h2','','Your workspace'),
      el('p','gs-muted','Projects, research and task records stay on this device.'),
      row(button('Create project',()=>go('projects')),button('Open task board',()=>go('tasks'))));
    const art=el('div','gs-orbit');art.setAttribute('aria-hidden','true');art.append(el('span','','G'));
    hero.append(copy,art);body.append(hero);
    const grid=el('div','gs-grid');
    for(const [label,count,dest] of [['Projects',state.projects.length,'projects'],
      ['Active tasks',state.tasks.filter(t=>['running','paused'].includes(t.status)).length,'tasks'],
      ['Sources',state.sources.length,'research'],['Documents',state.documents.length,'documents'],
      ['Workflows',state.workflows.length,'workflows'],['Agents',state.agents.length,'agents']]){
      const c=card(label);c.append(el('strong','gs-number',count),button('Open',()=>go(dest)));grid.append(c);
    }
    body.append(grid);
    const recent=card('Recent activity');
    const events=state.tasks.flatMap(t=>t.history.map(h=>({...h,title:t.title})))
      .sort((a,b)=>b.at.localeCompare(a.at)).slice(0,6);
    if(!events.length)recent.append(el('p','gs-muted','Task updates will appear here.'));
    for(const e of events)recent.append(el('p','gs-muted',new Date(e.at).toLocaleString()+' · '+e.title+' · '+e.action));
    body.append(recent);
    const c=card('Golem rooms','Open the existing views from your headquarters.');
    c.append(row(button('Memory Tree',()=>{dialog.close();location.hash='#memory-tree';}),
      button('Planner',()=>{dialog.close();location.hash='#planner';}),
      button('Penthouse',()=>{dialog.close();location.hash='#home';})));
    body.append(c);
    const b=card('Workspace backup','Export project, task, source and workflow records.');
    const file=input();file.type='file';file.accept='.json,application/json';file.hidden=true;
    file.onchange=safely(async()=>{const f=file.files[0];if(!f)return;if(f.size>10000000)throw new Error('Backup is too large.');
      const next=C.restore(JSON.parse(await f.text()));
      if(confirm('Replace workspace records with this backup?')){state=next;persist('Workspace restored.');}file.value='';});
    b.append(row(button('Export JSON',()=>download('golem-workspace.json',JSON.stringify(state,null,2),'application/json')),
      button('Restore JSON',()=>file.click()),file,
      button('Export report',()=>download('golem-report.md',C.report(state),'text/markdown'))));body.append(b);
  }
  function projects(){
    body.append(el('h2','','Projects'),el('p','gs-muted','Keep instructions, tasks and source notes together.'));
    const form=el('form','gs-card gs-form'),name=input('Project name'),notes=area('Project instructions and notes');
    form.append(field('Name',name),field('Instructions',notes),button('Create project',safely(()=>{
      state.projects.push(C.project(name.value,notes.value));persist('Project created.');
    })));form.onsubmit=e=>e.preventDefault();body.append(form);
    for(const p of state.projects){
      const c=card(p.title,'Created '+new Date(p.created).toLocaleDateString()),n=input('',p.title),a=area('',p.notes);
      c.append(field('Name',n),field('Instructions',a),row(button('Save',safely(()=>{
        if(!n.value.trim())throw new Error('Enter a project name.');p.title=n.value.trim().slice(0,160);p.notes=a.value.slice(0,20000);persist();
      })),button('Export report',()=>download('golem-project.md',C.report(state,p.id),'text/markdown')),
      button('Remove',()=>{if(confirm('Remove this project? Its tasks and sources will remain in General.')){
        state=C.removeProject(state,p.id);persist('Project removed.');}},'gs-btn danger')));body.append(c);
    }
  }
  function tasks(){
    body.append(el('h2','','Task board'),el('p','gs-muted','Track steps and decisions. Check off work as you complete it.'));
    const c=card('New task'),name=input('Task name'),steps=area('One step per line'),project=select(projectOptions()),
      tool=input();tool.type='checkbox';
    c.append(field('Name',name),field('Project',project),field('Steps',steps),field('Use tool calling if supported',tool),
      row(button('Draft steps with AI',safely(async()=>{
        if(!name.value.trim())throw new Error('Enter a task name first.');
        const preview=el('pre','gs-preview','Drafting…');c.append(preview);
        const schema={type:'function',function:{name:'draft_checklist',description:'Propose a checklist for review.',
          parameters:{type:'object',properties:{steps:{type:'array',items:{type:'string'}}},required:['steps']}}};
        const result=await draft('computer','Return a JSON object with a steps array of short strings. Describe a plan only.',
          name.value,preview,tool.checked?{tools:[schema]}:{});
        let parsed=result.tools?.find(t=>t.name==='draft_checklist')?.arguments;
        if(!parsed||typeof parsed!=='object'){try{parsed=JSON.parse(result.text);}catch{throw new Error('The model did not return JSON. Edit the steps manually.');}}
        if(!Array.isArray(parsed.steps)||!parsed.steps.every(x=>typeof x==='string'))throw new Error('No valid steps returned.');
        steps.value=parsed.steps.slice(0,100).join('\n');tell('Review the steps before creating the task.');
      })),button('Create task',safely(()=>{state.tasks.push(C.task(name.value,steps.value,project.value));persist('Task created.');}))));
    body.append(c);
    for(const t of [...state.tasks].reverse()){
      const cardNode=card(t.title,projectName(t.projectId)+' · '+t.status+' · '+t.steps.filter(s=>s.done).length+'/'+t.steps.length+' steps');
      const progress=el('progress');progress.max=t.steps.length;progress.value=t.steps.filter(s=>s.done).length;cardNode.append(progress);
      for(const s of t.steps){
        const check=input();check.type='checkbox';check.checked=s.done;check.disabled=t.status!=='running';
        check.onchange=safely(()=>{state.tasks=C.replace(state.tasks,C.markStep(t,s.id,check.checked));persist('Step updated.');});
        cardNode.append(field(s.label,check));
      }
      cardNode.append(row(...(C.transitions[t.status]||[]).map(action=>button(action[0].toUpperCase()+action.slice(1),safely(()=>{
        const detail=action==='fail'?prompt('Describe the issue')||'':'';
        if(action==='fail'&&!detail)return;
        state.tasks=C.replace(state.tasks,C.changeTask(t,action,detail));persist('Task '+action+'.');
      }))),button('History',()=>{history.hidden=!history.hidden;})));
      const history=el('div','gs-history');history.hidden=true;
      for(const h of t.history)history.append(el('p','',new Date(h.at).toLocaleString()+' · '+h.action+(h.detail?' · '+h.detail:'')));
      cardNode.append(history);body.append(cardNode);
    }
  }
  function researchView(){
    body.append(el('h2','','Research notebook'),el('p','gs-muted','Search Wikipedia, save sources and export cited reports.'));
    const c=card('Search sources'),q=input('Search Wikipedia'),results=el('div','gs-results');
    c.append(field('Search query',q),button('Search Wikipedia',safely(async()=>{
      results.replaceChildren(el('p','gs-muted','Searching…'));
      const list=await transport.search(q.value);results.replaceChildren();
      if(!list.length)results.append(el('p','gs-muted','No results.'));
      for(const r of list){const item=card(r.title,r.excerpt);item.append(el('p','gs-url',r.url),
        button('Save source',safely(()=>{state.sources.push(C.source(r.title,r.url,r.excerpt));persist('Source saved.');})));results.append(item);}
    })),results);body.append(c);
    const manual=card('Add a source'),name=input('Source title'),url=input('https://'),notes=area('Findings, uncertainty and credibility notes'),
      project=select(projectOptions());
    manual.append(field('Title',name),field('URL',url),field('Notes',notes),field('Project',project),
      button('Save source',safely(()=>{state.sources.push(C.source(name.value,url.value,notes.value,project.value));persist('Source saved.');})));
    body.append(manual);
    for(const s of state.sources){
      const item=card(s.title,projectName(s.projectId)+' · '+s.url),a=area('',s.notes);
      item.append(field('Notes',a),row(button('Save notes',()=>{s.notes=a.value.slice(0,20000);persist();}),
        button('Remove',()=>{if(confirm('Remove this source?')){state.sources=state.sources.filter(x=>x.id!==s.id);persist();}},'gs-btn danger')));
      body.append(item);
    }
    const synthesis=card('Research synthesis','Review all generated claims and citations before saving.');
    const topic=input('Report title'),preview=el('pre','gs-preview');
    synthesis.append(field('Title',topic),row(button('Draft report',safely(async()=>{
      if(!state.sources.length)throw new Error('Save at least one source first.');
      const refs=state.sources.map((s,i)=>'['+(i+1)+'] '+s.title+' '+s.url+'\n'+s.notes).join('\n\n');
      await draft('research','Write a report using only the supplied notes. Cite sources with [number]. State uncertainty.',
        (topic.value||'Research report')+'\n\n'+refs,preview);
    })),button('Save as document',safely(()=>{
      if(!preview.textContent.trim())throw new Error('Draft a report first.');
      state.documents.push(C.document(topic.value||'Research report',preview.textContent));runAgents('document');persist('Report saved.');
    }))),preview);body.append(synthesis);
    body.append(button('Export cited report',()=>download('golem-research.md',C.report(state),'text/markdown')));
  }
  function memory(){
    body.append(el('h2','','Memory manager'),el('p','gs-muted','Edit the existing memory lists. Personal and system memory remain separate.'));
    const review=card('Memory suggestions','Review details extracted from chat before adding them to personal memory.');
    const enabled=input();enabled.type='checkbox';enabled.checked=localStorage.getItem(suggestKey)!=='off';
    enabled.onchange=()=>localStorage.setItem(suggestKey,enabled.checked?'on':'off');
    review.append(field('Suggest memories from chat',enabled));
    const pending=load(pendingKey,[]);
    const updatePending=()=>{localStorage.setItem(pendingKey,JSON.stringify(pending));render();};
    for(const [i,note] of pending.entries()){
      review.append(el('p','',note),row(button('Confirm and save',safely(()=>{
        const lines=golemMemory().split('\n').map(x=>x.trim()).filter(Boolean);
        if(!lines.some(x=>x.toLowerCase()===note.toLowerCase()))lines.push(note);
        persistGolemMemory(lines.join('\n'));const labels=load(labelKey,{});
        labels[memoryKey('personal',note)]='confirmed';localStorage.setItem(labelKey,JSON.stringify(labels));
        const meta=load(metaKey,{});meta[memoryKey('personal',note)]={importance:1,origin:'Chat suggestion',expires:''};
        localStorage.setItem(metaKey,JSON.stringify(meta));
        pending.splice(i,1);updatePending();tell('Memory confirmed.');
      })),button('Dismiss',()=>{pending.splice(i,1);updatePending();tell('Suggestion dismissed.');})));
      // Only one suggestion is handled per render so indices stay current.
      if(i>=19)break;
    }
    if(!pending.length)review.append(el('p','gs-muted','No pending suggestions.'));
    body.append(review);
    const search=input('Filter memories');body.append(field('Search',search));
    const list=el('div');body.append(list);
    const meta=load(labelKey,{}),details=load(metaKey,{});
    const key=(kind,line)=>JSON.stringify([kind,line]);
    function draw(){
      list.replaceChildren();
      for(const kind of ['personal','system']){
        const get=kind==='personal'?golemMemory:golemSystemMemory;
        const put=kind==='personal'?persistGolemMemory:persistGolemSystemMemory;
        const lines=get().split('\n').map(x=>x.trim()).filter(Boolean);
        for(const [index,line] of lines.entries()){
          if(!line.toLowerCase().includes(search.value.toLowerCase()))continue;
          const c=card(kind==='personal'?'Personal memory':'System memory'),a=area('',line);
          const label=select({confirmed:'Confirmed',inferred:'Inferred',temporary:'Temporary',unclassified:'Unclassified'},
            meta[key(kind,line)]||'unclassified');
          const info=details[key(kind,line)]||{},importance=select({1:'Normal',2:'High',3:'Highest'},String(info.importance||1)),
            expires=input('',info.expires||'');expires.type='date';
          c.append(field('Content',a),field('Classification',label),field('Importance',importance),field('Expires (optional)',expires),
            el('p','gs-muted','Origin · '+(info.origin||'Existing memory')),row(button('Save',safely(()=>{
            const value=a.value.trim().replace(/\s*\n\s*/g,' ');if(!value)throw new Error('Memory cannot be empty.');
            const fresh=get().split('\n').map(x=>x.trim()).filter(Boolean);
            if(fresh[index]!==line)throw new Error('Memory changed. Refresh and try again.');
            if(fresh.some((x,i)=>i!==index&&x.toLowerCase()===value.toLowerCase()))throw new Error('A matching memory already exists.');
            fresh[index]=value;delete meta[key(kind,line)];meta[key(kind,value)]=label.value;
            delete details[key(kind,line)];details[key(kind,value)]={importance:Number(importance.value),expires:expires.value,origin:info.origin||'User edit'};
            localStorage.setItem(metaKey,JSON.stringify(details));
            localStorage.setItem('golem.memory.labels.v1',JSON.stringify(meta));put(fresh.join('\n'));draw();tell('Memory saved.');
          })),button('Delete',()=>{if(confirm('Delete this memory?')){
            const fresh=get().split('\n').map(x=>x.trim()).filter(Boolean);
            if(fresh[index]!==line){tell('Memory changed. Refresh and try again.');return;}
            fresh.splice(index,1);delete meta[key(kind,line)];localStorage.setItem('golem.memory.labels.v1',JSON.stringify(meta));
            delete details[key(kind,line)];localStorage.setItem(metaKey,JSON.stringify(details));
            put(fresh.join('\n'));draw();tell('Memory deleted.');
          }},'gs-btn danger')));
          list.append(c);
        }
      }
      if(!list.children.length)list.append(el('p','gs-muted','No matching memories.'));
    }
    search.oninput=draw;draw();
    body.append(button('Export memory backup',()=>download('golem-memory.json',JSON.stringify({
      version:1,personal:golemMemory(),system:golemSystemMemory(),labels:meta,details},null,2),'application/json')));
    const file=input();file.type='file';file.accept='.json';file.hidden=true;
    file.onchange=safely(async()=>{const f=file.files[0];if(!f)return;if(f.size>5000000)throw new Error('Backup is too large.');
      const v=JSON.parse(await f.text());if(v.version!==1||typeof v.personal!=='string'||typeof v.system!=='string')throw new Error('Invalid memory backup.');
      if(confirm('Replace personal and system memory with this backup?')){
        persistGolemMemory(v.personal);persistGolemSystemMemory(v.system);
        for(const k of Object.keys(meta))delete meta[k];Object.assign(meta,v.labels||{});
        for(const k of Object.keys(details))delete details[k];Object.assign(details,v.details||{});
        localStorage.setItem(metaKey,JSON.stringify(details));
        localStorage.setItem('golem.memory.labels.v1',JSON.stringify(meta));draw();tell('Memory restored.');
      }file.value='';});
    body.append(row(button('Restore memory backup',()=>file.click()),file,
      button('Open 3D Memory Tree',()=>{dialog.close();location.hash='#memory-tree';})));
  }
  function workflows(){
    body.append(el('h2','','Reusable workflows'),el('p','gs-muted','Save a checklist template and create a task from it.'));
    const c=card('New workflow'),name=input('Workflow name'),steps=area('One step per line');
    c.append(field('Name',name),field('Steps',steps),button('Save workflow',safely(()=>{
      state.workflows.push(C.workflow(name.value,steps.value));persist('Workflow saved.');
    })),button('Draft checklist with AI',safely(async()=>{
      if(!name.value.trim())throw new Error('Enter a workflow name first.');
      const preview=el('pre','gs-preview','Drafting…');c.append(preview);
      await draft('computer','Write a concise checklist, one step per line. Do not execute anything.',name.value,preview);
      steps.value=preview.textContent;tell('Review and edit the checklist.');
    })));body.append(c);
    for(const w of state.workflows){
      const item=card(w.title,w.steps.join(' · ')),p=select(projectOptions());
      item.append(field('Project',p),row(button('Create task',safely(()=>{
        state.tasks.push(C.task(w.title,w.steps,p.value));save();go('tasks');tell('Task created from workflow.');
      })),button('Remove',()=>{if(confirm('Remove this workflow?')){state.workflows=state.workflows.filter(x=>x.id!==w.id);persist();}},'gs-btn danger')));
      body.append(item);
    }
  }
  function runAgents(trigger='schedule',only=''){
    const result=C.runAgents(state,new Date(),trigger,only);
    if(result.count){state=result.state;save();tell(result.count+' task draft(s) created.');
      if(trigger!=='manual'&&studioPrefs.notify){newDrafts+=result.count;open.textContent='Workspace Center · '+newDrafts+' new';}}
    return result.count;
  }
  function agents(){
    body.append(el('h2','','Agent schedules'),el('p','gs-muted',
      'Agents create reviewable task drafts while Golem is open. They do not execute desktop actions.'));
    const c=card('New agent'),name=input('Agent name'),objective=area('What should this agent prepare?'),
      workflow=select(Object.fromEntries([['','Use objective'],...state.workflows.map(w=>[w.id,w.title])])),
      frequency=select({daily:'Daily',weekly:'Weekly',document:'When a document is created'}),
      time=input();time.type='time';time.value='09:00';
    frequency.onchange=()=>{time.disabled=frequency.value==='document';};
    c.append(field('Name',name),field('Objective',objective),field('Workflow',workflow),
      field('Trigger',frequency),field('Local time',time),button('Create agent',safely(()=>{
        state.agents.push(C.agent(name.value,objective.value,workflow.value,frequency.value,time.value||'09:00'));
        persist('Agent created, paused until enabled.');
      })));body.append(c);
    for(const a of state.agents){
      const item=card(a.title,(a.enabled?'Active':'Paused')+' · '+a.frequency+
        (a.next?' · Next '+new Date(a.next).toLocaleString():''));item.append(el('p','gs-muted',a.objective));
      item.append(row(button(a.enabled?'Pause':'Enable',safely(()=>{
        a.enabled=!a.enabled;if(a.enabled)a.next=C.nextRun(a,new Date());persist('Agent updated.');
      })),button('Create draft now',safely(()=>{runAgents('manual',a.id);render();})),
      button('History',()=>{history.hidden=!history.hidden;}),
      button('Remove',()=>{if(confirm('Remove this agent? Existing tasks remain.')){
        state.agents=state.agents.filter(x=>x.id!==a.id);persist('Agent removed.');}},'gs-btn danger')));
      const history=el('div','gs-history');history.hidden=true;
      for(const h of [...a.history].reverse())history.append(el('p','',new Date(h.at).toLocaleString()+' · '+h.trigger));
      item.append(history);body.append(item);
    }
  }
  function documents(){
    const D=window.GolemDocuments;
    body.append(el('h2','','Document workspace'),el('p','gs-muted','Create and revise text documents. Export Word, Excel, PowerPoint or PDF files.'));
    const name=input('Document name'),content=area('Write text here. For Excel use CSV. Separate slides with a line containing ---.'),
      project=select(projectOptions()),c=card('New document');
    const file=input();file.type='file';file.accept='.txt,.md,.csv,.json,.docx,.xlsx,.pptx,.pdf';file.hidden=true;
    const image=input();image.type='file';image.accept='image/png,image/jpeg,image/webp';
    file.onchange=safely(async()=>{const f=file.files[0];if(!f)return;if(f.size>10000000)throw new Error('Choose a file under 10 MB.');
      const ext=f.name.split('.').at(-1).toLowerCase();
      const text=ext==='pdf'?await transport.pdfText(await f.arrayBuffer()):
        ['docx','xlsx','pptx'].includes(ext)?await D.importOffice(await f.arrayBuffer(),ext):await f.text();
      name.value=f.name.replace(/\.[^.]+$/,'');content.value=text.slice(0,100000);tell('Imported text into the editor. Save to keep it.');file.value='';});
    c.append(field('Name',name),field('Project',project),field('Content',content),
      field('Optional image for AI draft (vision model required)',image),row(
      button('Import document',()=>file.click()),file,
      button('Draft with AI',safely(async()=>{
        if(!name.value.trim())throw new Error('Enter a document name first.');
        const preview=el('pre','gs-preview','Drafting…');c.append(preview);
        let attachment='';
        if(image.files[0]){
          if(image.files[0].size>5000000)throw new Error('Choose an image under 5 MB.');
          attachment=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);
            reader.onerror=()=>reject(new Error('Could not read the image.'));reader.readAsDataURL(image.files[0]);});
        }
        await draft('documents','Draft the requested document in plain text. Identify uncertainty.',name.value,preview,{},attachment);
        content.value=preview.textContent;tell('Review the draft before creating the document.');
      })),
      button('Create document',safely(()=>{state.documents.push(C.document(name.value,content.value,project.value));
        runAgents('document');persist('Document created.');}))));
    body.append(c);
    for(const d of state.documents){
      const item=card(d.title,projectName(d.projectId)+' · Updated '+new Date(d.updated).toLocaleString()),
        n=input('',d.title),a=area('',d.body);a.rows=7;
      const exportAs=(kind)=>{
        const title=n.value.trim()||d.title,text=a.value,filename=title.replace(/[^a-z0-9 _-]/gi,'').trim()||'Golem';
        const bytes={docx:()=>D.word(title,text),xlsx:()=>D.sheet(title,text),pptx:()=>D.slides(title,text),pdf:()=>D.pdf(title,text)}[kind]();
        download(filename+'.'+kind,bytes,'application/octet-stream');tell('Export prepared.');
      };
      item.append(field('Name',n),field('Content',a),row(button('Save revision',safely(()=>{
        state.documents=C.replace(state.documents,C.revise(d,n.value,a.value));persist('Revision saved.');
      })),button('Analyze with AI',safely(async()=>{
        const preview=el('pre','gs-preview','Analyzing…');item.append(preview);
        await draft('documents','Analyze the supplied document. Summarize key points, questions and uncertainties.',a.value,preview);
      })),...['docx','xlsx','pptx','pdf'].map(k=>button(k.toUpperCase(),safely(()=>exportAs(k))))));
      if(d.revisions.length){
        const revisions=select(Object.fromEntries([['','Choose revision'],...d.revisions.map((r,i)=>[String(i),new Date(r.at).toLocaleString()])]));
        item.append(row(revisions,button('Restore revision',safely(()=>{
          if(revisions.value==='')throw new Error('Choose a revision.');
          const r=d.revisions[Number(revisions.value)];
          state.documents=C.replace(state.documents,C.revise(d,r.title,r.body));persist('Revision restored.');
        }))));
      }
      item.append(button('Remove',()=>{if(confirm('Remove this document and its revisions?')){
        state.documents=state.documents.filter(x=>x.id!==d.id);persist('Document removed.');
      }},'gs-btn danger'));body.append(item);
    }
  }
  function models(){
    const current=window.GolemGemini.get();
    body.append(el('h2','','Gemini settings'),el('p','gs-muted','All AI requests use this Gemini model. Messages, task context and attached images are sent to Google.'));
    const c=card('Shared AI connection'),key=input('Google AI Studio API key',current.key),model=input('gemini-3.5-flash-lite',current.model);
    key.type='password';key.autocomplete='off';
    c.append(field('Gemini API key',key),field('Model name',model),
      button('Save Gemini settings',safely(()=>{
        if(!model.value.trim())throw new Error('Enter a Gemini model name.');
        window.GolemGemini.save(key.value,model.value);tell('Gemini settings saved.');
      })));
    body.append(c,button('Stop current model response',safely(async()=>{await window.GolemAI.cancel();tell('Stop requested.');})));
  }
  function voice(){
    body.append(el('h2','','Voice studio'),el('p','gs-muted','Choose how Golem listens and speaks. Listening starts only when you press Start.'));
    const c=card('Conversation settings'),mode=select({standard:'Standard dictation',conversation:'Conversation',
      background:'Background wake phrase'},voicePrefs.mode),wake=input('Hey Golem',voicePrefs.wake),
      rate=input(),volume=input(),speakOn=input(),cloud=input(),voiceSelect=select({'':'Automatic local voice'},voicePrefs.voice);
    rate.type='range';rate.min='0.6';rate.max='1.6';rate.step='0.1';rate.value=voicePrefs.rate;
    volume.type='range';volume.min='0';volume.max='1';volume.step='0.1';volume.value=voicePrefs.volume;
    speakOn.type=cloud.type='checkbox';speakOn.checked=!!voicePrefs.speak;cloud.checked=!!voicePrefs.cloud;
    function voices(){
      if(!('speechSynthesis' in window))return;
      voiceSelect.replaceChildren(new Option('Automatic local voice',''));
      for(const v of speechSynthesis.getVoices().filter(x=>x.localService||cloud.checked))
        voiceSelect.add(new Option(v.name+' · '+(v.localService?'local':'browser service'),v.voiceURI));
      voiceSelect.value=voicePrefs.voice||'';
    }
    voices();cloud.onchange=voices;
    c.append(field('Mode',mode),field('Wake phrase',wake),field('Speak replies',speakOn),
      field('Voice',voiceSelect),field('Speed',rate),field('Volume',volume),
      field('Allow browser speech services',cloud),
      el('p','gs-muted','Browser recognition may send audio to a speech service. Availability depends on the desktop runtime.'),
      row(button('Save settings',safely(()=>{
        stopVoice();voicePrefs={mode:mode.value,wake:wake.value.trim()||'Hey Golem',speak:speakOn.checked,
          cloud:cloud.checked,rate:Number(rate.value),volume:Number(volume.value),voice:voiceSelect.value};
        localStorage.setItem('golem.voice.v2',JSON.stringify(voicePrefs));tell('Voice settings saved.');
      })),button('Preview voice',()=>speak('Hello, this is Golem.')),button('Start listening',safely(startVoice)),
      button('Stop',stopVoice)),voiceStatus);
    body.append(c);
    body.append(el('p','gs-muted','Standard mode fills the message box. Conversation sends recognized speech. Background mode requires the wake phrase. Use headphones to reduce speaker feedback.'));
  }
  function settings(){
    body.append(el('h2','','Workspace settings'),el('p','gs-muted','Adjust the Workspace Center appearance and activity indicators.'));
    const c=card('Appearance and notifications'),theme=select({warm:'Warm graphite',slate:'Slate',contrast:'High contrast'},studioPrefs.theme),
      density=select({comfortable:'Comfortable',compact:'Compact'},studioPrefs.density),notify=input();
    notify.type='checkbox';notify.checked=studioPrefs.notify;
    c.append(field('Theme',theme),field('Density',density),field('Show new agent drafts badge',notify),
      button('Save preferences',safely(()=>{
        studioPrefs={theme:theme.value,density:density.value,notify:notify.checked};
        localStorage.setItem('golem.studio.prefs.v1',JSON.stringify(studioPrefs));render();tell('Preferences saved.');
      })));body.append(c);
    body.append(row(button('Model profiles',()=>go('models')),button('Voice settings',()=>go('voice')),
      button('Memory settings',()=>go('memory')),button('Existing Golem settings',()=>{dialog.close();location.hash='#golem-settings';})));
  }
  const open=button('Workspace Center',()=>{newDrafts=0;open.textContent='Workspace Center';render();dialog.showModal();},'gs-launch');
  window.GolemStudio={open:(section='overview')=>{go(section in sections?section:'overview');if(!dialog.open)dialog.showModal();}};
  const navHost=document.getElementById('nav');if(navHost)navHost.append(open,voiceIndicator);
  else document.body.append(open);
  runAgents();setInterval(()=>{try{runAgents();}catch{}},60000);
})();
