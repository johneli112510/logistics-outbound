// Develop by eligioardales.app
import {collect,word,workbook} from './office.js';
import {embedded} from './office-a4.js';
const ns='http://schemas.openxmlformats.org/drawingml/2006';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const imageType='<Default Extension="png" ContentType="image/png"/>';
const emu=n=>Math.round(n*12700);
const links=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([id,type,path])=>'<Relationship Id="rId'+id+'" Type="'+rel+'/'+type+'" Target="'+path+'"/>').join('')+'</Relationships>';
const names='xmlns:a="'+ns+'/main" xmlns:r="'+rel+'" xmlns:wp="'+ns+'/wordprocessingDrawing" xmlns:pic="'+ns+'/picture"';
function wordRow({id,h,pad=0}){
 const space=pad>0?'<w:tr><w:trPr><w:trHeight w:val="'+Math.round(pad*20)+'" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:gridSpan w:val="60"/></w:tcPr><w:p/></w:tc></w:tr>':'';
 const extent='cx="'+emu(517)+'" cy="'+emu(h)+'"';
 return space+'<w:tr><w:tc><w:tcPr><w:tcW w:w="10380" w:type="dxa"/><w:gridSpan w:val="60"/><w:tcMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent '+extent+'/><wp:docPr id="'+id+'" name="Artwork '+id+'"/><a:graphic><a:graphicData uri="'+ns+'/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+id+'" name="Artwork '+id+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext '+extent+'/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:tc></w:tr>';
}
function sheetPicture({id,h,row}){
 const extent='cx="'+emu(517)+'" cy="'+emu(h)+'"';
 return '<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+row+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext '+extent+'/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="'+id+'" name="Artwork '+id+'"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId'+id+'"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext '+extent+'/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData fPrintsWithSheet="1"/></xdr:oneCellAnchor>';
}
export function nativeFile(pages,doc){
 const files={},all=pages.flatMap(rows=>rows.filter(r=>r.art).map(r=>r.art));
 all.forEach((a,i)=>{a.id=i+1;files[(doc?'word':'xl')+'/media/art'+a.id+'.png']=a.png});
 if(doc){
  files['word/_rels/document.xml.rels']=links(all.map(a=>[a.id,'image','media/art'+a.id+'.png']));
  return word(pages,{namespaces:names,types:imageType,files,wordRow});
 }
 const types=imageType+pages.map((_,i)=>'<Override PartName="/xl/drawings/drawing'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>').join('');
 const styles='<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3EFEA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border>'+['left','right','top','bottom'].map(k=>'<'+k+' style="thin"><color rgb="FF606E69"/></'+k+'>').join('')+'</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">'+[[0,0,0],[1,2,1],[1,0,0],[0,0,1]].map(([font,fill,border])=>'<xf xfId="0" fontId="'+font+'" fillId="'+fill+'" borderId="'+border+'" numFmtId="0" applyBorder="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 return workbook(pages,{files,types,styles,drawing(i){
  const pics=pages[i].filter(r=>r.art).map(r=>r.art),n=i+1;
  files['xl/worksheets/_rels/sheet'+n+'.xml.rels']=links([[1,'drawing','../drawings/drawing'+n+'.xml']]);
  files['xl/drawings/_rels/drawing'+n+'.xml.rels']=links(pics.map(a=>[a.id,'image','../media/art'+a.id+'.png']));
  files['xl/drawings/drawing'+n+'.xml']='<xdr:wsDr xmlns:xdr="'+ns+'/spreadsheetDrawing" '+names+'>'+pics.map(sheetPicture).join('')+'</xdr:wsDr>';
  return '<drawing r:id="rId1"/>';
 }});
}
// Only artwork is rasterized. No shipment text goes onto a canvas.
async function strip(images,top,bottom){
 const canvas=document.createElement('canvas'),scale=3;
 canvas.width=Math.round(595.28*scale);canvas.height=Math.round((bottom-top)*scale);
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.translate(0,-top);
 for(const {el,img} of images){
  const [x,y,w,h]=['x','y','width','height'].map(k=>Number(el.getAttribute(k)));
  const ratio=Math.min(w/img.width,h/img.height);
  const adj=w<300?595.28/517:1,dw=img.width*ratio*adj,dh=img.height*ratio*adj;
  ctx.drawImage(img,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
 }
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('Unable to prepare artwork.');
 const row=[];
 row.art={png:new Uint8Array(await blob.arrayBuffer()),h:517*canvas.height/canvas.width};
 return row;
}
export async function nativePages(fragments){
 const pages=collect(fragments),cache=new Map();
 const sheets=fragments.flatMap(f=>[...f.querySelectorAll('svg.company-sheet')]);
 if(sheets.length!==pages.length)throw Error('Use plain tables for this document.');
 for(const [i,svg] of sheets.entries()){
  const rows=pages[i],images=[];
  for(const el of svg.querySelectorAll('image')){
   const src=el.getAttribute('href')||el.getAttribute('xlink:href');
   if(!cache.has(src)){const img=new Image();img.src=await embedded(src);await img.decode();cache.set(src,img)}
   images.push({el,img:cache.get(src)});
  }
  const [letter,...marks]=images;
  if(!letter)throw Error('Missing letterhead. Check the print preview.');
  if(marks.length){
   const top=Math.min(...marks.map(({el})=>Number(el.getAttribute('y'))));
   const bottom=Math.max(...marks.map(({el})=>Number(el.getAttribute('y'))+Number(el.getAttribute('height'))));
   const extra=(bottom-top)*(595.28/517-1)/2;
   const area=await strip(marks,top-extra,bottom+extra);
   const receipt=rows.findIndex(row=>row.length===3&&row[0].border);
   rows.splice(receipt<0?rows.length:receipt+2,0,area);
  }
  rows.unshift(await strip([letter],0,109));
  const footer=await strip([letter],743,841.89);
  // Reserve white space only where the estimated text height leaves room.
  const used=rows.reduce((sum,r)=>sum+(r.art?r.art.h+6:Math.max(13,...r.map(c=>12*Math.ceil(c.value.length/Math.max(1,(c.end-c.start)*.92))+2))),0);
  footer.art.pad=Math.max(0,750-used-footer.art.h);
  rows.push(footer);
 }
 return pages;
}
export async function downloadNative(fragments,format,title){
 const pages=await nativePages(fragments),doc=format==='word',a=document.createElement('a');
 a.href=URL.createObjectURL(nativeFile(pages,doc));
 a.download=title.replace(/[^\p{L}\p{N} ._-]/gu,'-')+' - editable'+(doc?'.docx':'.xlsx');
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
