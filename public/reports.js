// Develop by eligioardales.app
import {makeReport,modules} from './report-excel.js';
import {parse} from './csv.js';
import {tabs} from './tabs.js';
import {dubaiTime} from './dates.js';
const el=id=>document.getElementById(id),message=text=>el('feedback').textContent=text;
async function get(url,body){
 const response=await fetch(url,body?{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json','X-Logistics-Request':'1'}}:{});
 if(!response.ok)throw Error((await response.json().catch(()=>({}))).error||'Request failed. Reload and try again.');
 return response.json();
}
async function download(kind){
 const selected=kind==='all'?Object.keys(modules):[kind],keys=selected.flatMap(k=>modules[k]);
 const data={};
 for(const source of [...selected,...(selected.includes('inbound')?['tracker']:[])]){
  let after='',page=0;
  do{
   message('Preparing '+source+' · page '+(++page));
   const batch=await get('/api/reports/'+source+'?after='+encodeURIComponent(after));
   for(const [key,rows] of Object.entries(batch.data)){
    data[key]??=[];
    for(const row of rows)data[key].push(row);
   }
   after=batch.next;
  }while(after);
 }
 const link=document.createElement('a');
 link.href=URL.createObjectURL(makeReport(keys,data));
 link.download='Logistics-'+kind+'-'+dubaiTime(new Date()).slice(0,10).replaceAll('/','-')+'.xlsx';
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 message('Excel prepared · '+keys.length+' sheets. '+keys.map(k=>k+' '+(data[k]?.length||0)).join(' · '));
}
const buttons=document.querySelectorAll('[data-report]');
for(const b of buttons)b.onclick=async()=>{
 buttons.forEach(x=>x.disabled=true);
 try{await download(b.dataset.report)}catch(e){message('Export stopped. '+e.message)}
 finally{buttons.forEach(x=>x.disabled=false)}
};
function table(id,labels,rows){
 const tab=document.createElement('table');
 for(const [i,row] of [labels,...rows].entries()){
  const tr=tab.insertRow();
  for(const value of row){
   const cell=document.createElement(i?'td':'th');cell.textContent=value??'';tr.append(cell);
  }
 }
 el(id).replaceChildren(tab);
}
let saved,proposed;
function showDirectory(rows=null){
 proposed=rows;
 el('review').textContent=rows?rows.length+' proposed entries. This will replace all existing entries.':'Current directory';
 table('people',['Display name','Email'],(rows||saved.rows).map(r=>[r.name,r.email]));
 el('apply').disabled=el('cancel').disabled=!rows;
}
function show(d){
 saved=d;
 el('mode').textContent=(d.ready?'Relay configured':'Relay settings incomplete')+' · Shipment emails '+(d.enabled&&d.ready?'enabled':'preview only')+' · Customs emails '+(d.customs&&d.ready?'enabled':'off');
 el('directory-info').textContent=(d.warning||'')+' '+d.names.length+' people · '+(d.updated?'Updated by '+d.actor+' on '+dubaiTime(d.updated):'No CSV uploaded yet');
 showDirectory();
 table('events',['Dubai time','Subject','Status','Recipients','Unmatched names','Attempts'],d.events.map(x=>[dubaiTime(x.stamp),x.subject,x.status,x.matched,x.missing,x.attempts]));
}
el('upload').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 showDirectory();e.target.disabled=true;
 try{
  if(file.size>250000)throw Error('CSV exceeds 250 KB.');
  const rows=parse(await file.text(),['name','email'],['name','email'],1000);
  showDirectory(rows);message('Review the replacement list before applying.');
 }catch(error){message(error.message)}
 finally{e.target.value='';e.target.disabled=false}
};
el('cancel').onclick=()=>{showDirectory();message('Directory unchanged.')};
el('apply').onclick=async()=>{
 if(!proposed||!confirm('Replace the notification directory with '+proposed.length+' entries?'))return;
 el('automation').inert=true;
 try{show(await get('/api/automation',{rows:proposed,revision:saved.revision}));message('Directory updated. Reopen shipment forms to refresh name choices.')}
 catch(e){message(e.message)}finally{el('automation').inert=false}
};
el('refresh').onclick=async()=>{
 if(proposed&&!confirm('Discard the pending directory preview and refresh?'))return;
 try{show(await get('/api/automation'))}catch(e){message(e.message)}
};
get('/api/automation').then(d=>{
 if(!d.admin)return;
 show(d);tabs(document.querySelector('main'),'Reports and automation',[['Excel reports',el('downloads')],['Personnel & email',el('automation')],['Notification log',el('activity')]]);
}).catch(e=>message('Notification settings unavailable. '+e.message));
