import {tabs,direct,labelOf} from './tabs.js';
import {dateField,dateFormData,enableCalendars} from './date-input.js';
import {displayDate} from './dates.js';
// Develop by eligioardales.app
import {shipmentGroups,totals} from './tracker-fields.js';
import {esc} from './documents.js';
const app=document.querySelector('#inbound'),feedback=document.querySelector('#feedback');
enableCalendars(window);
let shipment=null,signedInUser='';
const dirtyForms=new Set();
const canLeave=()=>!dirtyForms.size||confirm('Discard unsaved inbound changes?');
window.addEventListener('beforeunload',event=>{
 if(dirtyForms.size||app.inert){event.preventDefault();event.returnValue=''}
});
window.addEventListener('desk-before-logout',event=>{if(app.inert||!canLeave())event.preventDefault()});
window.addEventListener('desk-signed-out',()=>dirtyForms.clear());
function redisplay(saved,submitted){
 // Preserve any other section the receiver was editing, including invalid dates.
 dirtyForms.delete(submitted.id);
 const keep=[...dirtyForms].map(id=>app.querySelector('#'+id)).filter(Boolean);
 detail(saved);
 for(const old of keep){
  const fresh=app.querySelector('#'+old.id);
  if(!fresh)continue;
  const fields=[...old.querySelectorAll('input,textarea,select')];
  const next=[...fresh.querySelectorAll('input,textarea,select')];
  fields.forEach((field,i)=>{if(next[i]&&field.name===next[i].name)next[i].value=field.value});

 }
 feedback.textContent=(submitted.id==='receive'?'Receipt recorded.':'Shipment details saved.')+(keep.length?' The other section still has unsaved changes.':'');
}
async function request(path='',body,method=body?'POST':'GET'){
 const headers={'X-Logistics-Request':'1'};
 if(body){headers['Content-Type']='application/json';if(shipment)headers['If-Match']=String(shipment.revision)}
 const response=await fetch('/api/inbound'+path,{method,headers,body:body?JSON.stringify(body):undefined});
 if(!path&&method==='GET'&&response.ok)signedInUser=decodeURIComponent(response.headers.get('X-Logistics-User')||'');
 let data;
 try{data=await response.json()}catch{throw Error('Could not confirm the inbound request. Check receipt history before retrying.')}
 if(!response.ok)throw Error(data.error||'Request failed');
 return data;
}
async function run(fn){
 if(app.inert)return;
 app.inert=true;feedback.textContent='';
 try{await fn()}catch(e){feedback.textContent=e.message}finally{app.inert=false}
}
const button=(action,title)=>'<button type="button" data-action="'+action+'">'+title+'</button>';
const field=(name,label,type='text',required=true)=>type==='date'?dateField(label,name,'',required):'<label>'+label+'<input name="'+name+'" type="'+type+'" '+(required?'required ':'')+(type==='number'?'min="1" max="100000000" step="1"':'maxlength="240"')+'></label>';
const table=(head,rows)=>'<div class="scroll"><table><thead><tr>'+head.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const row=cells=>'<tr>'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
async function list(){
 const shipments=await request();shipment=null;dirtyForms.clear();
 app.innerHTML='<div class="bar"><h1>Inbound shipments</h1>'+button('new','New inbound shipment')+'</div>'+
 (shipments.length?table(['Inbound reference','Supplier','Purchase order','Project','AWB / Delivery order','Expected arrival','Status','Created by'],shipments.map(s=>row(['<button data-id="'+esc(s.id)+'">'+esc(s.reference)+'</button>',...['supplier','po','project','awb','eta','stage'].map(k=>esc(k==='eta'?displayDate(s[k]):s[k])),esc(s.createdBy||'Not recorded')]))):'<p>No inbound shipments yet.</p>');
}
function line(){
 return '<div class="grid inbound-line">'+field('item','Item / BOQ reference')+field('description','Description')+field('uom','Unit')+field('expected','Expected quantity','number')+button('remove','Remove line')+'</div>';
}
function shipmentDetails(s={}){
 const saved=s.details||{}, amounts=totals(saved);
 const received=s.history?.at(-1)?.date;
 return shipmentGroups.map(([title,fields])=>'<details class="panel"><summary>'+title+'</summary><div class="grid">'+fields.map(([key,label,type])=>{
  if(type==='date')return dateField(label,'detail-'+key,saved[key]);
  if(type==='calculated')return '<label>'+label+'<input data-estimated-duty readonly value="'+(amounts.duty?.toFixed(2)??'')+'"></label>';
  if(type==='textarea')return '<label class="inbound-wide">'+label+'<textarea name="detail-'+key+'" rows="5" maxlength="3000">'+esc(saved[key])+'</textarea></label>';
  return '<label>'+label+'<input '+(['orderedBy','manager','leader'].includes(key)?'list="staff-choices" ':'')+'name="detail-'+key+'" type="'+(type||'text')+'" '+(type==='number'?'step="any" min="0" ':'')+'maxlength="240" value="'+esc(saved[key])+'"></label>';
 }).join('')+'</div>'+(title==='Logistics details'&&amounts.aed!=null?'<p>AED value '+amounts.aed.toFixed(2)+'</p>':'')+
 (title==='Receiving and storage'&&received?'<p>Latest recorded receipt '+esc(displayDate(received))+'</p>':'')+'</details>').join('');
}
function readDetails(data){
 return Object.fromEntries([...data].filter(([key])=>key.startsWith('detail-')).map(([key,value])=>[key.slice(7),value]));
}
let sectionState={};
function inboundTabs(){
 if(!app.ownerDocument)return;
 const plan=app.querySelector('#plan'),form=plan||app.querySelector('#shipment-details');
 const sections=direct(form,'section,details');
 const rows=sections.map(el=>[el.tagName==='SECTION'&&!el.querySelector('h2')?'Main':labelOf(el),el]);
 if(!plan){
  const receive=app.querySelector('#receive'),history=app.querySelector('[data-receipt-history]');
  rows.push(['Receive items',receive],['Receipt history',history]);
 }
 tabs(app,'Inbound sections',rows,sectionState,'inbound',form,panel=>{
  if(!plan)form.hidden=!form.contains(panel);
 });
}
function create(){
 shipment=null;sectionState={};
 app.innerHTML=button('list','← Inbound shipments')+'<h1>New inbound shipment</h1><p>Created by: <strong>'+esc(signedInUser)+'</strong></p><form id="plan"><section class="panel grid">'+field('reference','Inbound reference')+field('supplier','Supplier')+field('po','Purchase order')+field('warehouse','Receiving location')+field('eta','Expected arrival','date',false)+'</section>'+shipmentDetails()+'<section class="panel"><h2>Expected items</h2><div id="lines">'+line()+'</div>'+button('add','Add item')+'</section><button class="primary">Save expected shipment</button></form>';
 inboundTabs();
}
function detail(s){
 if(shipment?.id!==s.id)sectionState={};
 shipment=s;
 const complete=s.stage==='Received';
 app.innerHTML=button('list','← Inbound shipments')+'<div class="bar"><h1>'+esc(s.reference)+'</h1><span class="tag">'+esc(s.stage)+'</span>'+button('delete','Move to Recycle Bin')+'</div><p>Created by: <strong>'+esc(s.createdBy||'Not recorded')+'</strong></p><p><a class="link" href="/customs.html?inbound='+encodeURIComponent(s.id)+'">Customs &amp; attestation</a></p><p>'+[s.supplier,'PO '+s.po,s.warehouse,displayDate(s.eta)].filter(Boolean).map(esc).join(' · ')+'</p><form id="shipment-details">'+shipmentDetails(s).replace('<div class="grid">','<div class="grid">'+dateField('Expected arrival','eta',s.eta))+'<button type="submit">Save shipment details</button></form><form id="receive"><section class="panel">'+table(['Item','Description','Unit','Expected','Received','Outstanding',...(complete?[]:['Receive now'])],s.lines.map(l=>row([...[l.item,l.description,l.uom,l.expected,l.received,l.expected-l.received].map(esc),...(complete?[]:['<input aria-label="Receive '+esc(l.item)+'" name="qty" type="number" min="0" step="1" max="'+(l.expected-l.received)+'" value="0">'])])))+'</section>'+
 (complete?'':'<div class="grid">'+field('reference','Supplier delivery note')+field('date','Receipt date','date')+'</div><button class="primary">Record receipt</button>')+'</form><section class="panel" data-receipt-history><h2>Receipt history</h2>'+
 (s.history.length?table(['Date','Delivery note','Received items','Recorded by'],s.history.map(h=>row([esc(displayDate(h.date)),esc(h.reference),h.quantities.map((n,i)=>n?esc(s.lines[i].item)+' × '+n:'').filter(Boolean).join(', '),esc(h.actor)]))):'<p>No receipts recorded.</p>')+'</section>';
 inboundTabs();
}
app.addEventListener('input',e=>{
 if(e.target.form)dirtyForms.add(e.target.form.id);
 const form=e.target.form,box=form?.querySelector('[data-estimated-duty]');
 if(!box)return;
 box.value=totals(readDetails(new FormData(form))).duty?.toFixed(2)??'';
});
app.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(app.inert)return;
 if((b.dataset.id||['list','new','delete'].includes(b.dataset.action))&&!canLeave())return;
 if(b.dataset.id)run(async()=>detail(await request('/'+b.dataset.id)));
 if(b.dataset.action==='delete'&&confirm('Move '+shipment.reference+' to the Recycle Bin? Only saved changes can be restored.'))run(async()=>{await request('/'+shipment.id,{},'DELETE');await list();feedback.textContent='Shipment moved to the Recycle Bin.'});
 if(b.dataset.action==='list')run(list);
 if(b.dataset.action==='new')create();
 if(b.dataset.action==='add'){dirtyForms.add('plan');app.querySelector('#lines').insertAdjacentHTML('beforeend',line())}
 if(b.dataset.action==='remove'&&app.querySelectorAll('.inbound-line').length>1){dirtyForms.add('plan');b.closest('.inbound-line').remove()}
});
app.addEventListener('submit',e=>{
 e.preventDefault();const form=e.target;
 run(async()=>{
  const data=dateFormData(form);
  if(form.id==='plan'){
   const body=Object.fromEntries(['reference','supplier','po','warehouse','eta'].map(k=>[k,data.get(k)]));
   body.details=readDetails(data);
   body.lines=[...form.querySelectorAll('.inbound-line')].map(el=>Object.fromEntries([...el.querySelectorAll('input')].map(i=>[i.name,i.type==='number'?Number(i.value):i.value])));
   detail(await request('',body));dirtyForms.clear();
  }else if(form.id==='shipment-details'){
   redisplay(await request('/'+shipment.id+'/details',{...readDetails(data),eta:data.get('eta')||''}),form);
  }else redisplay(await request('/'+shipment.id+'/receive',{reference:data.get('reference'),date:data.get('date'),quantities:data.getAll('qty').map(Number)}),form);
 });
});
run(async()=>{await list();const id=new URLSearchParams(globalThis.location?.search||'').get('record');if(id&&/^[a-f0-9-]{36}$/.test(id))detail(await request('/'+id))});
