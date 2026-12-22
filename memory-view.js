/* Interactive, locally rendered memory garden. */
(() => {
  'use strict';
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const split = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
  const categories = [
    ['Sports', /sport|lacrosse|basketball|position|athlet|training|tournament|recruit|team/i],
    ['School', /school|class|grade|canvas|teacher|study|assignment/i],
    ['Goals & projects', /goal|project|future|college|career/i],
    ['People', /family|friend|brother|sister|parent/i],
    ['Preferences', /like|love|prefer|hate|music|food|hobby/i]
  ];
  const hash = s => [...s].reduce((a,c) => (Math.imul(a,31)+c.charCodeAt(0))|0, 17) >>> 0;
  const colors = {personal:[107,202,175],system:[222,174,100]};
  let api, host, canvas, ctx, list, detail, search, nodes=[], edges=[], selected=null;
  let yaw=-0.35, pitch=0.32, zoom=1, drag=null, frame=0, active=false, filter='', scope='all', painted='', page=0;
  const PAGE=120;
  function factGroup(line, kind) {
    if (kind === 'system') return 'System rules';
    return categories.find(([,rx]) => rx.test(line))?.[0] || 'Personal details';
  }
  function build() {
    nodes=[]; edges=[];painted='';
    const root={id:'root',label:'Memory',x:0,y:-1.4,z:0,kind:'root',radius:12};
    nodes.push(root);
    const groups=new Map();let position=0;
    for (const kind of ['personal','system']) {
      if(scope!=='all' && scope!==kind) continue;
      split(api.get(kind)).forEach((line,index) => {
        if(filter && !line.toLowerCase().includes(filter)) return;
        const at=position++;
        if(at<page*PAGE||at>=(page+1)*PAGE)return;
        const group=factGroup(line,kind);
        const key=kind+'|'+group;
        if(!groups.has(key)) groups.set(key,{kind,group,facts:[]});
        groups.get(key).facts.push({line,index,kind});
      });
    }
    const values=[...groups.values()];
    values.forEach((g,i) => {
      const a=i*Math.PI*2/Math.max(1,values.length)-Math.PI/2;
      const branch={id:'group:'+g.kind+g.group,label:g.group,kind:g.kind,
        x:Math.cos(a)*1.65,y:-0.05+(i%2)*0.18,z:Math.sin(a)*1.65,radius:8};
      nodes.push(branch); edges.push([root,branch]);
      const labels=new Map();
      for(const f of g.facts) {
        const colon=f.line.indexOf(':');
        const label=colon>0?f.line.slice(0,colon).trim():f.line.slice(0,48);
        if(!labels.has(label)) labels.set(label,[]);
        labels.get(label).push(f);
      }
      const subs=[...labels.entries()].sort((a,b)=>Number(/^main sport$/i.test(b[0]))-Number(/^main sport$/i.test(a[0])));
      let sportNode=null;
      // A bounded visual sample keeps navigation responsive for large memories.
      subs.slice(0,160).forEach(([label,facts],j) => {
        const t=a+(j-(Math.min(subs.length,160)-1)/2)*0.34;
        const n={id:'sub:'+g.kind+':'+label,label,kind:g.kind,facts,
          x:branch.x+Math.cos(t)*(0.65+(j%3)*0.14),
          y:0.63+(j%5)*0.19,z:branch.z+Math.sin(t)*0.85,radius:5};
        nodes.push(n); edges.push([branch,n]);
        if(g.group==='Sports' && /^main sport$/i.test(label)) sportNode=n;
        if(g.group==='Sports' && /^position$/i.test(label) && sportNode) {
          edges[edges.length-1]=[sportNode,n];
          n.x=sportNode.x*.72;n.z=sportNode.z*.72;n.y=1.35;
        }
        facts.slice(0,12).forEach((f,k) => {
          const colon=f.line.indexOf(':');
          if(colon<0 && facts.length===1) {n.fact=f;return;}
          const q=t+(k-(Math.min(facts.length,12)-1)/2)*0.48;
          const leaf={id:f.kind+':'+f.index,label:colon<0?f.line:f.line.slice(colon+1).trim(),
            kind:f.kind,fact:f,x:n.x+Math.cos(q)*0.43,y:n.y+0.42+(k%3)*0.12,z:n.z+Math.sin(q)*0.43,radius:4};
          nodes.push(leaf); edges.push([n,leaf]);
          if(g.group==='Sports' && /^main sport$/i.test(label)) sportNode=leaf;
        });
      });
    });
  }
  function project(n,w,h) {
    const x=n.x*Math.cos(yaw)-n.z*Math.sin(yaw);
    const z=n.x*Math.sin(yaw)+n.z*Math.cos(yaw);
    const y=n.y*Math.cos(pitch)-z*Math.sin(pitch);
    const depth=n.y*Math.sin(pitch)+z*Math.cos(pitch);
    const p=5.8/(5.8-depth*0.48);
    const scale=Math.min(w/8.3,h/5.8)*zoom*p;
    return {x:w/2+x*scale,y:h*0.59-y*scale,z:depth,p};
  }
  // A fixed landscape in world coordinates keeps landmarks aligned during rotation.
  const terrain=[];
  const rand=(x,z)=>{
    const n=Math.sin(x*127.1+z*311.7+19.3)*43758.5453;
    return n-Math.floor(n);
  };
  function noise(x,z){
    const a=Math.floor(x),b=Math.floor(z);
    let u=x-a,v=z-b;u=u*u*(3-2*u);v=v*v*(3-2*v);
    const mix=(p,q,t)=>p+(q-p)*t;
    return mix(mix(rand(a,b),rand(a+1,b),u),mix(rand(a,b+1),rand(a+1,b+1),u),v);
  }
  function groundY(x,z){
    const r=Math.hypot(x,z),out=Math.min(1,Math.max(0,(r-.48)/1.5));
    return -1.95+out*((noise(x*.7,z*.7)-.48)*.31+(noise(x*2.1,z*2.1)-.5)*.07);
  }
  const groundPoint=(x,z)=>({x,z,y:groundY(x,z)});
  const fade=r=>Math.max(0,Math.min(1,(4.25-r)/1.05));
  const gridStep=.28;
  for(let ix=-15;ix<15;ix++)for(let iz=-15;iz<15;iz++){
    const x=ix*gridStep,z=iz*gridStep;
    if(Math.hypot(x+gridStep/2,z+gridStep/2)>4.25)continue;
    const a=groundPoint(x,z),b=groundPoint(x+gridStep,z),
      c=groundPoint(x+gridStep,z+gridStep),d=groundPoint(x,z+gridStep);
    terrain.push([a,b,c],[a,c,d]);
  }
  const grass=Array.from({length:460},(_,i)=>{
    const angle=rand(i,3)*Math.PI*2,r=0.5+Math.sqrt(rand(i,7))*3.45;
    return groundPoint(Math.cos(angle)*r,Math.sin(angle)*r);
  });
  function drawGround(w,h){
    const faces=terrain.map(v=>{
      const p=v.map(n=>project(n,w,h));
      return {v,p,depth:(p[0].z+p[1].z+p[2].z)/3};
    }).sort((a,b)=>a.depth-b.depth);
    for(const {v,p} of faces){
      const x=(v[0].x+v[1].x+v[2].x)/3,z=(v[0].z+v[1].z+v[2].z)/3;
      const r=Math.hypot(x,z),alpha=fade(r)*.98;
      if(alpha<.02)continue;
      const patch=noise(x*1.3,z*1.3),grain=rand(x*14,z*14);
      const slope=(v[1].y-v[0].y)-(v[2].y-v[0].y);
      const light=Math.max(.72,Math.min(1.22,.90+patch*.24+grain*.07+slope*1.6));
      const soil=Math.max(0,1-r/1.15)*.65;
      const rgb=[(60+soil*36)*light,(91-soil*15)*light,(65-soil*14)*light].map(Math.round);
      ctx.fillStyle='rgba('+rgb.join(',')+','+alpha+')';
      ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.55;
      ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);ctx.lineTo(p[1].x,p[1].y);
      ctx.lineTo(p[2].x,p[2].y);ctx.closePath();ctx.fill();ctx.stroke();
    }
    const tufts=grass.map((n,i)=>({n,i,p:project(n,w,h)})).sort((a,b)=>a.p.z-b.p.z);
    for(const {n,i,p} of tufts){
      const r=Math.hypot(n.x,n.z);
      if(r<.55||fade(r)<.08)continue;
      const size=(1.5+rand(i,11)*3.4)*zoom*p.p;
      ctx.strokeStyle='rgba('+(75+Math.floor(rand(i,9)*32))+',120,75,'+(.55*fade(r))+')';
      ctx.lineWidth=Math.max(.6,zoom*.8);
      ctx.beginPath();
      for(let j=-1;j<=1;j++){
        ctx.moveTo(p.x,p.y);ctx.quadraticCurveTo(p.x+j*size*.3,p.y-size*.6,p.x+j*size*.65,p.y-size*(j===0?1.2:.8));
      }
      ctx.stroke();
    }
    // Compass letters mark fixed directions on the terrain.
    for(const [label,x,z] of [['N',0,-2.75],['E',2.75,0],['S',0,2.75],['W',-2.75,0]]){
      const p=project({x,z,y:groundY(x,z)+.025},w,h);
      ctx.font='600 11px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#c7d8bd';ctx.strokeStyle='#25372b';ctx.lineWidth=3;
      ctx.strokeText(label,p.x,p.y);ctx.fillText(label,p.x,p.y);
    }
  }
  function draw() {
    if(!active || !canvas?.isConnected) return;
    const r=canvas.getBoundingClientRect(), w=r.width,h=r.height;
    if(w && h) {
      const signature=[w,h,devicePixelRatio,yaw,pitch,zoom,selected].join('|');
      if(signature===painted){frame=requestAnimationFrame(draw);return;}
      painted=signature;
      const d=Math.min(devicePixelRatio||1,2);
      if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
        canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
      }
      ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
      const pts=new Map(nodes.map(n=>[n,project(n,w,h)]));
      drawGround(w,h);
      const base=project({x:0,y:-1.95,z:0},w,h), crown=pts.get(nodes[0]);
      const shadow=ctx.createRadialGradient(base.x,base.y,1,base.x,base.y,36*zoom);
      shadow.addColorStop(0,'rgba(15,24,15,.65)');shadow.addColorStop(1,'rgba(15,24,15,0)');
      ctx.fillStyle=shadow;ctx.beginPath();ctx.ellipse(base.x,base.y,36*zoom,12*zoom,0,0,Math.PI*2);ctx.fill();
      const trunk=ctx.createLinearGradient(base.x-14,0,base.x+14,0);
      trunk.addColorStop(0,'#674d32');trunk.addColorStop(.45,'#d5a66a');trunk.addColorStop(1,'#775537');
      ctx.fillStyle=trunk;ctx.beginPath();
      ctx.moveTo(base.x-18*zoom,base.y);
      ctx.quadraticCurveTo(base.x-4*zoom,(base.y+crown.y)/2,crown.x-5*zoom,crown.y);
      ctx.lineTo(crown.x+5*zoom,crown.y);
      ctx.quadraticCurveTo(base.x+5*zoom,(base.y+crown.y)/2,base.x+18*zoom,base.y);
      ctx.closePath();ctx.fill();
      for(let i=-2;i<=2;i++){
        ctx.strokeStyle='rgba(186,140,81,.5)';ctx.lineWidth=3*zoom;
        ctx.beginPath();ctx.moveTo(base.x,base.y-5*zoom);
        ctx.quadraticCurveTo(base.x+i*12*zoom,base.y+2*zoom,base.x+i*23*zoom,base.y+6*zoom);ctx.stroke();
      }
      for(const [a,b] of edges) {
        const p=pts.get(a),q=pts.get(b),c=colors[b.kind]||[224,190,130];
        ctx.strokeStyle='rgba('+c.join(',')+','+(a.kind==='root'?.65:.34)+')';
        ctx.lineWidth=a.kind==='root'?5*zoom:1.5*zoom;
        ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(p.x,p.y);
        ctx.quadraticCurveTo((p.x+q.x)/2,(p.y+q.y)/2-9,q.x,q.y);ctx.stroke();
      }
      const ordered=[...nodes].sort((a,b)=>pts.get(a).z-pts.get(b).z);
      for(const n of ordered) {
        const p=pts.get(n),c=colors[n.kind]||[239,202,136],rad=n.radius*p.p;
        const glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,rad*3);
        glow.addColorStop(0,'rgba('+c.join(',')+',.5)');glow.addColorStop(1,'rgba('+c.join(',')+',0)');
        ctx.fillStyle=glow;ctx.beginPath();ctx.arc(p.x,p.y,rad*3,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='rgb('+c.join(',')+')';ctx.beginPath();ctx.arc(p.x,p.y,rad,0,Math.PI*2);ctx.fill();
        if(n.id===selected) {ctx.strokeStyle='#fff4d4';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,rad+5,0,Math.PI*2);ctx.stroke();}
        if(n.kind==='root'||n.id.startsWith('group:')||n.id===selected) {
          const title=n.label.length>34?n.label.slice(0,32)+'…':n.label;
          ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';
          ctx.lineWidth=4;ctx.strokeStyle='#101b22';ctx.strokeText(title,p.x,p.y-rad-5);
          ctx.fillStyle='#f6e8ce';ctx.fillText(title,p.x,p.y-rad-5);
        }
        n.screen={x:p.x,y:p.y,r:Math.max(10,rad+5)};
      }
    }
    frame=requestAnimationFrame(draw);
  }
  function choose(n) {
    selected=n.id;
    detail.replaceChildren();
    detail.append(el('h3','mv-title',n.label));
    if(n.fact) showFact(n.fact);
    else if(n.facts) n.facts.forEach(showFact);
    else if(n.id.startsWith('group:')) {
      const children=edges.filter(([a])=>a===n).map(([,b])=>b);
      children.forEach(c=>{const b=el('button','mv-link',c.label);b.type='button';b.onclick=()=>choose(c);detail.append(b);});
    } else detail.append(el('p','mv-muted','Select a branch or memory to inspect it.'));
  }
  function showFact(f) {
    const row=el('div','mv-fact');
    row.append(el('div','mv-text',f.line));
    const meta=window.GolemMemoryReview?.describe(f.kind,f.line);
    if(meta)row.append(el('p','mv-muted',factGroup(f.line,f.kind)+' · '+meta.classification+
      ' · '+meta.origin+' · Importance '+meta.importance+(meta.expires?' · Expires '+meta.expires:'')));
    const label=f.line.includes(':')?f.line.split(':')[0].trim().toLowerCase():'';
    if(label){
      const related=split(api.get(f.kind)).map((line,index)=>({line,index,kind:f.kind}))
        .filter(x=>x.index!==f.index&&x.line.split(':')[0].trim().toLowerCase()===label).slice(0,3);
      if(related.length)row.append(el('p','mv-muted','Related · '+related.map(x=>x.line).join(' / ')));
    }
    const actions=el('div','mv-actions');
    for(const action of ['Edit','Delete']) {
      const b=el('button','mv-link',action);b.type='button';
      b.onclick=async()=>{await api.change(f.kind,f.index,action);refresh();};
      actions.append(b);
    }
    row.append(actions);detail.append(row);
  }
  function refresh() {
    if(!api||!host) return;
    const all=['personal','system'].flatMap(kind=>split(api.get(kind)).map((line,index)=>({kind,line,index})))
      .filter(f=>(scope==='all'||scope===f.kind)&&(!filter||f.line.toLowerCase().includes(filter)));
    const pages=Math.max(1,Math.ceil(all.length/PAGE));page=Math.min(page,pages-1);
    build();selected=null;
    list.replaceChildren();
    host.querySelector('.mv-count-text').textContent=all.length+' memories · Page '+(page+1)+' of '+pages;
    host.querySelector('.mv-prev').disabled=page===0;
    host.querySelector('.mv-next').disabled=page===pages-1;
    const frag=document.createDocumentFragment();
    all.slice(page*PAGE,(page+1)*PAGE).forEach(f=>{
      const b=el('button','mv-list-item',f.line);b.type='button';
      b.onclick=()=>choose({id:f.kind+':'+f.index,label:f.kind==='system'?'System memory':'Personal memory',fact:f});
      frag.append(b);
    });
    list.append(frag);
    choose(nodes[0]);
  }
  function mount(root,callbacks) {
    api=callbacks;
    if(host!==root || !root.contains(canvas)) {
      host=root;host.classList.add('mv-host');host.replaceChildren();
      const toolbar=el('div','mv-toolbar');
      search=el('input','mv-search');search.placeholder='Find a memory';search.setAttribute('aria-label','Find a memory');
      const select=el('select','mv-scope');select.setAttribute('aria-label','Memory type');
      for(const [v,t] of [['all','All memories'],['personal','Personal'],['system','System']]) {
        const o=el('option','',t);o.value=v;select.append(o);
      }
      const reset=el('button','mv-link','Reset view');reset.type='button';
      reset.onclick=()=>{yaw=-.35;pitch=.32;zoom=1;};
      toolbar.append(search,select,reset);
      const stage=el('div','mv-stage');canvas=el('canvas','mv-canvas');canvas.setAttribute('aria-label','Rotatable three-dimensional memory tree. Use arrow keys to rotate and plus or minus to zoom.');
      canvas.tabIndex=0;ctx=canvas.getContext('2d');stage.append(canvas);
      stage.append(el('div','mv-hint','Drag to rotate · Scroll to zoom · Select a node'));
      const side=el('aside','mv-side');detail=el('div','mv-detail');list=el('div','mv-list');
      side.append(detail,el('h3','mv-title','Memory index'),list);
      const layout=el('div','mv-layout');layout.append(stage,side);
      const count=el('div','mv-count'),countText=el('span','mv-count-text');
      const prev=el('button','mv-link mv-prev','Previous'),next=el('button','mv-link mv-next','Next');
      prev.type=next.type='button';
      prev.onclick=()=>{page=Math.max(0,page-1);refresh();};
      next.onclick=()=>{page++;refresh();};
      count.append(countText,prev,next);
      host.append(toolbar,count,layout);
      search.oninput=()=>{filter=search.value.trim().toLowerCase();page=0;refresh();};
      select.onchange=()=>{scope=select.value;page=0;refresh();};
      canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);};
      canvas.onpointermove=e=>{
        if(!drag)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(Math.abs(dx)+Math.abs(dy)>2)drag.moved=true;
        yaw+=dx*.009;pitch=Math.max(-1,Math.min(1,pitch+dy*.007));drag.x=e.clientX;drag.y=e.clientY;
      };
      canvas.onpointerup=e=>{
        if(drag&&!drag.moved) {
          const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
          const hit=nodes.filter(n=>n.screen&&Math.hypot(n.screen.x-x,n.screen.y-y)<=n.screen.r)
            .sort((a,b)=>b.screen.z-a.screen.z)[0];
          if(hit)choose(hit);
        }
        drag=null;
      };
      canvas.onpointercancel=()=>{drag=null;};
      canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.55,Math.min(2.2,zoom*Math.exp(-e.deltaY*.001)));},{passive:false});
      canvas.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-'].includes(e.key))return;
        e.preventDefault();
        if(e.key==='ArrowLeft')yaw-=.15;if(e.key==='ArrowRight')yaw+=.15;
        if(e.key==='ArrowUp')pitch=Math.max(-1,pitch-.1);if(e.key==='ArrowDown')pitch=Math.min(1,pitch+.1);
        if(e.key==='+')zoom=Math.min(2.2,zoom+.1);if(e.key==='-')zoom=Math.max(.55,zoom-.1);
      };
    }
    refresh();
    if(!active){active=true;frame=requestAnimationFrame(draw);}
  }
  function edit(value='',adding=false) {
    return new Promise(resolve=>{
      const d=el('dialog','mv-dialog'),form=el('form','mv-editor');
      form.append(el('h2','',adding?'Add a memory':'Edit memory'));
      const label=el('label','','Memory text'),field=el('textarea','');
      field.value=value;field.required=true;field.maxLength=2000;field.rows=4;
      label.append(field);form.append(label);
      let select;
      if(adding){
        const l=el('label','','Memory type');select=el('select','');
        for(const [v,t] of [['personal','Personal detail'],['system','System rule']]){
          const o=el('option','',t);o.value=v;select.append(o);
        }
        l.append(select);form.append(l);
      }
      const actions=el('div','mv-actions'),cancel=el('button','mv-link','Cancel'),save=el('button','mv-link','Save');
      cancel.type='button';save.type='submit';cancel.onclick=()=>d.close();
      actions.append(cancel,save);form.append(actions);d.append(form);document.body.append(d);
      let result=null;
      form.onsubmit=e=>{e.preventDefault();const text=field.value.trim().replace(/[\r\n]+/g,' ');if(!text)return;result={text,kind:select?.value};d.close();};
      d.addEventListener('close',()=>{d.remove();resolve(result);},{once:true});
      d.showModal();field.focus();
    });
  }
  function stop(){active=false;cancelAnimationFrame(frame);}
  window.GolemMemoryView={mount,stop,refresh,edit};
})();
