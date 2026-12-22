/* Small, deterministic retrieval for personal facts. No model call is needed. */
((root,factory)=>{
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GolemRecall=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  const stop=new Set('a an the i me my mine is are am was were what which who when where why how do does did can could would should tell about please you your it of to in for on and or know remember'.split(' '));
  const aliases=[
    ['sport','sports','athletics','athletic','activity'],
    ['position','positions','role','attack','midfield','defense','defence','goalie','faceoff'],
    ['school','class','classes','schoolwork','education'],
    ['goal','goals','aim','ambition'],
    ['prefer','preference','preferences','like','likes','favorite','favourite']
  ];
  const tokens=s=>String(s||'').toLowerCase().match(/[a-z0-9]+/g)?.filter(x=>!stop.has(x))||[];
  function expand(words){
    const result=new Set(words);
    for(const family of aliases)if(family.some(w=>result.has(w)))family.forEach(w=>result.add(w));
    return result;
  }
  function select(text,query,limit=8){
    const lines=String(text||'').split('\n').map(x=>x.trim()).filter(Boolean);
    const raw=new Set(tokens(query)), expanded=expand(raw);
    if(!raw.size)return '';
    return lines.map((line,i)=>{
      const label=line.split(':')[0], lt=new Set(tokens(label)), all=new Set(tokens(line));
      let score=0;
      for(const w of all)if(expanded.has(w))score+=raw.has(w)?3:1;
      for(const w of lt)if(expanded.has(w))score+=raw.has(w)?3:1;
      return {line,i,score};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.i-a.i)
      .slice(0,Math.max(0,limit)).sort((a,b)=>a.i-b.i).map(x=>x.line).join('\n');
  }
  return {select};
});
