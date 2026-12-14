// Develop by eligioardales.app
// Read only workbook metadata, shared text and the selected map. Never execute formulas.
import {crcTable} from './summary-excel.js';
function check(ok,message='Invalid Excel file. Save a fresh copy as .xlsx.'){
 if(!ok)throw Error(message);
}
export async function mapArchive(file){
 check(/\.xlsx$/i.test(file.name)&&file.size<=3*1024*1024,'Choose an XLSX workbook up to 3 MiB.');
 const data=new Uint8Array(await file.arrayBuffer()),v=new DataView(data.buffer);
 const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let end=data.length-22;
 while(end>=Math.max(0,data.length-65557)&&u32(end)!==0x06054b50)end--;
 check(end>=0&&u32(end)===0x06054b50&&u16(end+10)<=256);
 let offset=u32(end+16),budget=8*1024*1024;
 const entries=new Map();
 for(let i=0;i<u16(end+10);i++){
  check(offset+46<=end&&u32(offset)===0x02014b50);
  const size=u16(offset+28),name=decoder.decode(data.subarray(offset+46,offset+46+size));
  check(!entries.has(name)&&!/vbaProject\.bin$/i.test(name),'Use a macro-free workbook with unique entries.');
  entries.set(name,offset);
  offset+=46+size+u16(offset+30)+u16(offset+32);
 }
 return async function read(name,optional=false){
  if(optional&&!entries.has(name))return '';
  const p=entries.get(name);check(p!==undefined);
  const at=u32(p+42),method=u16(p+10),length=u32(p+24);
  check(at+30<=end&&u32(at)===0x04034b50&&[0,8].includes(method)&&!(u16(p+8)&1));
  const start=at+30+u16(at+26)+u16(at+28),finish=start+u32(p+20);
  check(finish<=end&&length<=budget&&length<=3*1024*1024,'Map data is too large. Use a clean template.');
  budget-=length;
  let raw=data.subarray(start,finish);
  if(method===8){
   const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
   const result=new Uint8Array(length);let cursor=0;
   for await(const chunk of stream){check(cursor+chunk.length<=length);result.set(chunk,cursor);cursor+=chunk.length}
   check(cursor===length);raw=result;
  }
  let crc=-1;
  for(const b of raw)crc=(crc>>>8)^crcTable[(crc^b)&255];
  check(raw.length===length&&(~crc>>>0)===u32(p+16),'Damaged map data. Save another copy.');
  return decoder.decode(raw);
 };
}
const tags=(root,name)=>Array.from(root.getElementsByTagNameNS('*',name));
function parse(source){
 check(!/<!DOCTYPE|<!ENTITY/i.test(source));
 const root=new DOMParser().parseFromString(source,'application/xml');
 check(!tags(root,'parsererror').length);
 return root;
}
const strings=node=>tags(node,'t').map(t=>t.textContent).join('');
export async function openMaps(file){
 const read=await mapArchive(file);
 const workbook=parse(await read('xl/workbook.xml'));
 const links=tags(parse(await read('xl/_rels/workbook.xml.rels')),'Relationship');
 const shared=await read('xl/sharedStrings.xml',true);
 const table=shared?tags(parse(shared),'si').map(strings):[];
 const sheets=tags(workbook,'sheet').filter(s=>!s.hasAttribute('state')||s.getAttribute('state')==='visible');
 check(sheets.length,'No visible worksheets found.');
 return sheets.map(sheet=>({name:sheet.getAttribute('name'),async cells(){
  const id=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  const target=links.find(l=>l.getAttribute('Id')===id)?.getAttribute('Target')||'';
  check(/^(?:\/xl\/)?worksheets\/sheet\d+\.xml$/.test(target),'Choose a standard Excel worksheet.');
  const doc=parse(await read(target.startsWith('/')?target.slice(1):'xl/'+target));
  const cells=Object.create(null);
  for(const c of tags(doc,'c')){
   const key=c.getAttribute('r');
   if(!/^[B-K](?:[2-9]|1\d|2[01])$/.test(key))continue;
   const type=c.getAttribute('t'),v=tags(c,'v')[0]?.textContent??'';
   check(!(key in cells)&&!tags(c,'f').length&&type!=='e','Use plain values without errors or formulas in '+key+'.');
   const value=type==='inlineStr'?strings(c):type==='s'&&v!==''?table[Number(v)]:v;
   check(typeof value==='string','Invalid value in '+key);
   cells[key]=value.trim();
  }
  return cells;
 }}));
}
