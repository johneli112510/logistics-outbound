import {dubaiTime} from './dates.js';
// Develop by eligioardales.app
import {esc} from './documents.js';
const requested=new URLSearchParams(location.search).get('module');
const labels={outbound:'Outbound',inbound:'Inbound',quote:'Quotations',company:'Providers',customs:'Customs'};
const moduleName=Object.hasOwn(labels,requested)?requested:'outbound';
const moduleTitle=labels[moduleName];
const endpoint='/api/recycle/'+moduleName;
const el=id=>document.getElementById(id);
el(moduleName).setAttribute('aria-current','page');
let rows=[],admin=false,busy=false;
const ref=r=>(r.ref||'Untitled draft · '+r.id.slice(0,8))+(r.branchType?' · '+r.branchType+' · '+r.branchRef:'')+(r.delivery?' · Delivery '+r.delivery:'');

function render(){
 const term=el('search').value.trim().toLowerCase();
 const matches=rows.filter(r=>[ref(r),r.project,r.creator,r.actor,r.stage].join(' ').toLowerCase().includes(term));
 const headings=['Reference',({inbound:'Supplier',company:'Contact',quote:'Shipment'})[moduleName]||'Project','Status','Created by','Deleted by','Deleted (Dubai)','Actions'];
 el('items').innerHTML=matches.length?'<div class="scroll"><table><thead><tr>'+headings.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+matches.map(r=>{
  const values=[ref(r),r.project,r.purging?'Cleanup pending':r.stage,r.creator,r.actor,r.removed?dubaiTime(r.removed):''];
  const restore=r.purging?'':'<button data-op="restore">Restore</button>';
  const purge=admin?'<button class="purge" data-op="purge">'+(r.purging?'Retry cleanup':'Delete permanently')+'</button>':'';
  return '<tr data-id="'+esc(r.id)+'">'+values.map(v=>'<td>'+esc(v||'—')+'</td>').join('')+'<td><div class="bin-actions">'+restore+purge+'</div></td></tr>';
 }).join('')+'</tbody></table></div>':'<p class="empty">'+(term?'No matching records.':'No deleted '+moduleTitle+' records to restore.')+'</p>';
}
async function request(path='',options={}){
 const response=await fetch(endpoint+path,options);
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Unable to update the Recycle Bin.');
 return data;
}
async function refresh(){
 const data=await request();
 rows=data.items;admin=data.admin;
 el('legacy').textContent=data.legacy?data.legacy+' older outbound deletion(s) lack saved order details. Recovery requires a backup.':'';
 render();
}
async function run(action){
 if(busy)return;
 busy=true;el('items').inert=true;el('reload').disabled=true;
 el('message').textContent='Loading…';
 try{el('message').textContent=(await action())||''}
 catch(error){el('message').textContent=error.message}
 finally{busy=false;el('items').inert=false;el('reload').disabled=false}
}
el('items').addEventListener('click',e=>{
 const button=e.target.closest('button[data-op]');
 if(!button||busy)return;
 const row=rows.find(r=>r.id===button.closest('tr').dataset.id);
 if(!row)return;
 const purge=button.dataset.op==='purge';
 if(purge&&!admin)return;
 const name=ref(row);
 if(!confirm(purge?'Permanently delete '+name+' and any attached files? This cannot be undone.':'Restore '+name+' to '+moduleTitle+'?'))return;
 run(async()=>{
  await request('/'+row.id,{method:purge?'DELETE':'POST',headers:{'X-Logistics-Request':'1','If-Match':String(row.revision)}});
  await refresh();
  return name+(purge?' permanently deleted.':' restored. Open '+moduleTitle+' to view it.');
 });
});
el('search').addEventListener('input',render);
el('reload').addEventListener('click',()=>run(refresh));
run(refresh);
