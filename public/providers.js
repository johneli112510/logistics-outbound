import {tabs,direct} from './tabs.js';
import {moveToBin} from './move-to-bin.js';
// Develop by eligioardales.app
import {esc as e} from './documents.js';
import {dateField,dateFormData,enableCalendars} from './date-input.js';
import {displayDate,dubaiTime} from './dates.js';
import {currencyCodes} from './currency.js';
import {fees,money,total,recommend,inboundChanges} from './quote-math.js';
const root=document.querySelector('#workspace'),msg=document.querySelector('#feedback');
enableCalendars(window);
const base='/api/providers';
let records=[],companies=[],shipments=[],outbound=[],admin=false,mode='quote',busy=false,dirty=false;
const $=s=>root.querySelector(s);
async function api(path=base,body,rev){
 const raw=body instanceof File;
 const r=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':raw?body.type:'application/json','X-Logistics-Request':'1','If-Match':String(rev||0)},body:raw?body:JSON.stringify(body)});
 if(r.status===401){location.assign('/login');throw Error('Sign in again.')}
 const data=await r.json();
 if(!r.ok)throw Error(data.error||'Request failed.');
 return data;
}
async function run(fn){
 if(busy)return;
 busy=true;msg.textContent='';root.inert=true;
 try{await fn()}catch(err){msg.textContent=err.message}
 finally{root.inert=false;busy=false}
}
function show(html){
 root.oninput=null;root.innerHTML=html;dirty=false;window.scrollTo(0,0);
}
const btn=(text,act,cls='')=>'<button type="button" class="'+cls+'" data-act="'+act+'">'+e(text)+'</button>';
const field=(label,key,val='',attrs='')=>'<label>'+e(label)+'<input name="'+key+'" value="'+e(val)+'" '+attrs+'></label>';
const opt=(v,label,sel)=>'<option value="'+e(v)+'" '+(v===sel?'selected':'')+'>'+e(label)+'</option>';
const select=(label,key,items,sel)=>'<label>'+label+'<select name="'+key+'">'+items.map(([v,l])=>opt(v,l,sel)).join('')+'</select></label>';
const history=r=>!r.id?'':'<details><summary>Activity &amp; approval history · '+r.history.length+'</summary>'+r.history.slice().reverse().map(x=>'<p class="history">'+dubaiTime(x.at)+' · '+e(x.actor)+' · <b>'+e(x.action)+'</b> '+e(x.note)+'</p>').join('')+'</details>';
function expiry(s){
 if(!s)return '—';
 const left=Math.round((Date.parse(s)-Date.parse(new Date(Date.now()+14400000).toISOString().slice(0,10)))/86400000);
 return left<=30?'<span class="warn">'+displayDate(s)+(left<0?' · Expired':' · Due soon')+'</span>':displayDate(s);
}
async function home(tab=mode){
 const data=await api();records=data.records;admin=data.admin;mode=tab;
 companies=records.filter(x=>x.kind==='company').sort((a,b)=>a.name.localeCompare(b.name));
 const providers=tab==='company',rows=providers?companies:records.filter(x=>x.kind==='quote');
 const headers=providers?['Company','Contact','Coverage','Trade licence','Insurance','Status']:['Project / request','Shipment','Status','Estimate AED','Actual AED','LPO','Created by'];
 show('<div class="bar"><h1>Providers &amp; quotations</h1>'+btn(providers?'+ Add provider':'+ New comparison','new','primary')+'</div>'+
 '<div class="actions">'+['quote','company'].map(t=>btn((t==='quote'?'Quotation comparisons':'Provider directory')+' · '+records.filter(x=>x.kind===t).length,t,'tab '+(t===tab?'active':''))).join('')+'</div>'+
 (providers?'<a href="/recycle.html?module=company">Deleted providers</a>':'')+'<section class="panel"><input class="search" type="search" placeholder="Search this list" aria-label="Search this list"><div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(r=>'<tr><td>'+btn(providers?r.name:r.title,'open-'+r.id)+'</td>'+(providers?'<td>'+[r.contact,r.email,r.phone].filter(Boolean).map(e).join('<br>')+'</td><td>'+e(r.coverage)+'</td><td>'+expiry(r.licence)+'</td><td>'+expiry(r.insurance)+'</td><td>'+(r.approved?'Approved':'Pending')+'</td>':
 '<td>'+e(r.outbound?'Outbound · '+r.shipment:r.inbound?'Inbound · '+r.shipment:'Standalone')+'</td><td><span class="tag">'+r.stage+'</span></td><td>'+(r.estimate==null?'—':money(r.estimate))+'</td><td>'+(r.actual==null?'—':money(r.actual))+'</td><td>'+e(r.lpo)+'</td><td>'+e(r.createdBy)+'</td>')+'</tr>').join('')+'</tbody></table></div>'+
 (rows.length?'':providers?'<p>Add a provider to start collecting quotations.</p>':'<p>Create a comparison for a project, inbound shipment or outbound delivery.</p>')+'</section>');
 $('.search').oninput=ev=>root.querySelectorAll('tbody tr').forEach(tr=>tr.hidden=!tr.textContent.toLowerCase().includes(ev.target.value.toLowerCase()));
 root.onclick=ev=>{
  const a=ev.target.dataset.act;if(!a)return;
  run(async()=>{
   if(['company','quote'].includes(a))return home(a);
   const r=a==='new'?{}:await api(base+'/'+tab+'/'+a.slice(5));
   if(providers)return company(r);
   return openComparison(r);
  });
 };
}
const back=()=>{if(!dirty||confirm('Discard unsaved changes?'))return home()};
const path=r=>base+'/'+mode+(r.id?'/'+r.id:'');
async function discardRecord(r){
 const info=mode==='quote'?'Linked shipments and fields already copied to Inbound will remain unchanged.':'Providers used in active quotations must stay available.';
 if(!await moveToBin(path(r),r,r.title||r.name,info))return;
 dirty=false;
 historyURL();
 await home();
 msg.textContent='Moved to the Recycle Bin.';
}
function historyURL(){
 if(window.location?.search)window.history.replaceState(null,'','/providers.html');
}
const top=(r,title)=>'<div class="bar">'+btn('← Back','back')+(r.id&&(mode!=='company'||!r.approved||admin)?btn('Move to Recycle Bin','bin'):'')+'</div>'+'<div class="bar"><h1>'+e(title)+'</h1>'+(r.id?'<span>Created by '+e(r.createdBy)+'</span>':'')+'</div>';
function providerTabs(){
 if(!root.ownerDocument)return;
 const form=root.querySelector('form'),history=root.querySelector('details');
 if(!history)return;
 const review=direct(root,'section')[0];
 tabs(root,'Provider sections',[['Main',form],[review?.querySelector('[name="note"]')?'Approval':'Award & costs',review],['Activity & approval history',history]]);
}
function company(r){
 const lock=r.approved&&!admin;
 show(top(r,r.name||'New provider')+'<form class="panel"><fieldset '+(lock?'disabled':'')+'><div class="grid">'+
 field('Company name','name',r.name,'required')+field('Contact person','contact',r.contact)+field('Email','email',r.email,'type="email"')+field('Phone','phone',r.phone)+
 field('Service coverage','coverage',r.coverage)+field('Payment terms','terms',r.terms)+dateField('Trade licence expiry','licence',r.licence)+dateField('Insurance expiry','insurance',r.insurance)+
 (admin?select('Provider status','approved',[['no','Pending'],['yes','Approved']],r.approved?'yes':'no'):'<p>'+(r.approved?'Approved':'Pending administrator approval')+'</p>')+'</div></fieldset>'+
 (lock?'':'<div class="actions"><button class="primary">Save provider</button></div>')+'</form>'+history(r));
 providerTabs();
 root.onclick=ev=>{if(ev.target.dataset.act==='back')run(back);if(ev.target.dataset.act==='bin')run(()=>discardRecord(r))};
 $('form').oninput=()=>dirty=true;
 $('form').onsubmit=ev=>{ev.preventDefault();run(async()=>{
  const b=Object.fromEntries(dateFormData($('form')));b.approved=b.approved==='yes';
  company(await api(path(r),b,r.revision));msg.textContent='Provider saved.';
 })};
}
async function openComparison(r){
 [shipments,outbound]=await Promise.all([api('/api/inbound'),api('/api/shipments')]);
 if(!r.id&&r.outbound){
  const delivery=outbound.find(s=>s.id===r.outbound);
  if(!delivery)throw Error('Outbound delivery unavailable.');
  r.title=[delivery.project,delivery.orderNo,delivery.branchType,delivery.branchRef,'Delivery '+(delivery.delivery||1)].filter(Boolean).join(' · ');
 }
 const d=r.outbound&&await api(base+'/outbound/'+r.outbound).catch(()=>null);
 quote(r,d);
}
function quote(r,delivery){
 const edit=!r.stage||r.stage==='Draft',approved=r.stage==='Approved',review=r.stage==='Submitted'&&admin;
 const offers=r.offers||[];
 const options=[['','Choose provider'],...companies.map(p=>[p.id,p.name+(p.approved?'':' · Pending')])];
 const link=r.outbound?'out:'+r.outbound:r.inbound?'in:'+r.inbound:'';
 const routes='<label>Shipment · Inbound or outbound<select name="route">'+opt('','Standalone comparison',link)+
  '<optgroup label="Outbound deliveries">'+outbound.map(x=>opt('out:'+x.id,['Outbound',x.orderNo||'Draft '+x.id.slice(0,8),x.branchType,x.branchRef,'Delivery '+(x.delivery||1),x.project,displayDate(x.dispatch)].filter(Boolean).join(' · '),link)).join('')+'</optgroup>'+
  '<optgroup label="Inbound shipments">'+shipments.map(x=>opt('in:'+x.id,['Inbound',x.reference,x.project,x.supplier].filter(Boolean).join(' · '),link)).join('')+'</optgroup>'+
  ((r.inbound&&!shipments.some(x=>x.id===r.inbound))||(r.outbound&&!outbound.some(x=>x.id===r.outbound))?opt(link,r.shipment+' · Unavailable',link):'')+'</select></label>';
 show(top(r,r.title||'New comparison')+'<form><section class="panel"><div class="bar"><h2 class="compact">Request</h2><span class="tag">'+(r.stage||'Draft')+'</span></div><fieldset '+(edit?'':'disabled')+'><div class="grid">'+field('Project / request name','title',r.title,'required')+routes+field('Maximum transit days (optional)','target',r.target,'inputmode="numeric"')+'</div><div id="truck-scope"></div></fieldset></section>'+ 
 '<section class="panel"><div class="bar"><h2 class="compact">Compare offers</h2>'+(edit?btn('+ Add offer','add'):'')+'</div>'+
 (!companies.length?'<p>Add companies in the provider directory first.</p>':'')+
 '<p class="muted">Enter charges in each quoted currency. The lowest approved offer within the transit target is recommended. Faster transit breaks a tie.</p>'+
 '<div class="scroll"><table class="compare"><tbody id="matrix"></tbody></table></div><div class="advice" id="advice"></div>'+
 '<fieldset '+(edit?'':'disabled')+'><div id="choice"></div><label>Selection justification<textarea maxlength="1200" name="reason">'+e(r.reason)+'</textarea></label></fieldset>'+
 (edit?'<div class="actions"><button class="primary">Save draft</button>'+(r.id?btn('Submit for approval','submit'):'')+'</div>':'')+'</section></form>'+
 (review?'<section class="panel">'+field('Review note (required to return)','note')+'<div class="actions">'+btn('Approve selection','approve','primary')+btn('Return for revision','return')+'</div></section>':'')+
 (approved?'<section class="panel"><h2>Award &amp; actual costs</h2><div class="grid"><div>Estimate AED<span class="amount">'+money(r.estimate)+'</span></div><div>Variance AED<span class="amount">'+(r.actual==null?'—':money(r.actual-r.estimate))+'</span></div>'+field('Provider LPO reference','lpo',r.lpo)+field('Actual cost in AED','actual',r.actual==null?'':money(r.actual))+'</div><div class="actions">'+btn('Save LPO & cost','cost','primary')+(r.inbound?btn('Review inbound update','apply'):'')+'</div></section>':'')+history(r));
 providerTabs();
 const form=$('form'),input=k=>$('[name="'+k+'"]');
 let rows=!r.id&&companies.length?[{currency:'AED',rate:'1'}]:offers.map(o=>({...o})),chosen=r.selected||'';
 const row=(title,fn)=>'<tr><th scope="row">'+title+'</th>'+rows.map((o,i)=>'<td>'+fn(o,i)+'</td>').join('')+'</tr>';
 let selectedTrucks=new Set(),needsReview=false;
 function scope(){
  const el=$('#truck-scope'),route=input('route').value;
  selectedTrucks.clear();needsReview=false;
  if(!route.startsWith('out:')){el.innerHTML='';return}
  const saved=route===link?r.trucks||[]:[];
  const truckName=t=>e(t.label)+' · '+e(t.plate||'Vehicle pending');
  if(!delivery){el.innerHTML='<p class="warn">Delivery unavailable. Check the shipment before saving.</p>'+saved.map(truckName).join(', ');return}
  delivery.trucks.forEach((t,i)=>{if(saved.some(x=>x.label===t.label&&x.plate===t.plate))selectedTrucks.add(i)});
  needsReview=saved.length!==selectedTrucks.size||!!(route===link&&r.shipment&&delivery.shipment!==r.shipment);
  el.innerHTML=(needsReview?'<p class="warn">Delivery changed. Previous coverage · '+(saved.map(truckName).join(', ')||'Whole delivery')+'</p>':'')+
    (edit?'<p class="muted">Leave all trucks unchecked for the whole delivery, including future trucks. Select specific trucks for a limited assignment.</p><div class="scope-options">'+delivery.trucks.map((t,i)=>'<label><input type="checkbox" data-truck="'+i+'" '+(selectedTrucks.has(i)?'checked ':'')+(!t.plate?'disabled':'')+'>'+truckName(t)+'</label>').join('')+'</div>':
     '<p>Coverage · '+(saved.map(truckName).join(', ')||'Whole delivery')+'</p>')+
    (r.stage==='Approved'?'<p>Approved provider and saved costs appear automatically in the outbound delivery.</p>':'');
 }
 scope();
 function matrix(){
  const cell=(key,label)=>(o,i)=>'<input aria-label="'+label+' '+(i+1)+'" name="'+key+i+'" value="'+e(o[key])+'" '+(edit&&!(key==='rate'&&o.currency==='AED')?'':'disabled')+'>';
  $('#matrix').innerHTML=row('Provider',(o,i)=>edit&&!o.file?select('','id'+i,options,o.id):'<b>'+e(o.name)+'</b>')+
  row('Documentation',(o,i)=>'<small id="expiry'+i+'"></small>')+
  row('Quote reference',cell('ref','Reference'))+row('Currency',(o,i)=>edit?select('','currency'+i,currencyCodes.map(k=>[k,k]),o.currency):o.currency)+
  row('AED per unit',cell('rate','Rate'))+Object.entries(fees).map(([k,label])=>row(label,cell(k,label))).join('')+
  row('Transit days',cell('days','Transit days'))+row('Quotation file',(o,i)=>(o.file?'<a href="'+path(r)+'/file/'+o.id+'">Download</a> ':'')+
  (edit&&o.id&&offers.some(x=>x.id===o.id)?btn(o.file?'Replace':'Upload','file'+i)+'<input hidden type="file" id="upload'+i+'" accept="application/pdf,image/jpeg,image/png">':edit?'Save before upload':'') )+
  row('Total AED',(o,i)=>'<span id="total'+i+'"></span>')+row('',(o,i)=>edit&&!o.file?btn('Remove','remove'+i):'');
  refresh();
 }
 function refresh(){
  rows.forEach((o,i)=>{
   const p=companies.find(x=>x.id===o.id);
   if(edit){o.name=p?.name||'';o.approved=p?.approved||false}
   $('#expiry'+i).innerHTML=p?'Licence '+expiry(p.licence)+'<br>Insurance '+expiry(p.insurance):'—';
   try{o.fils=total(o);$('#total'+i).textContent=money(o.fils)}catch{o.fils=0;$('#total'+i).textContent='Check values'}
  });
  const best=recommend(rows,input('target').value);
  $('#advice').textContent=best?'Recommended · '+best.name+' · AED '+money(best.fils)+' · '+best.days+' days':'No eligible offer within the target. Check approval, cost and transit days.';
  $('#choice').innerHTML=select('Selected provider','selected',[['','Choose provider'],...rows.filter(o=>o.id).map(o=>[o.id,o.name+(o.approved?'':' · Pending')])],chosen);
 }
 matrix();
 root.oninput=ev=>{
  const t=ev.target;if(t.type==='file')return;
  dirty=true;
  if(t.name==='route'){
   delivery=null;scope();
   if(t.value.startsWith('out:'))run(async()=>{delivery=await api(base+'/outbound/'+t.value.slice(4));scope()});
   return;
  }
  if(t.dataset?.truck!==undefined){
   const index=Number(t.dataset.truck);
   if(t.checked)selectedTrucks.add(index);else selectedTrucks.delete(index);
   return;
  }
  if(t.name==='selected'){chosen=t.value;return}
  const m=t.name?.match(/^([a-z]+)(\d+)$/);
  if(m){
   const [,k,i]=m,o=rows[i];o[k]=t.value;
   if(k==='currency'){o.rate=o.currency==='AED'?'1':'';matrix();return}
   if(k==='id'){
    const stored=offers.find(x=>x.id===o.id);
    if(stored?.file&&!o.file){o.id='';msg.textContent='This provider already has a quotation file. Use the original column.'}
    matrix();return
   }
  }
  if(m||t.name==='target')refresh();
 };
 async function save(op,b){
  const result=await api(path(r)+(op?'/'+op:''),b,r.revision);
  quote(result,delivery);msg.textContent='Saved · '+result.stage;
 }
 form.onsubmit=ev=>{ev.preventDefault();if(!edit)return;
  const route=input('route').value,out=route.startsWith('out:');
  if(out&&!delivery){msg.textContent='Select an available outbound delivery.';return}
  if(needsReview&&!confirm('Confirm revised coverage for '+delivery.shipment+' · '+(selectedTrucks.size?selectedTrucks.size+' selected trucks':'whole delivery')+'?'))return;
  run(()=>save('',{title:input('title').value,reason:input('reason').value,inbound:route.startsWith('in:')?route.slice(3):'',outbound:out?route.slice(4):'',truckIndexes:[...selectedTrucks],deliveryRevision:delivery?.revision,target:input('target').value,offers:rows.filter(o=>o.id||o.ref||o.days||Object.keys(fees).some(k=>o[k])),selected:chosen}))};
 root.onclick=ev=>{
  const a=ev.target.dataset.act;if(!a)return;
  if(a==='back')return run(back);
  if(a==='bin')return run(()=>discardRecord(r));
  if(edit&&(a==='add'||a.startsWith('remove'))){
   if(a==='add'){
    if(rows.length>=10){msg.textContent='Maximum ten offers.';return}
    rows.push({currency:'AED',rate:'1'});
   }else rows.splice(+a.slice(6),1);
   dirty=true;matrix();return;
  }
  if(dirty && a!=='cost' && !(review && ['return','approve'].includes(a))){msg.textContent='Save your changes first.';return}
  if(a.startsWith('file')){
   const i=a.slice(4),picker=$('#upload'+i);
   picker.onchange=()=>{const f=picker.files[0];if(f)run(()=>save('file/'+rows[i].id,f))};
   picker.click();return;
  }
  run(async()=>{
   if(a==='apply')return apply(r);
   if(a==='cost')return save(a,{actual:input('actual').value,lpo:input('lpo').value});
   if(a==='approve'&&!confirm('Approve this award and lock the comparison?'))return;
   return save(a,{note:input('note')?.value});
  });
 };
}
async function apply(r){
 const url='/api/inbound/'+r.inbound,s=await api(url),next=inboundChanges(r);
 const labels={provider:'Provider',providerQuotationRef:'Quotation',providerLpoRef:'LPO',providerComparison:'Comparison'};
 const preview=Object.entries(next).map(([k,v])=>labels[k]+'\n'+(s.details[k]||'—')+' → '+v).join('\n\n');
 if(!confirm('Update '+s.reference+'? These fields will be replaced.\n\n'+preview))return;
 await api(path(r)+'/apply',{shipmentRevision:s.revision},r.revision);
 msg.textContent='Updated inbound shipment '+s.reference+'.';
}
window.addEventListener('desk-before-logout',ev=>{if(dirty&&!confirm('Discard unsaved changes and log out?'))ev.preventDefault()});
window.addEventListener('desk-signed-out',()=>dirty=false);
window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue=''}});
run(async()=>{
 await home();
 const params=new URLSearchParams(window.location?.search||'');
 const id=params.get('outbound'),quoteId=params.get('quote');
 if(quoteId&&/^[a-f0-9-]{36}$/.test(quoteId))await openComparison(await api(base+'/quote/'+quoteId));
 else if(id&&/^[a-f0-9-]{36}$/.test(id))await openComparison({outbound:id});
});
