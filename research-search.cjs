// Wikipedia search provides source links and excerpts for a research notebook.
async function search(query,fetcher=fetch){
  const q=String(query||'').trim().slice(0,200);
  if(!q)throw new Error('Enter a search query.');
  const url=new URL('https://en.wikipedia.org/w/api.php');
  for(const [k,v] of Object.entries({action:'query',list:'search',srsearch:q,srlimit:'8',format:'json'}))url.searchParams.set(k,v);
  const r=await fetcher(url,{signal:AbortSignal.timeout(15000),headers:{'User-Agent':'GolemResearch/2.0'}});
  if(!r.ok)throw new Error('Search returned HTTP '+r.status+'.');
  const data=await r.json();
  return (data.query?.search||[]).map(x=>({title:x.title,
    url:'https://en.wikipedia.org/?curid='+encodeURIComponent(x.pageid),
    excerpt:String(x.snippet||'').replace(/<[^>]*>/g,'').replace(/&quot;/g,'"').replace(/&#039;/g,"'").replace(/&amp;/g,'&')}));
}
module.exports={search};
