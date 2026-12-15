import {tabs,direct,labelOf,revealField} from './tabs.js';
import {moveToBin} from './move-to-bin.js';
// Develop by eligioardales.app
import {esc as e} from './documents.js';
import {displayDate,dubaiTime} from './dates.js';
import {dateField,dateFormData,enableCalendars} from './date-input.js';
import {sources,checklist,summary,alertFor,states,taskFields,closed,modes,zones,purposes,countries} from './customs-rules.js';
import {currencyCodes} from './currency.js';
const root=document.querySelector('#customs'),msg=document.querySelector('#feedback'),base='/api/customs';
enableCalendars(window);
const $=s=>root.querySelector(s),params=new URLSearchParams(location.search);
let link=params.get('outbound')||params.get('inbound')||'',busy=false,dirty=false,admin=false,actor='',items=[],current=null,filter='Active',lists={},draft={};
const field=(title,k,v='',attrs='')=>'<label>'+e(title)+'<input '+(['owner','coordinator'].includes(k)?'list="staff-choices" ':'')+'name="'+k+'" value="'+e(v)+'" maxlength="240" '+attrs+'></label>';
const area=(label,k,v='')=>'<label class="wide">'+e(label)+'<textarea name="'+k+'" maxlength="1200">'+e(v)+'</textarea></label>';
const opt=(k,label,v)=>'<option value="'+e(k)+'" '+(k===v?'selected':'')+'>'+e(label)+'</option>';
const select=(title,k,values,v)=>'<label>'+e(title)+'<select name="'+k+'">'+values.map(x=>Array.isArray(x)?opt(...x,v):opt(x,x,v)).join('')+'</select></label>';
const button=(label,a,key='',cls='')=>'<button type="button" data-action="'+a+'" data-key="'+e(key)+'" class="'+cls+'">'+e(label)+'</button>';
const submit=label=>'<button class="primary">'+e(label)+'</button>';
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const tr=cols=>'<tr>'+cols.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
const notice='<p class="note-box">Planning checklist only. Confirm applicability, official deadlines and release with the broker or authority. Completing tasks never authorizes dispatch.</p>';
const back=()=>button('← Customs cases','home');
function replace(html){root.innerHTML=html;dirty=false;window.scrollTo(0,0)}
async function api(path=base,body,rev){
 const raw=body instanceof File;
 const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':raw?body.type:'application/json','If-Match':String(rev||0),'X-Logistics-Request':'1'},body:raw?body:JSON.stringify(body)});
 if(r.status===401)throw Error('Session expired. Sign in again.');
 const data=await r.json().catch(()=>({error:'Unexpected server response.'}));
 if(!r.ok||data.error)throw Error(data.error||'Request failed.');
 return data;
}
async function run(fn){
 if(busy)return;
 busy=true;root.inert=true;msg.textContent='';
 try{await fn()}catch(err){msg.textContent=err.message}
 finally{busy=false;root.inert=false}
}
const urgent=a=>['Overdue','Rejected','On hold'].includes(a.alert);
function visible(){
 const term=$('#query').value.trim().toLowerCase();
 return items.filter(r=>(!link||r.link===link)&&
  (filter==='Archived'?r.stage==='Archived':r.stage!=='Archived'&&(filter==='Active'||(filter==='Urgent'?r.alerts.some(urgent):filter==='Reminders'?r.alerts.length:r.kind===filter)))&&
  [r.ref,r.kind,r.label,r.project,r.owner,r.scope,r.from,r.to,...r.alerts.map(a=>a.owner)].join(' ').toLowerCase().includes(term));
}
function renderList(){
 const rows=visible();
 const alerts=rows.flatMap(r=>r.alerts.map(a=>({...a,r}))).sort((a,b)=>Number(urgent(b))-Number(urgent(a))||a.due.localeCompare(b.due));
 $('#results').innerHTML=(alerts.length?'<details '+(filter==='Urgent'||filter==='Reminders'?'open':'')+'><summary>Notifications · '+alerts.length+'</summary>'+table(['Case','Task','Assigned to','Due','Alert'],alerts.map(a=>tr([button(a.r.ref,'open',a.r.id),e(a.title),e(a.owner),displayDate(a.due),'<span class="warn">'+e(a.alert)+'</span>'])))+'</details>':'')+
 '<section class="panel">'+(rows.length?table(['Case / shipment','Route','Owner','Movement','Progress','Status'],rows.map(r=>tr([button(r.ref,'open',r.id)+'<br>'+e(r.label)+'<br>'+e(r.project),e(r.kind)+'<br>'+e(r.from)+' → '+e(r.to)+'<br>'+e(r.scope),e(r.owner),displayDate(r.date)||'—',(r.total-r.remaining)+' / '+r.total+'<br><progress class="progress" max="'+r.total+'" value="'+(r.total-r.remaining)+'"></progress>',e(r.stage)+(r.alerts.length?'<br><small>'+r.alerts.length+' reminders</small>':'')]))):'<h2>No matching cases</h2><p>Choose New case to plan a shipment or local warehouse movement.</p>')+'</section>';
 const results=$('#results');
 if(results.ownerDocument&&alerts.length){
  const list=results.querySelector('section'),alertsBox=results.querySelector('details');
  tabs(results,'Customs lists',[['Cases',list],['Notifications · '+alerts.length,alertsBox,'alerts']],{view:['Reminders','Urgent'].includes(filter)?'alerts':'Cases'},'view',alertsBox);
 }
}
async function home(){
 const data=await api();admin=data.admin;actor=data.actor;items=data.items;current=null;
 const list=items.filter(r=>(!link||link===r.link)&&r.stage!=='Archived');
 replace('<div class="bar"><h1>Customs &amp; attestation</h1>'+button('+ New case','new','','primary')+'</div>'+
 (link?'<p>Showing the selected shipment. '+button('All shipments','all')+'</p>':'')+
 '<div class="meter">'+[['Active',list.length],['Reminders',list.filter(r=>r.alerts.length).length],['Urgent',list.filter(r=>r.alerts.some(urgent)).length]].map(([key,n])=>'<button data-action="filter" data-key="'+key+'" class="'+(filter===key?'active':'')+'"><b>'+n+'</b>'+key+' cases</button>').join('')+'</div>'+
 '<div class="actions"><label>Search<input id="query" type="search" placeholder="Case, project, route or owner"></label><label>View<select id="view">'+['Active','Reminders','Urgent','Inbound','Outbound','Local','Archived'].map(x=>opt(x,x,filter)).join('')+'</select></label>'+button('Refresh','home')+button('Download CSV','export')+'</div><div id="results"></div>');
 $('#query').oninput=renderList;$('#view').onchange=ev=>{filter=ev.target.value;renderList();highlight()};
 renderList();
}
function highlight(){root.querySelectorAll('.meter button').forEach(b=>b.classList.toggle('active',b.dataset.key===filter))}
function download(){
 const headers=['Case','Type','Shipment','Project','Scope','From','To','Mode','Owner','Movement date','Status','Outstanding tasks','Reminders'];
 const rows=visible().map(r=>[r.ref,r.kind,r.label,r.project,r.scope,r.from,r.to,r.mode,r.owner,displayDate(r.date),r.stage,r.remaining,r.alerts.map(a=>a.title+' '+a.alert).join(' | ')]);
 saveCSV(headers,rows,'customs-cases.csv');
}
function exportCase(r){
 const headings=['Case','Project','Linked record','Phase','Task','Status','Assigned to','Due','Submitted','Completed','Reference','Authority','Fee AED','Custody','Copies','Courier','Notes','Evidence','Reviewed by'];
 const data=r.tasks.map(t=>[r.ref,r.project,r.source.label,t.phase,t.title,t.status,t.owner,displayDate(t.due),displayDate(t.submitted),displayDate(t.completed),t.reference,t.authority,t.fee,t.custody,t.copies,t.courier,t.note,t.file?'Yes':'No',t.by]);
 saveCSV(headings,data,'customs-checklist.csv');
}
function saveCSV(headers,rows,filename){
 const csv=[headers,...rows].map(row=>row.map(v=>'"'+String(v??'').replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function operational(r){
 return '<div class="grid">'+field('Project','project',r.project)+field('Case owner','owner',r.owner,'required')+field('Escalation contact','coordinator',r.coordinator)+dateField('Planned movement','date',r.date)+field('Clearing agent','agent',r.agent)+field('Declaration / bill of entry','declaration',r.declaration)+area('General remarks','remarks',r.remarks)+'</div>'+
 '<details '+(r.kind==='Local'?'open':'')+'><summary>Warehouse, collection &amp; gate pass</summary><div class="grid">'+field('Warehouse provider','warehouse',r.warehouse)+field('Warehouse / release ref.','warehouseRef',r.warehouseRef)+field('Stock owner','stock',r.stock)+field('Released quantity / UOM','released',r.released)+field('Received quantity / UOM','received',r.received)+field('Driver','driver',r.driver)+field('Vehicle','vehicle',r.vehicle)+field('Gate pass number','gate',r.gate)+dateField('Gate pass expiry','gateExpiry',r.gateExpiry)+'</div></details>'+
 '<details><summary>Deposits, exit and refunds'+(Number(r.deposit)>Number(r.recovered)?' · AED '+(r.deposit-r.recovered).toFixed(2)+' outstanding':'')+'</summary><div class="grid">'+field('Deposit / guarantee ref.','depositRef',r.depositRef)+field('Deposit AED','deposit',r.deposit)+field('Recovered AED','recovered',r.recovered)+dateField('Exit / return due','exitDue',r.exitDue)+dateField('Refund due','refundDue',r.refundDue)+'</div></details>';
}
function createForm(){
 const r=draft;
 const links=lists[r.kind==='Inbound'?'in':'out'];
 const choices=[[ '',r.kind==='Local'?'Independent local movement':'Select shipment'],...links.map(x=>[x.id,[x.reference||x.orderNo,x.branchType,x.branchRef,x.delivery?'Delivery '+x.delivery:'',x.project,x.destination].filter(Boolean).join(' · ')])];
 const endpoint=zones.filter(x=>x!=='Overseas');
 const countriesList=new Intl.DisplayNames(['en'],{type:'region'});
 replace(back()+'<h1>New customs case</h1><form data-op="create"><section class="panel"><h2>Shipment and route</h2><div class="grid">'+
 select('Direction','kind',['Inbound','Outbound','Local'],r.kind)+select(r.kind==='Local'?'Outbound link (optional)':'Shipment','link',choices,r.link)+field('Unique customs reference','ref',r.ref,'required')+field('Truck / lot coverage','scope',r.scope)+
 field('From country code','from',r.from,'list="countries" required '+(r.kind!=='Inbound'?'readonly':''))+field('To country code','to',r.to,'list="countries" required '+(r.kind!=='Outbound'?'readonly':''))+
 '<datalist id="countries">'+countries.map(k=>opt(k,countriesList.of(k),'')).join('')+'</datalist>'+
 select('Origin facility','start',r.kind==='Inbound'?['Overseas']:endpoint,r.start)+select('Destination facility','end',r.kind==='Outbound'?['Overseas']:endpoint,r.end)+
 select('Mode','mode',modes,r.mode)+select('Purpose','purpose',purposes,r.purpose)+field('Transit codes, comma separated','transit',r.transit)+field('Goods origin','origin',r.origin)+field('Goods','goods',r.goods)+field('Incoterms','terms',r.terms)+field('Invoice value','value',r.value)+select('Currency','currency',currencyCodes,r.currency)+area('HS codes','hs',r.hs)+'</div><p class="muted">Use two-letter country codes, for example SA for Saudi Arabia or FR for France. Check the linked values before saving. The route is fixed once created.</p></section>'+
 '<section class="panel"><h2>Movement details</h2>'+operational(r)+'</section>'+notice+'<details open><summary>Suggested checklist</summary><div id="suggestions"></div></details><p>Initial dates are planning targets based on the movement date. Adjust each task after creation.</p>'+submit('Create case and checklist')+'</form>');
 if(root.ownerDocument){
  const form=root.querySelector('[data-op="create"]');
  const [route,movement,checklist]=direct(form,'section,details');
  tabs(form,'New customs case',[['Shipment and route',route],['Movement',movement],['Suggested checklist',checklist]]);
  movementTabs(movement,{});
 }
 preview();
}
function preview(){
 const r=Object.fromEntries(new FormData($('form')));
 r.to=r.to.toUpperCase();r.from=(r.from||'').toUpperCase();r.transit=r.transit.toUpperCase();r.date='';
 $('#suggestions').innerHTML='<ol>'+checklist(r).map(t=>'<li>'+e(t.title)+'</li>').join('')+'</ol>';
}
async function initDraft(kind,id=''){
 const outbound=kind==='Outbound';
 draft={kind,link:id,from:kind==='Inbound'?'':'AE',to:outbound?'':'AE',owner:actor,currency:'AED',purpose:kind==='Local'?'Transfer':'Commercial'};
 if(id){
  const s=await api((kind==='Inbound'?'/api/inbound/':'/api/shipments/')+id);
  const d=s.details||{};
  Object.assign(draft,{ref:(s.reference||s.orderNo||'Draft')+(s.delivery?'-'+(s.branchRef?s.branchRef+'-':'')+s.delivery:'')+'-01',project:d.project||s.project,warehouse:s.warehouse,terms:d.incoterms||s.terms,
   date:kind==='Inbound'?s.eta:s.dispatch,currency:d.currency||s.currency||'AED',goods:s.goods||d.item,scope:s.trucks?.map(t=>t.plate).filter(Boolean).join(', '),
   hs:[...new Set(s.lines.map(l=>l.hs).filter(Boolean))].join(', '),origin:[...new Set(s.lines.map(l=>l.origin).filter(Boolean))].join(', ')});
  if(s.branchType==='Sample'||s.kind==='FOC sample')draft.purpose='Sample';
  if(d.provider)draft.remarks='Logistics provider · '+d.provider;
  if(d.awb)draft.remarks=[draft.remarks,'AWB / Delivery order · '+d.awb].filter(Boolean).join('\n');
 }
 createForm();
}
async function start(){
 const [inbound,outbound]=await Promise.all([api('/api/inbound'),api('/api/shipments')]);
 lists={in:inbound,out:outbound};
 const kind=link?(params.has('inbound')?'Inbound':outbound.find(r=>r.id===link)?.kind==='Local'?'Local':'Outbound'):'Inbound';
 await initDraft(kind,link);
}
function historyHTML(entries){
 const value=(k,v)=>e((['due','submitted','completed'].includes(k)?displayDate(v):v)||'—');
 return entries.slice().reverse().map(h=>{
  const changes=(h.changes||[]).map(([k,from,to])=>'<li><b>'+e(taskFields[k]||k)+'</b> · '+value(k,from)+' → '+value(k,to)+'</li>').join('');
  return '<div class="history"><p>'+dubaiTime(h.at)+' · <strong>'+e(h.actor)+'</strong> · '+e(h.action)+'</p>'+(changes?'<ul>'+changes+'</ul>':'')+'</div>';
 }).join('');
}
function taskHTML(t,i,r){
 const alert=alertFor(t);
 const source=sources[t.source];
 const choices=states.filter(x=>x!=='Not applicable'||x===t.status);
 const entries=r.history.filter(h=>h.task===i);
 const history='<details><summary>Task history · '+entries.length+'</summary>'+(entries.length?historyHTML(entries):'<p>Earlier updates, if any, are in the case activity history.</p>')+'</details>';
 const evidence=t.file?'<a href="'+base+'/'+r.id+'/file/'+i+'">Download evidence</a>':'';
 return '<details class="task" id="task-'+i+'"><summary><span class="'+(alert?'warn':'tag')+'">'+e(alert||t.status)+'</span>'+e(t.title)+'<small>'+e(t.owner)+' · '+(displayDate(t.due)||'No due date')+' · '+e(t.status)+'</small></summary>'+
 (source?'<p><a href="'+source+'" target="_blank" rel="noopener">Check official guidance · '+e(t.source)+' ↗</a></p>':'')+
 '<form data-op="task/'+i+'"><fieldset '+(r.archived?'disabled':'')+'><div class="grid">'+select('Status','status',choices,t.status)+field('Assigned to','owner',t.owner,'required')+dateField('Due date','due',t.due)+dateField('Submitted','submitted',t.submitted)+dateField('Completed','completed',t.completed)+field('Authority','authority',t.authority??t.source)+field('Application / receipt ref.','reference',t.reference)+field('Fee in AED','fee',t.fee)+field('Originals held by','custody',t.custody)+field('Original copies','copies',t.copies,'type="number" min="0"')+field('Courier tracking','courier',t.courier)+area('Notes (reason required for On hold or Rejected)','note',t.note)+'</div>'+
 (r.archived?'':'<div class="actions">'+submit('Save task')+'<small>Attachments are optional. Not Required stops reminders for this task. Each save records your username and changes.</small></div>')+'</fieldset></form>'+
 '<div class="actions">'+evidence+'</div>'+(!r.archived&&(!closed(t)||!t.file)?'<form data-op="file/'+i+'" class="actions"><label>Optional attachment · PDF, PNG or JPEG up to 5 MiB<input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png"></label>'+submit(t.file?'Replace attachment':'Upload attachment')+'</form>':'')+history+'</details>';
}
let caseState={};
function movementTabs(parent,state){
 const grid=parent.querySelector('.grid');
 const [gate,deposits]=direct(parent,'details');
 if(gate.open&&!state['Movement sections'])state['Movement sections']='Warehouse & gate pass';
 tabs(parent,'Movement sections',[['Details',grid],['Warehouse & gate pass',gate],[deposits.querySelector('summary').textContent.replace('Deposits, exit and refunds','Deposits & refunds'),deposits,'deposits']],state);
}
function caseTabs(r){
 if(!root.ownerDocument)return;
 const main=root.querySelector('section'),movement=root.querySelector('#movement');
 const panels=direct(root,'details,section');
 const taskGroups=direct(root,'[data-phase]');
 const others=panels.filter(p=>p!==main&&p!==movement);
 const reminders=main.querySelector('details');
 if(reminders)main.after(reminders);
 tabs(root,'Customs case',[
  ['Main',main],['Notifications',reminders],['Movement',movement],
  ...taskGroups.map(el=>[el.dataset.phase,el]),
  ...others.map(el=>[el.querySelector('[data-op="add"]')?'Add requirement':labelOf(el),el])
 ],caseState);
 movementTabs(movement.querySelector('fieldset'),caseState);
 for(const phase of taskGroups){
  const tasks=direct(phase,'.task');
  const rows=tasks.map(el=>{
   const t=r.tasks[Number(el.id.slice(5))];
   const header=el.querySelector('summary');
   const title=document.createElement('h3');
   title.textContent=t.title;
   const meta=document.createElement('p');
   meta.textContent=[alertFor(t),t.status,t.owner,displayDate(t.due)].filter(Boolean).join(' · ');
   const content=document.createElement('div');
   const history=el.querySelector('details');
   for(const item of Array.from(el.children))if(item!==header&&item!==history)content.append(item);
   el.append(title,meta,content,history);
   tabs(el,'Task details',[['Task',content],['Task history',history]],caseState,el.id);
   return [t.title+' · '+(alertFor(t)||t.status),el,el.id];
  });
  tabs(phase,phase.dataset.phase,rows,caseState);
 }
}
async function openCase(id,section=''){
 if(current?.id!==id)caseState={};
 const r=await api(base+'/'+id);current=r;
 const {stage,remaining,alerts}=summary(r);
 const sections=['Preparation','Clearance','Follow-up'].filter(phase=>r.tasks.some(t=>t.phase===phase)).map(phase=>'<section data-phase="'+phase+'">'+r.tasks.map((t,i)=>t.phase===phase?taskHTML(t,i,r):'').join('')+'</section>').join('');
 replace('<div class="actions">'+back()+button('Download checklist CSV','checklist')+button('Move to Recycle Bin','bin')+'</div><div class="bar"><h1>'+e(r.ref)+'</h1><span class="tag">'+e(stage)+'</span></div>'+
 '<p>'+e([r.kind,r.source.label,r.project,r.scope].filter(Boolean).join(' · '))+'<br>Created by '+e(r.createdBy)+' · Case owner '+e(r.owner)+'</p>'+
 (r.changed?'<p class="note-box">The source shipment changed or is unavailable. Review its details before relying on this checklist.</p>':'')+
 '<section class="panel"><h2 class="compact">'+e(r.from+' · '+r.start+' → '+r.to+' · '+r.end)+'</h2><p>'+e([r.mode,r.purpose,displayDate(r.date),r.transit&&'Via '+r.transit,r.terms,r.goods,r.origin,r.hs&&'HS '+r.hs,r.value&&r.currency+' '+r.value].filter(Boolean).join(' · '))+'</p>'+
 '<strong>'+remaining+' of '+r.tasks.length+' tasks outstanding</strong><progress class="progress" max="'+r.tasks.length+'" value="'+(r.tasks.length-remaining)+'"></progress>'+
 (alerts.length?'<details><summary>Notifications · '+alerts.length+'</summary>'+alerts.map(a=>'<p>'+e(a.alert+' · '+a.title+' · '+a.owner+' '+displayDate(a.due))+'</p>').join('')+'</details>':'')+'</section>'+
 '<details id="movement"><summary>Movement, warehouse &amp; deposits</summary><form data-op="details"><fieldset '+(r.archived?'disabled':'')+'>'+operational(r)+'<p>Changing the movement date does not replace task deadlines. Clear expired reminder dates once resolved.</p>'+(r.archived?'':submit('Save movement details'))+'</fieldset></form></details>'+
 notice+(r.archived?'':'<details><summary>Add broker or country requirement</summary><form data-op="add"><div class="grid">'+field('Task','title','','required')+select('Phase','phase',['Preparation','Clearance','Follow-up'])+field('Assigned to','owner',r.owner,'required')+dateField('Due date','due')+'</div><p>'+submit('Add task')+'</p></form></details>')+
 sections+'<details><summary>Activity history · '+r.history.length+'</summary>'+historyHTML(r.history)+'</details>'+
 (admin?'<details><summary>Administration</summary><form data-op="archive">'+(r.archived?'':field('Reason for archiving','reason','','required'))+'<p>'+submit(r.archived?'Reopen case':'Archive and stop reminders')+'</p></form></details>':''));
 caseTabs(r);
 if(section){const el=$('#'+section);if(el){revealField(el);el.open=true;el.scrollIntoView({block:'center'})}}
}
function canLeave(){return !dirty||confirm('Discard unsaved changes?')}
root.onclick=ev=>{
 const target=ev.target.closest('[data-action]');if(!target)return;
 const {action,key}=target.dataset;
 if(action==='bin')return run(async()=>{
  if(!await moveToBin(base+'/'+current.id,current,current.ref,'Case reminders stop while this record is in the bin. Linked shipments remain unchanged.'))return;
  dirty=false;await home();msg.textContent='Case moved to the Recycle Bin.';
 });
 if(action==='checklist')return exportCase(current);
 if(action==='export')return download();
 if(action==='filter'){filter=key;$('#view').value=key;highlight();renderList();return}
 if(!canLeave())return;
 run(async()=>{
  if(action==='all'){link='';history.replaceState(null,'','/customs.html')}
  if(action==='new')return start();
  if(action==='open')return openCase(key);
  return home();
 });
};
root.oninput=ev=>{
 const form=ev.target.form;if(!form||!form.dataset.op)return;
 if(['kind','link'].includes(ev.target.name))return;
 dirty=true;form.dataset.changed='yes';
 if(form.dataset.op==='create')preview();
};
root.onchange=ev=>{
 const t=ev.target;
 if(t.form?.dataset.op!=='create'||!['kind','link'].includes(t.name))return;
 const kind=$('[name="kind"]').value,id=t.name==='kind'?'':t.value;
 if(!canLeave()){t.value=draft[t.name];return}
 const previous=draft;
 run(()=>initDraft(kind,id).catch(error=>{draft=previous;t.value=draft[t.name];throw error}));
};
root.onsubmit=ev=>{
 ev.preventDefault();
 const form=ev.target,op=form.dataset.op;
 run(async()=>{
  const other=[...root.querySelectorAll('form[data-changed]')].some(f=>f!==form);
  if(other&&!confirm('Saving this section will discard edits in other sections. Continue?'))return;
  const data=dateFormData(form),file=op.startsWith('file/');
  if(file&&!data.get('file')?.size)throw Error('Choose a file to upload, or use Save task without an attachment.');
  if(file&&current.tasks[+op.split('/')[1]].file&&!confirm('Replace the saved evidence file?'))return;
  const result=await api(op==='create'?base:base+'/'+current.id+'/'+op,file?data.get('file'):Object.fromEntries(data),current?.revision);
  dirty=false;
  try{await openCase(result.id,op.includes('/')?'task-'+op.split('/')[1]:op==='details'?'movement':'')}
  catch{
   replace(back()+'<p>Saved successfully. Reopen the case to see the latest version before making another change.</p>');
   msg.textContent='Saved, but the updated case could not be loaded.';return;
  }
  msg.textContent='Saved · '+current.ref;
 });
};
window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue=''}});
window.addEventListener('desk-before-logout',ev=>{if(!canLeave())ev.preventDefault()});
window.addEventListener('desk-signed-out',()=>dirty=false);
run(async()=>{await home();const id=params.get('record');if(id&&/^[a-f0-9-]{36}$/.test(id))await openCase(id)});
