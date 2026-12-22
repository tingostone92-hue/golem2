/* Portable document exports. Office files use the Open XML package format. */
((root,factory)=>{
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.GolemDocuments=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  const enc=new TextEncoder();
  const table=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
  const crc=b=>{let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
  function zip(files){
    const local=[],central=[];let offset=0;
    const header=(size)=>{const b=new Uint8Array(size);return [b,new DataView(b.buffer)];};
    const u16=(v,o,n)=>v.setUint16(o,n,true),u32=(v,o,n)=>v.setUint32(o,n,true);
    for(const [name,value] of Object.entries(files)){
      const n=enc.encode(name),data=typeof value==='string'?enc.encode(value):value,sum=crc(data);
      const [h,v]=header(30);u32(v,0,0x04034b50);u16(v,4,20);u16(v,6,0x800);u16(v,12,33);
      u32(v,14,sum);u32(v,18,data.length);u32(v,22,data.length);u16(v,26,n.length);
      local.push(h,n,data);
      const [d,w]=header(46);u32(w,0,0x02014b50);u16(w,4,20);u16(w,6,20);u16(w,8,0x800);u16(w,14,33);
      u32(w,16,sum);u32(w,20,data.length);u32(w,24,data.length);u16(w,28,n.length);u32(w,42,offset);
      central.push(d,n);offset+=h.length+n.length+data.length;
    }
    const size=central.reduce((n,b)=>n+b.length,0),[end,e]=header(22);
    u32(e,0,0x06054b50);u16(e,8,Object.keys(files).length);u16(e,10,Object.keys(files).length);u32(e,12,size);u32(e,16,offset);
    const out=new Uint8Array(offset+size+22);let at=0;
    for(const part of [...local,...central,end]){out.set(part,at);at+=part.length;}return out;
  }
  const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const relNs='http://schemas.openxmlformats.org/package/2006/relationships';
  const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels=items=>decl+'<Relationships xmlns="'+relNs+'">'+items.map(([id,type,target])=>
    '<Relationship Id="'+id+'" Type="'+office+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  const types=overrides=>decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+overrides.map(([p,t])=>
    '<Override PartName="/'+p+'" ContentType="'+t+'"/>').join('')+'</Types>';
  const rootRels=target=>rels([['rId1','officeDocument',target]]);
  function word(title,body){
    const para=(s,bold=false)=>'<w:p><w:r>'+(bold?'<w:rPr><w:b/></w:rPr>':'')+
      '<w:t xml:space="preserve">'+xml(s)+'</w:t></w:r></w:p>';
    return zip({'[Content_Types].xml':types([['word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml']]),
      '_rels/.rels':rootRels('word/document.xml'),
      'word/document.xml':decl+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+
      para(title,true)+String(body).split(/\r?\n/).map(s=>para(s)).join('')+
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>'});
  }
  function csvRows(s){
    const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<String(s).length;i++){
      const c=s[i];
      if(c==='"'){if(quoted&&s[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
      else if(c===','&&!quoted){row.push(cell);cell='';}
      else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}
      else cell+=c;
    }
    if(quoted)throw new Error('A CSV quote is not closed.');
    if(cell||row.length){row.push(cell);rows.push(row);}return rows;
  }
  function column(n){let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
  function sheet(title,body){
    const rows=csvRows(body).slice(0,10000),name=String(title||'Sheet').replace(/[\\/?*\[\]:]/g,' ').slice(0,31)||'Sheet';
    const cells=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.slice(0,256).map((v,j)=>
      '<c r="'+column(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
    return zip({'[Content_Types].xml':types([['xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'],
      ['xl/worksheets/sheet1.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']]),
      '_rels/.rels':rootRels('xl/workbook.xml'),
      'xl/workbook.xml':decl+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="'+office+'"><sheets><sheet name="'+xml(name)+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':rels([['rId1','worksheet','worksheets/sheet1.xml']]),
      'xl/worksheets/sheet1.xml':decl+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+cells+'</sheetData></worksheet>'});
  }
  function pdf(title,body){
    const ascii=s=>String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?');
    const lines=[ascii(title),'',...String(body).split(/\r?\n/).flatMap(s=>{
      s=ascii(s);return s.match(/.{1,90}(?:\s|$)|.{1,90}/g)||[''];
    })];
    const pages=[];for(let i=0;i<lines.length;i+=48)pages.push(lines.slice(i,i+48));
    const objects=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
    const kids=[];
    pages.forEach((ls,i)=>{
      const page=4+i*2,stream=page+1;kids.push(page+' 0 R');
      const content='BT /F1 11 Tf 50 780 Td 15 TL '+ls.map((l,j)=>(j?'T* ':'')+'('+l.replace(/[\\()]/g,'\\$&')+') Tj').join(' ')+' ET';
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents '+stream+' 0 R >>');
      objects.push('<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream');
    });
    objects[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';
    let out='%PDF-1.4\n',offsets=[0];
    objects.forEach((o,i)=>{offsets.push(out.length);out+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
    const start=out.length;out+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('');
    out+='trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';return enc.encode(out);
  }
  function slides(title,body){
    const A='http://schemas.openxmlformats.org/drawingml/2006/main',
      P='http://schemas.openxmlformats.org/presentationml/2006/main';
    const ns=' xmlns:a="'+A+'" xmlns:r="'+office+'" xmlns:p="'+P+'"';
    const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'+
      '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
    const tree=content=>'<p:spTree>'+group+content+'</p:spTree>';
    const shape=(id,name,lines,x,y,w,h,size)=>'<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="'+name+'"/>'+
      '<p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/>'+
      '<a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>'+
      '<p:txBody><a:bodyPr wrap="square"/><a:lstStyle/>'+lines.map(s=>'<a:p><a:r><a:rPr lang="en-US" sz="'+size+'"/>'+
      '<a:t>'+xml(s)+'</a:t></a:r><a:endParaRPr lang="en-US"/></a:p>').join('')+'</p:txBody></p:sp>';
    const pages=String(body||'').split(/\n\s*---\s*\n/).slice(0,100);
    const overrides=[['ppt/presentation.xml','application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'],
      ['ppt/slideMasters/slideMaster1.xml','application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml'],
      ['ppt/slideLayouts/slideLayout1.xml','application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml'],
      ['ppt/theme/theme1.xml','application/vnd.openxmlformats-officedocument.theme+xml']];
    const files={'_rels/.rels':rootRels('ppt/presentation.xml')};
    pages.forEach((page,i)=>{
      const n=i+1;overrides.push(['ppt/slides/slide'+n+'.xml','application/vnd.openxmlformats-officedocument.presentationml.slide+xml']);
      const content=shape(2,'Title',[title+(pages.length>1?' · '+n:'')],600000,350000,11000000,900000,3000)+
        shape(3,'Content',page.split(/\r?\n/),600000,1400000,11000000,4800000,1800);
      files['ppt/slides/slide'+n+'.xml']=decl+'<p:sld'+ns+'><p:cSld>'+tree(content)+'</p:cSld>'+
        '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
      files['ppt/slides/_rels/slide'+n+'.xml.rels']=rels([['rId1','slideLayout','../slideLayouts/slideLayout1.xml']]);
    });
    files['[Content_Types].xml']=types(overrides);
    files['ppt/presentation.xml']=decl+'<p:presentation'+ns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/>'+
      '</p:sldMasterIdLst><p:sldIdLst>'+pages.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join('')+
      '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
    files['ppt/_rels/presentation.xml.rels']=rels([['rId1','slideMaster','slideMasters/slideMaster1.xml'],
      ...pages.map((_,i)=>['rId'+(i+2),'slide','slides/slide'+(i+1)+'.xml'])]);
    const map='<p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/>';
    files['ppt/slideMasters/slideMaster1.xml']=decl+'<p:sldMaster'+ns+'><p:cSld>'+tree('')+'</p:cSld>'+map+
      '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>';
    files['ppt/slideMasters/_rels/slideMaster1.xml.rels']=rels([['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId2','theme','../theme/theme1.xml']]);
    files['ppt/slideLayouts/slideLayout1.xml']=decl+'<p:sldLayout'+ns+' type="blank" preserve="1"><p:cSld name="Blank">'+tree('')+
      '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    files['ppt/slideLayouts/_rels/slideLayout1.xml.rels']=rels([['rId1','slideMaster','../slideMasters/slideMaster1.xml']]);
    const colors={dk1:'151616',lt1:'FFFFFF',dk2:'34302A',lt2:'F4EEE3',accent1:'C69B54',accent2:'557E76',
      accent3:'796A85',accent4:'AA745E',accent5:'5A7694',accent6:'8A915C',hlink:'0563C1',folHlink:'954F72'};
    const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    const line='<a:ln w="12700">'+fill+'<a:prstDash val="solid"/></a:ln>';
    const font='<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
    files['ppt/theme/theme1.xml']=decl+'<a:theme xmlns:a="'+A+'" name="Golem"><a:themeElements><a:clrScheme name="Golem">'+
      Object.entries(colors).map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join('')+
      '</a:clrScheme><a:fontScheme name="Golem"><a:majorFont>'+font+'</a:majorFont><a:minorFont>'+font+
      '</a:minorFont></a:fontScheme><a:fmtScheme name="Golem"><a:fillStyleLst>'+fill.repeat(3)+
      '</a:fillStyleLst><a:lnStyleLst>'+line.repeat(3)+'</a:lnStyleLst><a:effectStyleLst>'+
      '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+fill.repeat(3)+
      '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
    return zip(files);
  }
  async function readPackage(buffer){
    const bytes=new Uint8Array(buffer),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),dec=new TextDecoder();
    let end=-1;
    for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)
      if(view.getUint32(i,true)===0x06054b50){end=i;break;}
    if(end<0)throw new Error('This file is not an Office package.');
    const count=view.getUint16(end+10,true);let at=view.getUint32(end+16,true),total=0;
    if(count>1000)throw new Error('This document has too many parts.');
    const files={};
    for(let n=0;n<count;n++){
      if(at+46>bytes.length||view.getUint32(at,true)!==0x02014b50)throw new Error('Invalid document package.');
      const method=view.getUint16(at+10,true),size=view.getUint32(at+20,true),expanded=view.getUint32(at+24,true),
        nameLen=view.getUint16(at+28,true),extra=view.getUint16(at+30,true),comment=view.getUint16(at+32,true),
        local=view.getUint32(at+42,true),name=dec.decode(bytes.slice(at+46,at+46+nameLen));
      at+=46+nameLen+extra+comment;
      if(!/^(word\/document\.xml|xl\/(?:sharedStrings\.xml|worksheets\/sheet\d+\.xml)|ppt\/slides\/slide\d+\.xml)$/.test(name))continue;
      total+=expanded;if(total>20000000||local+30>bytes.length)throw new Error('Document content is too large.');
      const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
      if(start+size>bytes.length)throw new Error('Invalid document part.');
      let data=bytes.slice(start,start+size);
      if(method===8){
        const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        data=new Uint8Array(await new Response(stream).arrayBuffer());
      }else if(method!==0)throw new Error('Unsupported document compression.');
      if(data.length!==expanded)throw new Error('Invalid document size.');
      files[name]=dec.decode(data);
    }
    return files;
  }
  const unxml=s=>String(s).replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi,m=>{
    const k=m.slice(1,-1),map={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
    if(Object.hasOwn(map,k))return map[k];
    const n=k[1]?.toLowerCase()==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);
    return n>=0&&n<=0x10ffff?String.fromCodePoint(n):m;
  });
  const texts=s=>[...String(s).matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m=>unxml(m[1])).join('');
  async function importOffice(buffer,ext){
    const files=await readPackage(buffer);
    if(ext==='docx'){
      if(!files['word/document.xml'])throw new Error('No Word document content found.');
      return [...files['word/document.xml'].matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map(m=>texts(m[0])).join('\n');
    }
    if(ext==='pptx'){
      const slides=Object.keys(files).filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
      if(!slides.length)throw new Error('No slides found.');
      return slides.map(k=>[...files[k].matchAll(/<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/g)].map(m=>texts(m[0])).join('\n')).join('\n---\n');
    }
    if(ext==='xlsx'){
      const strings=[...(files['xl/sharedStrings.xml']||'').matchAll(/<si(?:\s[^>]*)?>[\s\S]*?<\/si>/g)].map(m=>texts(m[0]));
      const sheets=Object.keys(files).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort();
      if(!sheets.length)throw new Error('No worksheets found.');
      const quote=s=>'"'+String(s).replace(/"/g,'""')+'"';
      return sheets.map(k=>[...files[k].matchAll(/<row(?:\s[^>]*)?>[\s\S]*?<\/row>/g)].map(r=>
        [...r[0].matchAll(/<c(?:\s[^>]*)?>[\s\S]*?<\/c>/g)].map(c=>{
          const v=c[0].match(/<v>([\s\S]*?)<\/v>/)?.[1]||'';
          return quote(/\bt="s"/.test(c[0])?strings[Number(v)]||'':/\bt="inlineStr"/.test(c[0])?texts(c[0]):unxml(v));
        }).join(',')).join('\n')).join('\n');
    }
    throw new Error('Unsupported Office format.');
  }
  return {zip,word,sheet,pdf,slides,csvRows,xml,importOffice};
});
