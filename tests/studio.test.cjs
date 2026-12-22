const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../studio-core.js');
const P=require('../ai-providers.cjs');
const R=require('../research-search.cjs');
const D=require('../document-tools.js');
test('task lifecycle records steps and history',()=>{
  let t=C.task('Compare programs',['Collect sources','Write summary']);
  assert.throws(()=>C.markStep(t,t.steps[0].id,true),/Start/);
  t=C.changeTask(t,'start');t=C.markStep(t,t.steps[0].id,true);
  t=C.changeTask(t,'pause');assert.equal(t.status,'paused');
  t=C.changeTask(t,'resume');t=C.markStep(t,t.steps[1].id,true);
  assert.equal(t.status,'done');assert.ok(t.completed);
  assert.equal(t.history.at(-1).action,'completed');
  t=C.changeTask(t,'retry');assert.ok(t.steps.every(s=>!s.done));assert.equal(t.status,'running');
});
test('workspace backup retains relationships and validates records',()=>{
  const s=C.empty(),p=C.project('College research','Compare programs');
  s.projects.push(p);s.tasks.push(C.task('Read',['Read page'],p.id));
  s.sources.push(C.source('Example','https://example.org','Notes',p.id));
  s.workflows.push(C.workflow('Review',['Read','Summarize']));
  assert.deepEqual(C.restore(JSON.parse(JSON.stringify(s))),s);
  assert.match(C.report(s,p.id),/\[Example\]\(https:\/\/example.org\/\)/);
  const removed=C.removeProject(s,p.id);assert.equal(removed.tasks[0].projectId,'');
  assert.throws(()=>C.restore({...s,tasks:[{}]}),/invalid/);
  assert.throws(()=>C.source('Bad','file:///example'),/HTTP/);
});
test('provider requests map text, image and tools per provider',()=>{
  const messages=[{role:'system',content:'Be concise'},{role:'user',content:'Describe',
    image:'data:image/png;base64,YWJj'}];
  for(const provider of Object.keys(P.specs)){
    const c={provider,model:'test-model',key:'example',base:'https://example.org/v1'};
    const p=P.resolve(c),r=P.bodyFor(p,c,messages);
    assert.ok(r.path);assert.ok(JSON.stringify(r.body).includes('YWJj'));
  }
  assert.throws(()=>P.resolve({provider:'openai'}),/API key/);
});
test('streams split OpenAI SSE records',async()=>{
  const bytes=new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Hi "}}]}\n\ndata: {"choices":[{"delta":{"content":"there"}}]}\n\ndata: [DONE]\n\n');
  const fetcher=async()=>new Response(new ReadableStream({start(c){c.enqueue(bytes.slice(0,17));c.enqueue(bytes.slice(17));c.close();}}));
  let result='';for await(const p of P.chat({provider:'openai',model:'test',key:'example'},[{role:'user',content:'Hi'}],{},undefined,fetcher))result+=p.text;
  assert.equal(result,'Hi there');
});
test('streams Ollama NDJSON and exposes tool proposals',async()=>{
  const fetcher=async()=>new Response('{"message":{"content":"OK","tool_calls":[{"function":{"name":"example"}}]}}\n');
  const parts=[];for await(const p of P.chat({provider:'ollama',model:'test'},[{role:'user',content:'Hi'}],{},undefined,fetcher))parts.push(p);
  assert.equal(parts[0].text,'OK');assert.equal(parts[0].tools[0].function.name,'example');
});
test('search results include citation links and plain excerpts',async()=>{
  const result=await R.search('example',async()=>new Response(JSON.stringify({query:{search:[
    {title:'Example',pageid:42,snippet:'A <span>term</span> &amp; more'}]}})));
  assert.equal(result[0].url,'https://en.wikipedia.org/?curid=42');assert.equal(result[0].excerpt,'A term & more');
});
test('document revisions and exports preserve editable content',()=>{
  let d=C.document('Notes','A\nB');d=C.revise(d,'Notes','C');
  assert.equal(d.revisions[0].body,'A\nB');assert.equal(d.body,'C');
  assert.deepEqual(D.csvRows('Name,Value\r\n"One, two","A ""quote"""'),[['Name','Value'],['One, two','A "quote"']]);
  for(const bytes of [D.word('Title','Body'),D.sheet('Sheet','A,B\n1,2'),D.slides('Title','First\n---\nSecond')])
    assert.equal(Buffer.from(bytes).subarray(0,4).toString('hex'),'504b0304');
  assert.match(Buffer.from(D.pdf('Title','Body')).toString(),/^%PDF-1.4/);
  const s=C.empty();s.documents.push(d);assert.equal(C.restore(s).documents[0].body,'C');
});
test('imports generated Office documents as text',async()=>{
  assert.match(await D.importOffice(D.word('Title','First & second'),'docx'),/First & second/);
  assert.match(await D.importOffice(D.sheet('Sheet','A,B\n1,2'),'xlsx'),/"A","B"/);
  assert.match(await D.importOffice(D.slides('Title','First\n---\nSecond'),'pptx'),/Second/);
});
test('extracts text from a PDF',async()=>{
  const pdf=require('../pdf-text.cjs');
  assert.match(await pdf.extract(D.pdf('Example','A readable paragraph')),/A readable paragraph/);
});
test('assembles streamed tool proposals',()=>{
  const tools=P.assembleTools([{index:0,id:'call',function:{name:'draft_checklist'}},
    {index:0,function:{arguments:'{"steps":'}},{index:0,function:{arguments:'["Read"]}'}}]);
  assert.deepEqual(tools,[{id:'call',name:'draft_checklist',arguments:{steps:['Read']}}]);
});
test('scheduled and document agents create reviewable drafts once',()=>{
  const s=C.empty(),w=C.workflow('Review',['Read','Summarize']);s.workflows.push(w);
  const a=C.agent('Daily review','Review notes',w.id,'daily','09:00');
  a.enabled=true;a.next='2020-01-01T09:00:00.000Z';s.agents.push(a);
  const b=C.agent('New document','Review document','','document','09:00');b.enabled=true;s.agents.push(b);
  const at=new Date('2026-12-20T12:00:00Z');
  const run=C.runAgents(s,at);assert.equal(run.count,1);assert.equal(run.state.tasks[0].status,'draft');
  assert.equal(C.runAgents(run.state,at).count,0);
  const event=C.runAgents(run.state,at,'document');assert.equal(event.count,1);
  assert.equal(C.restore(event.state).agents.length,2);
});
