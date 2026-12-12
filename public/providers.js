// Develop by eligioardales.app
import {esc as e} from './documents.js';
import {dateField,dateFormData,enableCalendars} from './date-input.js';
import {displayDate,dubaiTime} from './dates.js';
import {currencyCodes} from './currency.js';
import {fees,money,total,recommend,inboundChanges} from './quote-math.js';
const root=document.querySelector('#workspace'),msg=document.querySelector('#feedback');
enableCalendars(window);
const base='/api/providers';
let records=[],companies=[],shipments=[],admin=false,mode='quote',busy=false,dirty=false;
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
 const headers=providers?['Company','Contact','Coverage','Trade licence','Insurance','Status']:['Project / request','Inbound','Status','Estimate AED','Actual AED','LPO','Created by'];
 show('<div class="bar"><h1>Providers &amp; quotations</h1>'+btn(providers?'+ Add provider':'+ New comparison','new','primary')+'</div>'+
 '<div class="actions">'+['quote','company'].map(t=>btn((t==='quote'?'Quotation comparisons':'Provider directory')+' · '+records.filter(x=>x.kind===t).length,t,'tab '+(t===tab?'active':''))).join('')+'</div>'+
 '<section class="panel"><input class="search" type="search" placeholder="Search this list" aria-label="Search this list"><div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(r=>'<tr><td>'+btn(providers?r.name:r.title,'open-'+r.id)+'</td>'+(providers?'<td>'+[r.contact,r.email,r.phone].filter(Boolean).map(e).join('<br>')+'</td><td>'+e(r.coverage)+'</td><td>'+expiry(r.licence)+'</td><td>'+expiry(r.insurance)+'</td><td>'+(r.approved?'Approved':'Pending')+'</td>':
 '<td>'+e(r.shipment)+'</td><td><span class="tag">'+r.stage+'</span></td><td>'+(r.estimate==null?'—':money(r.estimate))+'</td><td>'+(r.actual==null?'—':money(r.actual))+'</td><td>'+e(r.lpo)+'</td><td>'+e(r.createdBy)+'</td>')+'</tr>').join('')+'</tbody></table></div>'+
 (rows.length?'':providers?'<p>Add a provider to start collecting quotations.</p>':'<p>Create a comparison for a project or inbound shipment.</p>')+'</section>');
 $('.search').oninput=ev=>root.querySelectorAll('tbody tr').forEach(tr=>tr.hidden=!tr.textContent.toLowerCase().includes(ev.target.value.toLowerCase()));
 root.onclick=ev=>{
  const a=ev.target.dataset.act;if(!a)return;
  run(async()=>{
   if(['company','quote'].includes(a))return home(a);
   const r=a==='new'?{}:await api(base+'/'+tab+'/'+a.slice(5));
   if(providers)return company(r);
   shipments=await api('/api/inbound');
   return quote(r);
  });
 };
}
const back=()=>{if(!dirty||confirm('Discard unsaved changes?'))return home()};
const path=r=>base+'/'+mode+(r.id?'/'+r.id:'');
const top=(r,title)=>btn('← Back','back')+'<div class="bar"><h1>'+e(title)+'</h1>'+(r.id?'<span>Created by '+e(r.createdBy)+'</span>':'')+'</div>';
function company(r){
 const lock=r.approved&&!admin;
 show(top(r,r.name||'New provider')+'<form class="panel"><fieldset '+(lock?'disabled':'')+'><div class="grid">'+
 field('Company name','name',r.name,'required')+field('Contact person','contact',r.contact)+field('Email','email',r.email,'type="email"')+field('Phone','phone',r.phone)+
 field('Service coverage','coverage',r.coverage)+field('Payment terms','terms',r.terms)+dateField('Trade licence expiry','licence',r.licence)+dateField('Insurance expiry','insurance',r.insurance)+
 (admin?select('Provider status','approved',[['no','Pending'],['yes','Approved']],r.approved?'yes':'no'):'<p>'+(r.approved?'Approved':'Pending administrator approval')+'</p>')+'</div></fieldset>'+
 (lock?'':'<div class="actions"><button class="primary">Save provider</button></div>')+'</form>'+history(r));
 root.onclick=ev=>{if(ev.target.dataset.act==='back')run(back)};
 $('form').oninput=()=>dirty=true;
 $('form').onsubmit=ev=>{ev.preventDefault();run(async()=>{
  const b=Object.fromEntries(dateFormData($('form')));b.approved=b.approved==='yes';
  company(await api(path(r),b,r.revision));msg.textContent='Provider saved.';
 })};
}
function quote(r){
 const edit=!r.stage||r.stage==='Draft',approved=r.stage==='Approved',review=r.stage==='Submitted'&&admin;
 const offers=r.offers||[];
 const options=[['','Choose provider'],...companies.map(p=>[p.id,p.name+(p.approved?'':' · Pending')])];
 const routes=[['','Standalone comparison'],...shipments.map(s=>[s.id,[s.reference,s.project,s.supplier].filter(Boolean).join(' · ')])];
 if(r.inbound&&!shipments.some(s=>s.id===r.inbound))routes.push([r.inbound,r.shipment+' · Unavailable']);
 show(top(r,r.title||'New comparison')+'<form><section class="panel"><div class="bar"><h2 class="compact">Request</h2><span class="tag">'+(r.stage||'Draft')+'</span></div><fieldset '+(edit?'':'disabled')+'><div class="grid">'+field('Project / request name','title',r.title,'required')+select('Inbound shipment','inbound',routes,r.inbound)+field('Maximum transit days (optional)','target',r.target,'inputmode="numeric"')+'</div></fieldset></section>'+
 '<section class="panel"><div class="bar"><h2 class="compact">Compare offers</h2>'+(edit?btn('+ Add offer','add'):'')+'</div>'+
 (!companies.length?'<p>Add companies in the provider directory first.</p>':'')+
 '<p class="muted">Enter charges in each quoted currency. The lowest approved offer within the transit target is recommended. Faster transit breaks a tie.</p>'+
 '<div class="scroll"><table class="compare"><tbody id="matrix"></tbody></table></div><div class="advice" id="advice"></div>'+
 '<fieldset '+(edit?'':'disabled')+'><div id="choice"></div><label>Selection justification<textarea maxlength="1200" name="reason">'+e(r.reason)+'</textarea></label></fieldset>'+
 (edit?'<div class="actions"><button class="primary">Save draft</button>'+(r.id?btn('Submit for approval','submit'):'')+'</div>':'')+'</section></form>'+
 (review?'<section class="panel">'+field('Review note (required to return)','note')+'<div class="actions">'+btn('Approve selection','approve','primary')+btn('Return for revision','return')+'</div></section>':'')+
 (approved?'<section class="panel"><h2>Award &amp; actual costs</h2><div class="grid"><div>Estimate AED<span class="amount">'+money(r.estimate)+'</span></div><div>Variance AED<span class="amount">'+(r.actual==null?'—':money(r.actual-r.estimate))+'</span></div>'+field('Provider LPO reference','lpo',r.lpo)+field('Actual cost in AED','actual',r.actual==null?'':money(r.actual))+'</div><div class="actions">'+btn('Save LPO & cost','cost','primary')+(r.inbound?btn('Review inbound update','apply'):'')+'</div></section>':'')+history(r));
 const form=$('form'),input=k=>$('[name="'+k+'"]');
 let rows=!r.id&&companies.length?[{currency:'AED',rate:'1'}]:offers.map(o=>({...o})),chosen=r.selected||'';
 const row=(title,fn)=>'<tr><th scope="row">'+title+'</th>'+rows.map((o,i)=>'<td>'+fn(o,i)+'</td>').join('')+'</tr>';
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
  quote(result);msg.textContent='Saved · '+result.stage;
 }
 form.onsubmit=ev=>{ev.preventDefault();if(edit)run(()=>save('',{title:input('title').value,reason:input('reason').value,inbound:input('inbound').value,target:input('target').value,offers:rows.filter(o=>o.id||o.ref||o.days||Object.keys(fees).some(k=>o[k])),selected:chosen}))};
 root.onclick=ev=>{
  const a=ev.target.dataset.act;if(!a)return;
  if(a==='back')return run(back);
  if(edit&&(a==='add'||a.startsWith('remove'))){
   if(a==='add'){
    if(rows.length>=10){msg.textContent='Maximum ten offers.';return}
    rows.push({currency:'AED',rate:'1'});
   }else rows.splice(+a.slice(6),1);
   dirty=true;matrix();return;
  }
  if(a!=='cost'&&dirty){msg.textContent='Save your changes first.';return}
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
run(()=>home());
