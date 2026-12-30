// Develop by eligioardales.app
import {zip,excelBook} from './summary-excel.js';
const xml=v=>String(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const line=(value,bold=false)=>[{value,bold,start:0,end:100}];
const num=(el,k)=>Number(el.getAttribute(k));
function loading(el){
 const table=el.querySelector('table'),head=table.tHead.rows[0].cells[0];
 const rows=[line(head.firstChild.textContent+head.childNodes[1].textContent,true),...[...head.querySelectorAll('div')].map(x=>line(x.textContent))];
 const edges=[0,5,17,38,46,55,67,76,84,92,100];
 const add=(values,bold=false)=>rows.push(values.map((value,i)=>({value,bold,start:edges[i],end:edges[i+1]})));
 add([...table.tHead.rows[1].cells].map(c=>c.textContent),true);
 for(const tr of table.tBodies[0].rows){
  const parts=[...tr.querySelectorAll('table tr')];
  parts.forEach((r,i)=>add([i?'':'[  ]',...[...r.cells].map(c=>c.textContent),...[...tr.cells].slice(2).map(c=>i?'':c.textContent)]));
 }
 rows.push(line('Remarks ____________________________________________'),line('Loaded by ______________    Checked by ______________    Date / time ______________'));
 return rows;
}
// Preserve the physical column boundaries of the rendered form, including shared pallet cells.
function svgRows(svg){
 const rows=[],groups=new Map();
 for(const el of svg.querySelectorAll('rect,text')){
  const parent=el.closest('g[transform]')||svg;
  if(!groups.has(parent))groups.set(parent,[]);
  groups.get(parent).push(el);
 }
 for(const nodes of groups.values()){
  const boxes=[],texts=[];
  for(const el of nodes){
   const x=num(el,'x'),y=num(el,'y');
   if(el.localName==='rect'){
    if(el.getAttribute('stroke')&&num(el,'height')<180)boxes.push({x,y,w:num(el,'width'),h:num(el,'height'),lines:[]});
   }else texts.push({x,y,value:el.textContent,bold:el.getAttribute('font-weight')==='bold',title:!!el.closest('[data-manual-title]')});
  }
  const left=Math.min(...boxes.map(b=>b.x)),right=Math.max(...boxes.map(b=>b.x+b.w));
  const pos=x=>Math.round(100*(x-left)/(right-left));
  const bands=new Map();
  const firstBox=Math.min(...boxes.map(b=>b.y));
  const heading=texts.find(t=>t.title);
  const receiptFields=!heading&&boxes.length===6&&boxes[0].w===132;
  function band(y){const k=Math.round(y*10);if(!bands.has(k))bands.set(k,[]);return bands.get(k)}
  for(const t of texts){
   const box=boxes.find(b=>t.x>=b.x&&t.x<=b.x+b.w&&t.y>b.y&&t.y<=b.y+b.h);
   if(box)box.lines.push(t);else band(t.y).push(t);
  }
  for(const b of boxes)band(b.y).push({x:b.x,start:pos(b.x),end:pos(b.x+b.w),value:b.lines.map(t=>t.value).join(' '),bold:b.lines.some(t=>t.bold),border:true});
  for(const [,items] of [...bands].sort(([a],[b])=>a-b)){
   items.sort((a,b)=>a.x-b.x);
   if(items[0].border){
    const row=[];let at=0;
    for(const cell of items){
     if(cell.start>at)row.push({value:'',start:at,end:cell.start,border:true});
     row.push(cell);at=cell.end;
    }
    if(at<100)row.push({value:'',start:at,end:100,border:true});
    rows.push(row);
   }else{
    const parts=[[],[]];
    for(const t of items)parts[t.x>=295?1:0].push(t.value);
    const values=parts.map(a=>a.join('  '));
    const paired=receiptFields&&items[0].y<firstBox||heading&&items[0].y<heading.y;
    if(!paired&&(items.length===1||items.some(t=>t.title)||!values.every(Boolean))){
     rows.push(line(values.join('     ').trim(),items.some(t=>t.bold)));
    }else rows.push(values.map((value,i)=>({value,start:i*50,end:i*50+50,bold:items.some(t=>t.bold)})));
   }
  }
 }
 return rows;
}
export function collect(fragments){
 const pages=fragments.flatMap(f=>[...f.querySelectorAll('svg.company-sheet,.loading-checklist')].map(el=>el.localName==='svg'?svgRows(el):loading(el)));
 if(!pages.length||pages.some(p=>!p.length||p.some(r=>r.some(c=>c.end<=c.start||c.value==='NaN'))))throw Error('This form cannot be exported. Check the preview or use Print.');
 return pages;
}
const wordNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export function word(pages,art=null){
 const borders='<w:tcBorders>'+['top','left','bottom','right'].map(side=>'<w:'+side+' w:val="single" w:sz="4" w:color="606E69"/>').join('')+'</w:tcBorders>';
 function cell({start,end,value,bold,border}){
  start=Math.round(start*.6);end=Math.round(end*.6);
  const rtl=/[\u0600-\u06ff]/.test(value);
  return '<w:tc><w:tcPr><w:tcW w:w="'+(end-start)*173+'" w:type="dxa"/><w:gridSpan w:val="'+(end-start)+'"/>'+(border?borders:'')+(bold&&border?'<w:shd w:fill="E3EFEA"/>':'')+'</w:tcPr><w:p><w:pPr>'+(rtl?'<w:bidi/>':'')+'<w:spacing w:before="18" w:after="18"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>'+(bold?'<w:b/><w:bCs/>':'')+'<w:sz w:val="16"/><w:szCs w:val="16"/>'+(rtl?'<w:rtl/>':'')+'</w:rPr><w:t xml:space="preserve">'+xml(value)+'</w:t></w:r></w:p></w:tc>';
 }
 const body=pages.map(rows=>'<w:tbl><w:tblPr><w:tblW w:w="10380" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+'<w:gridCol w:w="173"/>'.repeat(60)+'</w:tblGrid>'+rows.map(r=>r.art?art.wordRow(r.art):'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+r.map(cell).join('')+'</w:tr>').join('')+'</w:tbl>').join('<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>');
 return new Blob([zip({
 ...art?.files,
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+(art?.types||'')+'</Types>',
 '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':'<w:document xmlns:w="'+wordNS+'" '+(art?.namespaces||'')+'><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="'+(art?240:650)+'" w:right="720" w:bottom="'+(art?240:650)+'" w:left="720" w:header="300" w:footer="300" w:gutter="0"/></w:sectPr></w:body></w:document>'
 })],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
const column=n=>n>0?column(Math.floor((n-1)/26))+String.fromCharCode(65+(n-1)%26):'';
export function workbook(pages,art=null){
 return excelBook(pages.map((rows,i)=>{
  const edges=[...new Set(rows.flatMap(r=>r.flatMap(c=>[c.start,c.end])))].sort((a,b)=>a-b);
  const cols=edges.slice(1).map((x,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+(x-edges[j])*(art?1.04:1.32)+'" customWidth="1"/>').join('');
  const merges=[];
  const data=rows.map((r,j)=>{
   if(r.art){
    r.art.row=j;
    merges.push('<mergeCell ref="A'+(j+1)+':'+column(edges.length-1)+(j+1)+'"/>');
   }
   const height=r.art?r.art.h+5:Math.max(18,...r.map(c=>16*Math.ceil(c.value.length/Math.max(1,(c.end-c.start)*1.04))+5));
   const cells=r.art?'<c r="A'+(j+1)+'"/>':r.map(c=>{
    const left=edges.indexOf(c.start)+1,right=edges.indexOf(c.end),ref=column(left)+(j+1);
    if(right>left)merges.push('<mergeCell ref="'+ref+':'+column(right)+(j+1)+'"/>');
    return '<c r="'+ref+'" s="'+(art?(c.border?(c.bold?1:3):c.bold?2:0):(c.bold?(c.border?1:2):0))+'" t="inlineStr"><is><t xml:space="preserve">'+xml(c.value)+'</t></is></c>';
   }).join('');
   return '<row r="'+(j+1)+'" ht="'+Math.min(409,height)+'" customHeight="1">'+cells+'</row>';
  }).join('');
  return ['Page '+(i+1),'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>'+cols+'</cols><sheetData>'+data+'</sheetData>'+(merges.length?'<mergeCells count="'+merges.length+'">'+merges.join('')+'</mergeCells>':'')+'<printOptions horizontalCentered="1" gridLines="'+(art?0:1)+'"/><pageMargins left="0.3" right="0.3" top="0.45" bottom="0.45" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>'+(art?art.drawing(i):'')+'</worksheet>'];
 }),art);
}
export function downloadOffice(fragments,format,title){
 const pages=collect(fragments),doc=format==='word';
 const a=document.createElement('a');
 a.href=URL.createObjectURL(doc?word(pages):workbook(pages));
 a.download=title.replace(/[^\p{L}\p{N} ._-]/gu,'-')+(pages.length>1?' - '+pages.length+' pages':'')+(doc?'.docx':'.xlsx');
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
