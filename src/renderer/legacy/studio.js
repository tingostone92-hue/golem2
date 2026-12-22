/* Workspace Center: projects, task records, documents and checklists. Models, memory, voice and web research live in the shell. */
(() => {
  'use strict';
  const C=window.GolemStudioCore;
  const storage='golem.studio.v1';
  const load=(key,fallback)=>{try{return JSON.parse(golemStorage.getItem(key))||fallback;}catch{return fallback;}};
  let studioPrefs={theme:'warm',density:'comfortable',notify:true,...load('golem.studio.prefs.v1',{})};
  let state;try{state=C.restore(load(storage,C.empty()));}catch{state=C.empty();}
  let activeRequest=null,tab='overview';
  const save=()=>golemStorage.setItem(storage,JSON.stringify(state));
  async function draft(role,instruction,content,preview,options={},image=''){
    if(activeRequest)throw new Error('A model request is already running. Stop it or wait for it to finish.');
    const stop=new AbortController();activeRequest=stop;
    try{
      const result=await golemShell.ask(content,{system:instruction,image,json:!!options.json,signal:stop.signal,onText:text=>{preview.textContent=text;}});
      preview.textContent=result.text;return result;
    }finally{activeRequest=null;}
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
  head.append(title,row(button('Stop model',safely(async()=>{activeRequest?.abort();tell('Stop requested.');}))));
  const nav=el('nav','gs-nav'),body=el('section','gs-body');
  nav.setAttribute('aria-label','Workspace sections');
  shell.append(head,nav,body,status);dialog.append(shell);document.body.append(dialog);
  const sections={overview:'Overview',projects:'Projects',tasks:'Tasks',research:'Sources',
    documents:'Documents',workflows:'Workflows',agents:'Agents',settings:'Settings'};
  function go(t){tab=t;render();tell('');}
  function render(){
    nav.replaceChildren(...Object.entries(sections).map(([k,v])=>{
      const b=button(v,()=>go(k),'gs-tab'+(tab===k?' selected':''));b.setAttribute('aria-current',tab===k?'page':'false');return b;
    }));
    dialog.dataset.theme=studioPrefs.theme;dialog.dataset.density=studioPrefs.density;
    body.replaceChildren();({overview,projects,tasks,research:researchView,documents,workflows,agents,settings}[tab])();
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
    const c=card('Shortcuts');
    c.append(row(button('Knowledge Hub',()=>golemShell.open('knowledge')),
      button('Planner',()=>golemShell.open('planner'))));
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
    const c=card('New task'),name=input('Task name'),steps=area('One step per line'),project=select(projectOptions());
    c.append(field('Name',name),field('Project',project),field('Steps',steps),
      row(button('Draft steps with AI',safely(async()=>{
        if(!name.value.trim())throw new Error('Enter a task name first.');
        const preview=el('pre','gs-preview','Drafting…');c.append(preview);
        const result=await draft('computer','Return a JSON object with a steps array of short strings. Describe a plan only.',name.value,preview,{json:true});
        let parsed;try{parsed=JSON.parse(result.text);}catch{throw new Error('The model did not return JSON. Edit the steps manually.');}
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
      cardNode.append(row(...(C.transitions[t.status]||[]).map(action=>button(action[0].toUpperCase()+action.slice(1),safely(async()=>{
        const detail=action==='fail'?await golemShell.promptText('What went wrong?')||'':'';
        if(action==='fail'&&!detail)return;
        state.tasks=C.replace(state.tasks,C.changeTask(t,action,detail));persist('Task '+action+'.');
      }))),button('History',()=>{history.hidden=!history.hidden;})));
      const history=el('div','gs-history');history.hidden=true;
      for(const h of t.history)history.append(el('p','',new Date(h.at).toLocaleString()+' · '+h.action+(h.detail?' · '+h.detail:'')));
      cardNode.append(history);body.append(cardNode);
    }
  }
  function researchView(){
    body.append(el('h2','','Saved sources'),el('p','gs-muted','Keep your own sources and notes, and turn them into cited reports. To search the web, use Research in the sidebar.'));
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
      if(trigger!=='manual'&&studioPrefs.notify)golemShell.toast(result.count+' new task draft'+(result.count>1?'s':'')+' in Workspace.');}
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
      const text=ext==='pdf'?await golemShell.pdfText(await f.arrayBuffer()):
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
  function settings(){
    body.append(el('h2','','Workspace settings'),el('p','gs-muted','Adjust the Workspace Center appearance and activity indicators.'));
    const c=card('Appearance and notifications'),theme=select({warm:'Warm graphite',slate:'Slate',contrast:'High contrast'},studioPrefs.theme),
      density=select({comfortable:'Comfortable',compact:'Compact'},studioPrefs.density),notify=input();
    notify.type='checkbox';notify.checked=studioPrefs.notify;
    c.append(field('Theme',theme),field('Density',density),field('Show new agent drafts badge',notify),
      button('Save preferences',safely(()=>{
        studioPrefs={theme:theme.value,density:density.value,notify:notify.checked};
        golemStorage.setItem('golem.studio.prefs.v1',JSON.stringify(studioPrefs));render();tell('Preferences saved.');
      })));body.append(c);
  }
  /* Shown inside the shell as a full page, so it opens as a plain panel instead of a pop-up. */
  const show=()=>{const on=location.hash==='#workspace';if(on){render();if(!dialog.open){dialog.show();document.activeElement?.blur();}}else if(dialog.open)dialog.close();document.body.classList.toggle('workspace',on);};
  addEventListener('hashchange',show);show();
  runAgents();setInterval(()=>{try{runAgents();}catch{}},60000);
})();
