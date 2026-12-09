import {columns,importLines} from './csv.js';
const app=document.querySelector('#app'),msg=document.querySelector('#msg'),paper=document.querySelector('#paper');
import {esc,labels,docs,documentHTML} from './documents.js';
let s=null,rows=[],dirty=false,busy=false;
const blankLine=()=>({ref:'',description:'',hs:'',origin:'',uom:'pcs',qty:1,price:0});
const fresh=()=>({stage:'Draft',orderNo:'',project:'',customer:'',currency:'AED',kind:'Export',lines:[blankLine()],trucks:[],events:[]});
const btn=(a,title,data='',primary=false)=>'<button type="button" data-action="'+a+'" data-arg="'+esc(data)+'" class="'+(primary?'primary':'')+'">'+esc(title)+'</button>';
const options=(vals,v)=>vals.map(x=>'<option '+(String(x)===String(v)?'selected':'')+'>'+esc(x)+'</option>').join('');
const field=(k,v,path=k)=>'<label>'+esc(labels[k]||k)+(['consignee','shipper'].includes(k)?'<textarea data-path="'+path+'" rows="4">'+esc(v)+'</textarea>':k==='kind'?'<select data-path="'+path+'">'+options(['Local','Export','FOC sample'],v)+'</select>':'<input '+(['dispatch','eta','orderDate','issued'].includes(k)?'type="date" ':'')+'data-path="'+path+'" value="'+esc(v)+'">')+'</label>';
const grid=(keys,o,p='')=>'<div class="grid">'+keys.map(k=>field(k,o[k],p+k)).join('')+'</div>';
function notice(t){msg.className=t?'note':'';msg.textContent=t}
async function api(path,method='GET',data){
 const h={'X-Logistics-Request':'1'};if(s?.revision)h['If-Match']=String(s.revision);
 let body;if(data instanceof FormData)body=data;else if(data){h['Content-Type']='application/json';body=JSON.stringify(data)}
 const r=await fetch('/api/shipments'+path,{method,headers:h,body});let val;try{val=await r.json()}catch{throw Error('Could not access Logistics Desk. Check your staff sign-in.')}if(!r.ok)throw Error(val.error||'Request failed');return val
}
function home(){app.innerHTML='<div class="bar"><div><h1>Outbound shipments</h1><span class="muted">Dispatch, truck tracking and delivery documents</span></div>'+btn('new','New shipment','',true)+'</div><section class="panel"><div class="scroll"><table><thead><tr><th>Customer order</th><th>Project</th><th>Status</th><th>Last update</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+btn('open',r.orderNo,r.id)+'</td><td>'+esc(r.project)+'</td><td><span class="tag">'+esc(r.stage)+'</span></td><td>'+esc(new Date(r.updated).toLocaleString())+'</td></tr>').join('')+'</tbody></table></div>'+(!rows.length?'<p class="empty">Create your first outbound shipment to start tracking deliveries.</p>':'')+'</section>'}
function truck(t,i){
 const path='trucks.'+i+'.';
 return '<section class="panel"><h3>Truck '+(i+1)+'</h3>'+grid(['plate','driver','phone','type'],t,path)+t.loads.map((a,j)=>{const p=path+'loads.'+j+'.';return '<div class="load"><div class="grid"><label>Order line<select data-path="'+p+'line">'+s.lines.map((l,n)=>'<option value="'+n+'" '+(a.line===n?'selected':'')+'>'+esc((n+1)+' · '+l.ref+' '+l.description)+'</option>').join('')+'</select></label>'+['qty','drawing','packUom','pallet','dimensions','netKg','grossKg'].map(k=>field(k,a[k],p+k)).join('')+'</div>'+btn('dropLoad','Remove load',i+','+j)+'</div>'}).join('')+'<div class="actions">'+btn('load','Assign order line',i)+btn('dropTruck','Remove truck',i)+'</div></section>'
}
function editor(){return '<section class="panel"><h2>Order details</h2>'+grid(['orderNo','projectCode','project','manager','customer','kind','currency','dispatch','eta','destination'],s)+'</section><details><summary>Shipping and document details</summary>'+grid(['shipper','consignee','contact','po','terms','payment','goods','originals','invoiceNo','packingNo','clientNo','orderDate','issued','summaryHS','pieces','originText','vatRate','invoiceLPO'],s)+'</details><section class="panel"><h2>Order lines</h2><p><a href="/sample.csv" download>Download CSV template</a> · Imported rows are appended to this order.</p><label>Import CSV<input type="file" id="csv" accept=".csv,text/csv"></label>'+s.lines.map((l,i)=>'<div class="load">'+grid([...columns,"netAmount"],l,'lines.'+i+'.')+btn('dropLine','Remove line',i)+'</div>').join('')+btn('line','Add order line')+'</section><h2>Truck allocations</h2>'+s.trucks.map(truck).join('')+btn('truck','Add truck')+'<div class="actions">'+btn('save','Save draft','',true)+(s.id?btn('dispatch','Dispatch shipment'):'')+'</div>'}
function tracking(){return '<section class="panel"><h2>'+esc(s.project)+'</h2><p>'+esc(s.customer)+' · '+esc(s.destination)+'</p><p>Dispatch '+esc(s.dispatch)+' · Expected arrival '+esc(s.eta||'—')+'</p><div class="actions">'+docs.map((d,i)=>btn('print',d,i)).join('')+'</div></section>'+s.trucks.map((t,i)=>'<section class="panel"><div class="bar"><h2>'+esc(t.plate)+'</h2><span class="tag">'+esc(t.status)+'</span></div><p>'+esc([t.driver,t.phone,t.type].filter(Boolean).join(' · '))+'</p>'+btn('loading','Print truck loading list',i)+(t.pod?' <a href="/api/shipments/'+s.id+'/pod/'+i+'">Download delivery proof</a>':'')+(t.status!=='Delivered'?'<form data-truck="'+i+'"><div class="grid"><label>Status<select name="status">'+options(['In transit','At border','Detained','Offloading','Delivered'],t.status)+'</select></label><label>Tracking note<input name="note" maxlength="1000"></label><label>Proof for delivery (PDF, JPEG, PNG)<input type="file" name="proof" accept=".pdf,.jpg,.jpeg,.png"></label></div><button class="primary">Save truck update</button></form>':'')+'</section>').join('')+'<section class="panel"><h2>Shipment history</h2>'+s.events.slice().reverse().map(e=>'<p><b>'+esc(e.plate||s.orderNo)+' · '+esc(e.status)+'</b><br>'+esc(e.note)+'<br><small>'+esc(new Date(e.at).toLocaleString())+' · '+esc(e.actor)+'</small></p>').join('')+'</section>'}
function render(){if(!s)return home();app.innerHTML=btn('back','← All shipments')+'<div class="bar"><div><h1>'+esc(s.orderNo||'New shipment')+'</h1><span class="tag">'+esc(s.stage)+'</span></div>'+(s.id?btn('reload','Reload shipment'):'')+'</div>'+(s.stage==='Draft'?editor():tracking())}
async function printDoc(n,idx){
 if(n===1||n===2){const {readyArtwork}=await import('./forms.js');await readyArtwork()}
 paper.innerHTML=documentHTML(s,n,idx);
 await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 window.print()
}
app.addEventListener('input',e=>{const p=e.target.dataset.path;if(!p)return;const keys=p.split('.'),key=keys.pop();const o=keys.reduce((a,k)=>a[k],s);o[key]=key==='line'?Number(e.target.value):e.target.value;dirty=true});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
app.addEventListener('change',async e=>{if(e.target.id!=='csv')return;try{const f=e.target.files[0];if(!f)return;if(f.size>450000)throw Error('CSV exceeds 450 KB');const imported=importLines(await f.text());if(s.lines.length===1&&!s.lines[0].ref&&!s.lines[0].description&&!s.trucks.length)s.lines=[];s.lines.push(...imported);dirty=true;render();notice(imported.length+' lines imported. Save the draft to keep them.')}catch(err){notice(err.message)}});
async function run(fn){if(busy)return;busy=true;app.inert=true;notice('');try{await fn()}catch(e){notice(e.message)}finally{busy=false;app.inert=false}}
app.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;run(async()=>{const a=b.dataset.action,arg=b.dataset.arg,i=Number(arg);
 if(['back','reload'].includes(a)&&dirty&&!confirm('Discard unsaved changes?'))return;
 if(a==='back'){rows=await api('');s=null;dirty=false}
 if(a==='new'){s=fresh();dirty=false}
 if(a==='open'||a==='reload'){s=await api('/'+(a==='open'?arg:s.id));dirty=false}
 if(a==='save'||a==='dispatch'){s=await api(s.id?'/'+s.id:'',s.id?'PUT':'POST',s);dirty=false;render();if(a==='dispatch'&&confirm('Dispatch and lock the order and allocations?'))s=await api('/'+s.id+'/dispatch','POST');notice(s.stage==='Draft'?'Draft saved.':'Shipment dispatched.')}
 if(a==='line'){s.lines.push(blankLine());dirty=true}
 if(a==='dropLine'){if(s.trucks.some(t=>t.loads.some(l=>l.line===i)))throw Error('Remove allocations for this line first');s.lines.splice(i,1);s.trucks.forEach(t=>t.loads.forEach(l=>{if(l.line>i)l.line--}));dirty=true}
 if(a==='truck'){s.trucks.push({plate:'',driver:'',loads:[]});dirty=true}
 if(a==='dropTruck'){if(!confirm('Remove this truck and its allocations?'))return;s.trucks.splice(i,1);dirty=true}
 if(a==='load'){if(!s.lines.length)throw Error('Add an order line first');s.trucks[i].loads.push({line:0,qty:1});dirty=true}
 if(a==='dropLoad'){const [t,j]=arg.split(',').map(Number);s.trucks[t].loads.splice(j,1);dirty=true}
 if(a==='print'||a==='loading'){await printDoc(a==='loading'?0:i,a==='loading'?i:null);return}render()
})});
app.addEventListener('submit',e=>{e.preventDefault();const form=e.target;run(async()=>{const data=new FormData(form);const f=data.get('proof');if(f&&!f.size)data.delete('proof');if(f?.size>8*1024*1024)throw Error('Maximum proof size is 8 MiB');s=await api('/'+s.id+'/events/'+form.dataset.truck,'POST',data);render();notice('Truck update saved.')})});
run(async()=>{rows=await api('');render()});
