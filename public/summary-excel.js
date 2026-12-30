// Develop by eligioardales.app
import {displayDate,dubaiTime} from './dates.js';
// Store UTF-8 XML parts in a ZIP without compression. No external scripts or services.
const encode=s=>new TextEncoder().encode(s);
export const crcTable=Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
 return n;
});
export function zip(files){
 const blocks=[],directory=[];
 let offset=0,length=0;
 const bytes=(...fields)=>new Uint8Array(fields.flatMap(([v,n])=>Array.from({length:n},(_,i)=>(v>>>(8*i))&255)));
 for(const [path,xml] of Object.entries(files)){
  const name=encode(path),data=xml instanceof Uint8Array?xml:encode(xml);
  let sum=-1;
  for(const b of data)sum=(sum>>>8)^crcTable[(sum^b)&255];
  const info=[[20,2],[0,2],[0,2],[0,2],[33,2],[~sum,4],[data.length,4],[data.length,4],[name.length,2],[0,2]];
  const local=bytes([0x04034b50,4],...info);
  const central=bytes([0x02014b50,4],[20,2],...info,[0,10],[offset,4]);
  blocks.push(local,name,data);directory.push(central,name);
  length+=central.length+name.length;offset+=local.length+name.length+data.length;
 }
 const n=directory.length/2;
 return new Blob([...blocks,...directory,bytes([0x06054b50,4],[0,4],[n,2],[n,2],[length,4],[offset,4],[0,2])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const col=n=>n>0?col(Math.floor((n-1)/26))+String.fromCharCode(65+(n-1)%26):'';
const xml=v=>String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const styles='<styleSheet xmlns="'+main+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
 ['143F36','D9EFE7','E4EDF7'].map(x=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+x+'"/></patternFill></fill>').join('')+
 '</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">'+[0,2,3,4].map((fill,i)=>'<xf xfId="0" numFmtId="0" borderId="0" fontId="'+(i===1?1:0)+'" fillId="'+fill+'" applyAlignment="1" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
export function sheet(title,note,headers,widths,rows,colors,freeze,tracker=false){
 const start=tracker?4:3;
 const groups=tracker?['B3:J3','K3:N3','O3:V3','W3:AA3','AB3:AK3']:[];
 const grouping=tracker?row(3,headers.map((_,i)=>({1:'PURCHASE ORDER DETAILS',10:'PROJECT DETAILS',14:'LOGISTICS DETAILS',22:'RECEIVING AND STORAGE',27:'ADDITIONAL DETAILS'}[i]||'')),24):'';
 const end=col(headers.length);
 if(headers.length>16384)throw Error('Too many truck columns for Excel.');
 function row(n,values,height){
  return '<row r="'+n+'" ht="'+height+'" customHeight="1">'+values.map((v,i)=>{
   const cell='<c r="'+col(i+1)+n+'" s="'+(n===1||n===3||n===start?1:n===2?2:colors[i]||0)+'"';
   return typeof v==='number'&&Number.isFinite(v)?cell+'><v>'+v+'</v></c>':cell+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
  }).join('')+'</row>';
 }
 const cols=widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('');
 return '<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane xSplit="'+freeze+'" ySplit="'+start+'"  topLeftCell="'+col(freeze+1)+(start+1)+'" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+
 row(1,[title],32)+row(2,[note],32)+grouping+row(start,headers,42)+rows.map((r,i)=>row(i+start+1,r,Math.min(400,Math.max(42,...r.map((v,j)=>16*Math.ceil(String(v??"").length/(widths[j]||20))))))).join('')+'</sheetData><autoFilter ref="A'+start+':'+end+(rows.length+start)+'"/><mergeCells count="'+(groups.length+2)+'"><mergeCell ref="A1:'+end+'1"/><mergeCell ref="A2:'+end+'2"/>'+groups.map(g=>'<mergeCell ref="'+g+'"/>').join('')+'</mergeCells></worksheet>';
}
export function workbook(model,unsaved=false){
 const headers=['BOQ ref.','Item','Ordered'],widths=[15,48,18],colors=[0,0,0],truckRows=[];
 for(const g of model.groups){
  for(const c of g.columns){
   headers.push([g.label,'Main Truck '+c.number,c.plate||'No plate',displayDate(c.date)].join('\n'));widths.push(24);colors.push(g.view?2:0);
   truckRows.push([g.label,g.destination,'Main Truck '+c.number,c.plate||'',displayDate(c.date)]);
  }
  if(!g.columns.length)truckRows.push([g.label,g.destination,'No main trucks','',g.dispatch]);
  headers.push(g.label+'\nTotal');widths.push(21);colors.push(g.view?2:3);
 }
 headers.push('Total allocated','Remaining','Staged billing');widths.push(20,17,36);colors.push(3,2,0);
 const rows=model.rows.map(r=>[String(r.ref??''),r.description,r.ordered,...r.cells,r.total,r.left,r.detail]);
 const note='Dubai '+dubaiTime(new Date())+' · Includes draft allocations. Main order lines only.'+(unsaved?' Includes unsaved edits.':'');
 const a=sheet('Order summary · '+model.project,note,headers,widths,rows,colors,3);
 const b=sheet('Deliveries · '+model.project,note,['Delivery and status','Destination','Main truck','Vehicle number','Dispatch date'],[28,48,22,24,23],truckRows,[2],1);
 return excelBook([['Order summary',a],['Deliveries',b]]);
}
export function excelBook(pages,art=null){
 const links=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([type,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
 const paths=pages.map((_,i)=>'worksheets/sheet'+(i+1));
 return zip({
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+(art?.types||'')+['workbook',...paths,'styles'].map(path=>'<Override PartName="/xl/'+path+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+(path==='workbook'?'sheet.main':path==='styles'?'styles':'worksheet')+'+xml"/>').join('')+'</Types>',
 '_rels/.rels':links([['officeDocument','xl/workbook.xml']]),
 'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+pages.map(([name],i)=>'<sheet name="'+xml(name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>',
 'xl/_rels/workbook.xml.rels':links([...paths.map(path=>['worksheet',path+'.xml']),['styles','styles.xml']]),
 'xl/styles.xml':art?.styles||styles,...art?.files,...Object.fromEntries(pages.map(([,body],i)=>['xl/'+paths[i]+'.xml',body]))
 });
}
