import {group} from './tabs.js';
import {dateField,dateFormData,enableCalendars} from './date-input.js';
import {displayDate,isoDate} from './dates.js';
import {esc} from './documents.js';
import {parse} from './csv.js';
import {fields,totals} from './tracker-fields.js';
const el=id=>document.getElementById(id);
enableCalendars(window);
let records=[],selected;
async function call(rows){
 const response=await fetch('/api/inbound/tracker',rows?{method:'POST',headers:{'Content-Type':'application/json','X-Logistics-Request':'1'},body:JSON.stringify({rows})}:{});
 const data=await response.json();
 if(!response.ok)throw Error(data.error);
 return data;
}
const columns=[['po','PO'],['supplier','Supplier'],['item','Item'],['project','Project'],['eta','ETA'],['awb','AWB'],['aed','AED value'],['dutyEstimate','Est. duty'],['received','Received'],['storage','Storage'],['posted','Posted'],['released','Released']];
function render(){
 const query=el('search').value.trim().toLowerCase();
 const filtered=records.filter(r=>['po','supplier','item','project','projectNo','awb'].some(k=>String(r[k]??'').toLowerCase().includes(query)));
 el('results').innerHTML='<table><thead><tr>'+columns.map(([,label])=>'<th>'+label+'</th>').join('')+'<th></th></tr></thead><tbody>'+filtered.map(r=>{
  const t=totals(r),data={...r,eta:displayDate(r.eta),received:displayDate(r.received),aed:t.aed?.toFixed(2),dutyEstimate:t.duty?.toFixed(2)};
  return '<tr>'+columns.map(([k])=>'<td>'+esc(data[k])+'</td>').join('')+'<td><button data-id="'+esc(r.id)+'">Open</button></td></tr>';
 }).join('')+'</tbody></table>';
}
async function refresh(){records=await call();render()}
let busy=false,dirty=false;
const modal=el('editor');
el('entry').oninput=()=>{dirty=true};
function canLeave(){return !busy&&(!dirty||confirm('Discard unsaved tracker changes?'))}
modal.oncancel=e=>{if(!canLeave())e.preventDefault()};
modal.onclose=()=>{dirty=false};
window.addEventListener('desk-before-logout',e=>{if(!canLeave())e.preventDefault()});
window.addEventListener('desk-signed-out',()=>{dirty=false;busy=false});
window.addEventListener('beforeunload',e=>{if(dirty||busy&&modal.open){e.preventDefault();e.returnValue=''}});

async function run(fn){if(busy)return;busy=true;el('import').disabled=true;el('entry').inert=true;el('tracker-error').textContent='';try{el('feedback').textContent='';await fn()}catch(e){el(modal.open?'tracker-error':'feedback').textContent=e.message}finally{el('entry').inert=false;busy=false;el("import").disabled=false}}
function edit(row={}){
 if(busy)return;
 dirty=false;el('tracker-error').textContent='';selected=row;
 const groups=[['Purchase order',0,9],['Project',9,13],['Logistics',13,19],['Receiving and storage',19,25]];
 el('fields').innerHTML=groups.map(([label,from,to])=>'<fieldset><legend>'+label+'</legend><div class="grid">'+fields.slice(from,to).map(([k,title,type])=>type==='date'?dateField(title,k,row[k]):'<label>'+title+'<input name="'+k+'" type="'+(type||'text')+'" '+(type==='number'?'step="any" ':'')+'value="'+esc(row[k])+'"></label>').join('')+'</div></fieldset>').join('');
 group(el('fields'),'Tracker sections','fieldset');
 el('editor').showModal();
}
el('search').oninput=render;
el('add').onclick=()=>edit();
el('close').onclick=()=>{if(canLeave())modal.close()};
el('results').onclick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id)edit(records.find(r=>r.id===id))};
el('entry').onsubmit=e=>{e.preventDefault();run(async()=>{
 await call([{...selected,...Object.fromEntries(dateFormData(e.target))}]);dirty=false;modal.close();try{await refresh()}catch{throw Error('Saved. Reload the tracker before entering another record.')}
})};
el('import').onchange=e=>run(async()=>{
 const file=e.target.files[0];if(!file)return;e.target.value='';
 if(file.size>3000000)throw Error('CSV exceeds 3 MB.');
 const rows=parse(await file.text(),['id','po','supplier'],['id',...fields.map(([k])=>k)],3000);
 if(rows.some(r=>!/^SMME-[0-9]+$/.test(r.id)||!(r.po||r.supplier||r.item)))throw Error('Use the converted SMME tracker CSV.');
 for(const row of rows)for(const [k,label,type] of fields){
  if(type==='date'&&row[k]?.includes('/')){
   const date=isoDate(row[k]);if(!date)throw Error('Check '+label+' in '+row.id);row[k]=date;
  }
 }
 let added=0;
 for(let i=0;i<rows.length;i+=40)added+=(await call(rows.slice(i,i+40))).added;
 await refresh();el('feedback').textContent=added+' rows imported. Existing row IDs were skipped.';e.target.value='';
});
run(refresh);
