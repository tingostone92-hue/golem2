// Extract readable text from a user-selected PDF.
async function extract(buffer){
  const data=new Uint8Array(buffer);
  if(!data.length||data.length>10000000)throw new Error('Choose a PDF under 10 MB.');
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loading=getDocument({data,disableFontFace:true,useSystemFonts:true});
  let pdf;
  try{
    pdf=await loading.promise;const pages=[];let length=0;
    for(let i=1;i<=Math.min(pdf.numPages,100)&&length<100000;i++){
      const page=await pdf.getPage(i),content=await page.getTextContent();
      const text=content.items.map(x=>x.str==null?'':x.str+(x.hasEOL?'\n':' ')).join('').trim();
      if(text){pages.push('Page '+i+'\n'+text);length+=text.length;}
    }
    if(!pages.length)throw new Error('No text was found. Scanned PDFs need OCR first.');
    return pages.join('\n\n').slice(0,100000);
  }finally{await loading.destroy();}
}
module.exports={extract};
