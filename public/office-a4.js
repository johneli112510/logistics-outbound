// Develop by eligioardales.app
import {zip} from './summary-excel.js';
const W=7560000,H=10692000,emu=n=>Math.round(n*12700);
const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const drawing='http://schemas.openxmlformats.org/drawingml/2006';
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const xml=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const rel=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([kind,path],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+office+'/'+kind+'" Target="'+path+'"/>').join('')+'</Relationships>';
const px=(el,k)=>Number(el.getAttribute(k));
const asData=blob=>new Promise((resolve,reject)=>{
 const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
});
export async function embedded(src){
 if(/^data:image\/(png|jpeg);base64,/i.test(src))return src;
 if(!/^\/(smme-letterhead\.png|api\/shipments\/artwork\/(letterheadImage|stampImage|signatureImage)\/[a-f0-9-]{36}\.(png|jpg))$/.test(src))throw Error('Unsupported print artwork. Check the print preview.');
 const r=await fetch(src,{redirect:'error'});
 if(!r.ok)throw Error('Artwork unavailable. Reload the shipment and check the letterhead, stamp and signature.');
 const blob=await r.blob();
 if(!/^image\/(png|jpeg)$/i.test(blob.type))throw Error('Expected PNG or JPEG artwork.');
 return asData(blob);
}
async function bitmap(data){
 const im=new Image();im.src=data;await im.decode();return im;
}
function textbox(t){
 let x=px(t,'x'),y=px(t,'y'),scale=1;
 for(let g=t.parentElement;g&&g.localName!=='svg';g=g.parentElement){
  const m=g.transform?.baseVal.consolidate()?.matrix;
  if(m){x=m.a*x+m.e;y=m.d*y+m.f;scale*=m.d}
 }
 const size=px(t,'font-size')||9,value=t.textContent,bold=t.getAttribute('font-weight')==='bold';
 const align=t.getAttribute('text-anchor');
 const ctx=document.createElement('canvas').getContext('2d');
 ctx.font=(bold?'bold ':'')+size+'px Arial';
 const length=px(t,'textLength')||ctx.measureText(value).width;
 const left=x-(align==='middle'?length/2:align==='end'?length:0);
 return {x:Math.max(0,left),y:Math.max(0,y-size*scale),w:Math.max(8,Math.min(595-left,length*1.12+6)),h:size*1.55,size,bold,value};
}
async function page(source,edit,assets){
 const svg=source.cloneNode(true),boxes=[];
 const images=svg.querySelectorAll('image');
 if(!images.length)throw Error('Missing letterhead. Check your print preview.');
 for(const el of svg.querySelectorAll('*')){
  if(!['image','rect','line','text','g'].includes(el.localName))throw Error('Unsupported archived page. Use Print.');
  for(const a of [...el.attributes])if(/^on|^style$/i.test(a.name)||/url\s*\(/i.test(a.value))throw Error('Unexpected artwork attribute.');
 }
 for(const im of images){
  const src=im.getAttribute('href')||im.getAttribute('xlink:href');
  if(!assets.has(src)){
   const uri=await embedded(src);await bitmap(uri);assets.set(src,uri);
  }
  im.removeAttribute('xlink:href');im.setAttribute('href',assets.get(src));
 }
 if(edit)for(const t of svg.querySelectorAll('text')){
  if(t.textContent.trim())boxes.push(textbox(t));t.remove();
 }
 const canvas=document.createElement('canvas');
 canvas.width=2480;canvas.height=3508;
 svg.setAttribute('width','2480');svg.setAttribute('height','3508');
 const src=await asData(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
 const img=await bitmap(src),ctx=canvas.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,2480,3508);ctx.drawImage(img,0,0,2480,3508);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 canvas.width=canvas.height=1;
 if(!blob)throw Error('Could not render A4 artwork. Select fewer trucks.');
 return {png:new Uint8Array(await blob.arrayBuffer()),boxes};
}
function wordBox(b,id){
 const style='position:absolute;mso-position-horizontal-relative:page;mso-position-vertical-relative:page;margin-left:'+b.x+'pt;margin-top:'+b.y+'pt;width:'+b.w+'pt;height:'+b.h+'pt;z-index:'+id;
 return '<w:r><w:pict><v:rect id="Text'+id+'" style="'+style+'" stroked="f" filled="f"><v:textbox inset="0,0,0,0"><w:txbxContent><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="'+Math.round(b.size*23)+'" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>'+(b.bold?'<w:b/><w:bCs/>':'')+'<w:sz w:val="'+b.size*2+'"/><w:szCs w:val="'+b.size*2+'"/></w:rPr><w:t xml:space="preserve">'+xml(b.value)+'</w:t></w:r></w:p></w:txbxContent></v:textbox><w10:wrap type="none"/></v:rect></w:pict></w:r>';
}
function wordPage(p,i){
 return '<w:p><w:pPr>'+(i?'<w:pageBreakBefore/>':'')+'<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:pict><v:rect id="A4_'+i+'" style="position:absolute;mso-position-horizontal-relative:page;mso-position-vertical-relative:page;margin-left:0pt;margin-top:0pt;width:595.28pt;height:841.89pt;z-index:-251658240" stroked="f"><v:imagedata r:id="rId'+(i+1)+'"/><w10:wrap type="none"/></v:rect></w:pict></w:r>'+p.boxes.map((b,j)=>wordBox(b,1+j+i*10000)).join('')+'</w:p>';
}
const geometry='<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>';
function anchor(x,y,w,h,inner){
 return '<xdr:absoluteAnchor><xdr:pos x="'+x+'" y="'+y+'"/><xdr:ext cx="'+w+'" cy="'+h+'"/>'+inner.replace('TRANSFORM','<a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+w+'" cy="'+h+'"/></a:xfrm>')+'<xdr:clientData fPrintsWithSheet="1"/></xdr:absoluteAnchor>';
}
function excelBox(b,i){
 const id=i+2;
 return anchor(emu(b.x),emu(b.y),emu(b.w),emu(b.h),'<xdr:sp><xdr:nvSpPr><xdr:cNvPr id="'+id+'" name="Text '+id+'"/><xdr:cNvSpPr txBox="1"/></xdr:nvSpPr><xdr:spPr>TRANSFORM'+geometry+'<a:noFill/><a:ln><a:noFill/></a:ln></xdr:spPr><xdr:txBody><a:bodyPr wrap="none" lIns="0" rIns="0" tIns="0" bIns="0" anchor="t"/><a:lstStyle/><a:p><a:r><a:rPr sz="'+b.size*100+'" b="'+Number(b.bold)+'"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:rPr><a:t>'+xml(b.value)+'</a:t></a:r></a:p></xdr:txBody></xdr:sp>');
}
const picture=anchor(0,0,W,H,'<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="A4 artwork"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr>TRANSFORM'+geometry+'</xdr:spPr></xdr:pic>');
export function packageA4(pages,word){
 const root=word?'word/document.xml':'xl/workbook.xml',kind=word?'wordprocessingml.document':'spreadsheetml.sheet';
 const files={'_rels/.rels':rel([['officeDocument',root]])};
 const types={[root]:kind+'.main'};
 pages.forEach((p,i)=>files[(word?'word':'xl')+'/media/page'+(i+1)+'.png']=p.png);
 if(word){
  files['word/_rels/document.xml.rels']=rel(pages.map((_,i)=>['image','media/page'+(i+1)+'.png']));
  files[root]='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="'+office+'" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w10="urn:schemas-microsoft-com:office:word"><w:body>'+pages.map(wordPage).join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="0" w:bottom="0" w:left="0" w:right="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>';
 }else{
  const nums=pages.map((_,i)=>i+1);
  files[root]='<workbook xmlns="'+main+'" xmlns:r="'+office+'"><sheets>'+nums.map(n=>'<sheet name="Page '+n+'" sheetId="'+n+'" r:id="rId'+n+'"/>').join('')+'</sheets><definedNames>'+nums.map(n=>'<definedName name="_xlnm.Print_Area" localSheetId="'+(n-1)+'">&apos;Page '+n+'&apos;!$A$1:$A$3</definedName>').join('')+'</definedNames></workbook>';
  files['xl/_rels/workbook.xml.rels']=rel(nums.map(n=>['worksheet','worksheets/sheet'+n+'.xml']));
  for(const n of nums){
   const sheet='worksheets/sheet'+n+'.xml',art='drawings/drawing'+n+'.xml';
   types['xl/'+sheet]='spreadsheetml.worksheet';types['xl/'+art]='drawing';
   files['xl/'+sheet]='<worksheet xmlns="'+main+'" xmlns:r="'+office+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="113" customWidth="1"/></cols><sheetData>'+[1,2,3].map(i=>'<row r="'+i+'" ht="280" customHeight="1"/>').join('')+'</sheetData><pageMargins left="0" right="0" top="0" bottom="0" header="0" footer="0"/><pageSetup orientation="portrait" paperSize="9" fitToWidth="1" fitToHeight="1"/><drawing r:id="rId1"/></worksheet>';
   files['xl/worksheets/_rels/sheet'+n+'.xml.rels']=rel([['drawing','../'+art]]);
   files['xl/drawings/_rels/drawing'+n+'.xml.rels']=rel([['image','../media/page'+n+'.png']]);
   files['xl/'+art]='<xdr:wsDr xmlns:xdr="'+drawing+'/spreadsheetDrawing" xmlns:a="'+drawing+'/main" xmlns:r="'+office+'">'+picture+pages[n-1].boxes.map(excelBox).join('')+'</xdr:wsDr>';
  }
 }
 files['[Content_Types].xml']='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/>'+Object.entries(types).map(([p,t])=>'<Override PartName="/'+p+'" ContentType="application/vnd.openxmlformats-officedocument.'+t+'+xml"/>').join('')+'</Types>';
 return new Blob([zip(files)],{type:'application/vnd.openxmlformats-officedocument.'+kind});
}
export async function renderA4(fragments,edit){
 const assets=new Map(),pages=[];
 for(const f of fragments){
  const sheets=f.querySelectorAll('svg.company-sheet');
  if(!sheets.length)throw Error('This archive needs the editable tables option.');
  for(const svg of sheets)pages.push(await page(svg,edit,assets));
 }
 return pages;
}
export async function saveA4(fragments,format,layout,title){
 const word=format==='word',edit=layout==='edit',pages=await renderA4(fragments,edit);
 const a=document.createElement('a');
 a.href=URL.createObjectURL(packageA4(pages,word));
 a.download=title.replace(/[^\p{L}\p{N} ._-]/gu,'-')+(edit?' - editable':' - A4')+(word?'.docx':'.xlsx');
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
