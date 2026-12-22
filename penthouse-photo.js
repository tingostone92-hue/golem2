/* Photographic penthouse. The original animated room remains available. */
(() => {
  'use strict';
  const views=[
    {name:'Residence lounge',file:'lounge.jpg',alt:'Warm contemporary lounge with curved seating, marble floor and tall windows'},
    {name:'Day residence',file:'day-residence.jpg',alt:'Bright apartment with wood flooring, kitchen and city-facing windows'},
    {name:'Evening loft',file:'evening-loft.jpg',alt:'Loft lounge with wood flooring and panoramic windows at night'}
  ];
  const read=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
  const save=(key,value)=>{try{localStorage.setItem(key,String(value));}catch{}};
  const make=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
  function mount(){
    const ph=document.getElementById('ph');
    if(!ph||ph.dataset.photoMounted)return false;
    ph.dataset.photoMounted='true';
    const stage=make('div','pp-stage'),image=make('img','pp-image');
    image.draggable=false;stage.append(image);
    ph.querySelector('canvas').after(stage);
    const tools=make('div','pp-tools'),toggle=make('button','pp-toggle','Interior view');
    toggle.type='button';toggle.setAttribute('aria-expanded','false');
    const panel=make('div','pp-panel');panel.hidden=true;
    const title=make('h3','','Interior views'),note=make('p','','Photographic scenes · drag to look around when zoomed.');
    const choices=make('div','pp-choices'),actions=make('div','pp-actions');
    let index=Number(read('golem.photo.view','0'));if(!Number.isInteger(index)||!views[index])index=0;
    let mode=read('golem.photo.mode','photo')==='animated'?'animated':'photo';
    let zoom=1,dx=0,dy=0,drag=null;
    const buttons=[];
    function button(text,fn){const b=make('button','',text);b.type='button';b.onclick=fn;return b;}
    function layout(){
      if(!image.naturalWidth||!stage.clientWidth||!stage.clientHeight)return;
      const w=stage.clientWidth,h=stage.clientHeight;
      const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight)*zoom;
      const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
      const mx=Math.max(0,(iw-w)/2),my=Math.max(0,(ih-h)/2);
      dx=Math.max(-mx,Math.min(mx,dx));dy=Math.max(-my,Math.min(my,dy));
      Object.assign(image.style,{width:iw+'px',height:ih+'px',left:(w-iw)/2+dx+'px',top:(h-ih)/2+dy+'px'});
      stage.classList.toggle('pp-movable',mx>0||my>0);
      minus.disabled=zoom<=1;plus.disabled=zoom>=2.5;
      zoomLabel.textContent=Math.round(zoom*100)+'%';
    }
    function reset(){zoom=1;dx=0;dy=0;layout();}
    function zoomBy(amount){zoom=Math.max(1,Math.min(2.5,Math.round((zoom+amount)*100)/100));layout();}
    function setMode(next){
      mode=next==='animated'?'animated':'photo';save('golem.photo.mode',mode);
      ph.classList.toggle('ph-photo',mode==='photo'&&image.complete&&image.naturalWidth>0);
      stage.hidden=mode!=='photo';modeButton.textContent=mode==='photo'?'Use animated room':'Use photo view';
      choices.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index&&mode==='photo')));
      layout();
    }
    function select(i){
      index=i;save('golem.photo.view',i);reset();image.alt=views[i].alt;
      image.src='penthouse-photos/'+views[i].file;
      setMode('photo');
    }
    views.forEach((v,i)=>{const b=button(v.name,()=>select(i));buttons.push(b);choices.append(b);});
    const minus=button('−',()=>zoomBy(-.25)),plus=button('+',()=>zoomBy(.25)),zoomLabel=make('span','pp-zoom','100%');
    minus.setAttribute('aria-label','Zoom out');plus.setAttribute('aria-label','Zoom in');
    const resetButton=button('Reset',reset),modeButton=button('Use animated room',()=>setMode(mode==='photo'?'animated':'photo'));
    actions.append(minus,zoomLabel,plus,resetButton);
    panel.append(title,note,choices,actions,modeButton);tools.append(panel,toggle);ph.append(tools);
    toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));};
    document.addEventListener('pointerdown',e=>{if(!tools.contains(e.target)&&!panel.hidden){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.focus();}});
    image.onload=()=>{ph.classList.toggle('ph-photo',mode==='photo');layout();};
    image.onerror=()=>{ph.classList.remove('ph-photo');note.textContent='Photo could not load. Select another view or use the animated room.';};
    stage.addEventListener('pointerdown',e=>{if(!stage.classList.contains('pp-movable'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId);});
    stage.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;dx+=e.clientX-drag.x;dy+=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;layout();});
    const end=()=>{drag=null;};stage.addEventListener('pointerup',end);stage.addEventListener('pointercancel',end);stage.addEventListener('lostpointercapture',end);
    stage.addEventListener('wheel',e=>{if(!ph.classList.contains('ph-photo'))return;e.preventDefault();zoomBy(e.deltaY<0?.15:-.15);},{passive:false});
    addEventListener('resize',layout);
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(layout).observe(stage);
    document.addEventListener('golem:penthouse-animated',()=>setMode('animated'));
    const initialMode=mode;select(index);setMode(initialMode);
    return true;
  }
  function start(){if(mount())return;const observer=new MutationObserver(()=>{if(mount())observer.disconnect();});observer.observe(document.body,{childList:true,subtree:true});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
