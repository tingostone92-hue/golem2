const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
class Element {
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.value='';this.textContent='';this.hidden=false;this.files=[];}
  append(...nodes){for(const n of nodes){this.children.push(n);if(n&&typeof n==='object')n.parentElement=this;}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  add(n){this.append(n);if(this.children.length===1)this.value=n.value;}
  setAttribute(k,v){this[k]=v;}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
test('workspace center mounts every section with existing memory',()=>{
  const nav=new Element('nav'),body=new Element('body'),storage=new Map();
  const window={GolemGemini:{get:()=>({provider:'gemini',model:'gemini-3.5-flash-lite',key:''}),save:()=>{}},GolemStudioCore:require('../studio-core.js'),GolemDocuments:require('../document-tools.js'),
    GolemRecall:require('../memory-recall.js'),golemAITransport:{onChunk:()=>()=>{}}};
  const context={window,document:{body,createElement:t=>new Element(t),getElementById:()=>nav},
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
    Option:class{constructor(label,value){this.label=label;this.value=value;}},
    golemMemory:()=> 'Main sport: Tennis',golemSystemMemory:()=> 'Style: concise',
    persistGolemMemory:()=>{},persistGolemSystemMemory:()=>{},setInterval:()=>0,setTimeout:()=>0,clearTimeout:()=>{},
    Date,console,URL,Blob};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../studio.js'),'utf8'),context);
  for(const tab of ['overview','projects','tasks','research','documents','memory','models','voice','workflows','agents','settings']){
    assert.doesNotThrow(()=>window.GolemStudio.open(tab),tab);
  }
  assert.match(window.GolemMemoryReview.retrieve('What is my main sport?'),/Tennis/);
});
