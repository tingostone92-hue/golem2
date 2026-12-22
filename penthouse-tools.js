/* Room controls use the existing character animation system. */
(() => {
  'use strict';
  let mounted=false;
  const make=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;
  };
  function mount() {
    const ph=document.getElementById('ph'), game=window.__penthouse;
    if(!ph||!game||mounted)return;
    mounted=true;
    const light=make('div','px-light');light.setAttribute('aria-hidden','true');
    let mode='natural';
    try{mode=localStorage.getItem('golem.room.light')||mode;}catch{}
    if(!['natural','warm','day','night'].includes(mode))mode='natural';
    light.dataset.mode=mode;
    ph.querySelector('canvas').after(light);
    const tools=make('div','px-tools'),toggle=make('button','px-toggle','Room controls');
    toggle.type='button';toggle.setAttribute('aria-expanded','false');
    const panel=make('div','px-panel');panel.hidden=true;
    panel.append(make('h3','','Penthouse'));
    const status=make('p','px-status','');panel.append(status);
    function updateStatus(){
      status.textContent=game.state().name+' · '+game.shell.doingText();
    }
    updateStatus();
    function row(label,items,handler) {
      panel.append(make('div','px-label',label));
      const r=make('div','px-row');
      for(const [value,title] of items) {
        const b=make('button','',title);b.type='button';b.dataset.value=value;
        b.addEventListener('click',()=>handler(value,r));r.append(b);
      }
      panel.append(r);return r;
    }
    function act(action) {
      document.dispatchEvent(new Event('golem:penthouse-animated'));
      const g=window.__penthouse,steps=g.plan(action);
      if(steps)g.body.run(steps,{interrupt:true});
    }
    row('Go to',[['bedroom','Bedroom'],['closet','Closet'],['living','Living room'],['kitchen','Kitchen'],['window','Window']],v=>act({type:'go',where:v}));
    row('Activities',[['clean','Tidy'],['watch_tv','TV'],['snack','Snack'],['dance','Dance'],['wake_up','Wake up']],v=>act({type:v}));
    const lights=row('Atmosphere',[['natural','Natural'],['warm','Warm'],['day','Daylight'],['night','Dusk']],(v,r)=>{
      mode=v;light.dataset.mode=v;
      try{localStorage.setItem('golem.room.light',v);}catch{}
      r.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===v)));
    });
    lights.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.value===mode)));
    const studio=make('button','px-studio','View room studies');studio.type='button';
    studio.onclick=()=>{
      const d=make('dialog','px-study'),head=make('div','px-study-head');
      const close=make('button','','Close');close.type='button';close.onclick=()=>d.close();
      head.append(make('h2','','Room studies'),close);
      const image=make('img','px-study-image');image.alt='Architecture room overview';
      const tabs=make('div','px-study-tabs');
      for(const [v,t] of [['overview','Overview'],['front','Front'],['side','Side'],['top','Top']]){
        const b=make('button','',t);b.type='button';
        b.onclick=()=>{
          image.src='room-views/golem-room-'+v+'.png';image.alt=t+' view of the room study';
          tabs.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
        };
        tabs.append(b);
      }
      d.append(head,make('p','','Concept views from the architecture project. The live penthouse remains interactive behind this study.'),image,tabs);
      document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});tabs.firstElementChild.click();d.showModal();
    };
    panel.append(studio);
    panel.append(make('div','px-label','Headquarters'));
    const destinations=make('div','px-row px-destinations');
    for(const [label,section] of [['Office','overview'],['Research room','research'],['Operations room','tasks'],
      ['Agent desk','agents'],['Memory room','memory'],['Project studio','projects'],['Model desk','models'],['Voice booth','voice']]){
      const b=make('button','',label);b.type='button';b.title='Open '+label;
      b.onclick=()=>{if(window.GolemStudio){panel.hidden=true;toggle.setAttribute('aria-expanded','false');window.GolemStudio.open(section);}};
      destinations.append(b);
    }
    panel.append(destinations);
    toggle.onclick=()=>{panel.hidden=!panel.hidden;updateStatus();toggle.setAttribute('aria-expanded',String(!panel.hidden));};
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.focus();}});
    document.addEventListener('pointerdown',e=>{if(!tools.contains(e.target)&&!panel.hidden){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}});
    tools.append(panel,toggle);ph.append(tools);
  }
  function start(){
    mount();
    if(!mounted){
      const observer=new MutationObserver(()=>{mount();if(mounted)observer.disconnect();});
      observer.observe(document.body,{childList:true,subtree:true});
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);
  else start();
})();
