// Develop by eligioardales.app
import {esc} from './documents.js';
import {displayDate,dubaiTime} from './dates.js';
export function projects(rows){
 const byId=new Map(rows.map(r=>[r.id,r])),groups=new Map();
 for(const row of rows){
  let root=row;
  const seen=new Set();
  while(root.parentId||root.branchOf){
   if(seen.has(root.id))break;
   seen.add(root.id);
   const parent=byId.get(root.parentId||root.branchOf);
   if(!parent)break;
   root=parent;
  }
  if(!groups.has(root.id))groups.set(root.id,{root,items:[],updated:row.updated});
  const group=groups.get(root.id);
  group.items.push(row);
  if(row.updated && (!group.updated||row.updated>group.updated))group.updated=row.updated;
 }
 return [...groups.values()].sort((a,b)=>String(b.updated||'').localeCompare(String(a.updated||'')));
}
const code=r=>r.projectCode||r.orderNo||'Draft '+r.id.slice(0,8);
const name=r=>r.branchType?r.branchType+' · '+r.branchRef:'Main';
const count=(items,status)=>items.filter(r=>r.stage===status).length;
export function projectHome(rows,btn){
 return '<div class="bar"><div><h1>Outbound projects</h1><span class="muted">Main orders, sub-projects and deliveries</span></div>'+btn('new','New project','',true)+'</div>'+
 '<section class="panel"><label>Find a project<input type="search" id="find-project" placeholder="Project, order, variation, destination or consignee"></label><div class="scroll"><table><thead><tr><th>Main project</th><th>Customer order</th><th>Project name</th><th>Deliveries</th><th>Draft</th><th>Issued</th><th>In transit</th><th>Delivered</th><th>Last update</th></tr></thead><tbody>'+
 projects(rows).map(({root,items,updated})=>'<tr data-search="'+esc(items.map(r=>[r.projectCode,r.orderNo,r.project,r.branchType,r.branchRef,r.destination,r.consignee].join(' ')).join(' ').toLowerCase())+'"><td>'+btn('open',code(root),root.id)+'</td><td>'+esc(root.orderNo)+'</td><td>'+esc(root.project)+'</td><td>'+items.length+'</td><td>'+count(items,'Draft')+'</td><td>'+count(items,'Issued')+'</td><td>'+count(items,'In transit')+'</td><td>'+count(items,'Delivered')+'</td><td>'+dubaiTime(updated)+'</td></tr>').join('')+
 '</tbody></table></div>'+(!rows.length?'<p>Create a project to start monitoring deliveries.</p>':'')+'</section>';
}
export function projectPanel(rows,s,btn){
 if(!s.id)return '';
 const group=projects(rows).find(g=>g.items.some(x=>x.id===s.id));
 if(!group)return '';
 const {root,items}=group;
 const latest=new Map();
 for(const r of items){
  const k=r.branchRef||'';
  if(!latest.has(k)||r.delivery>latest.get(k).delivery)latest.set(k,r);
 }
 const ordered=items.slice().sort((a,b)=>Number(!!a.branchOf)-Number(!!b.branchOf)||name(a).localeCompare(name(b))||a.delivery-b.delivery);
 return '<details open data-fold="project"><summary>Project monitoring · '+esc(code(root))+' · '+items.length+' deliveries</summary>'+
 '<p>'+esc(root.project)+' · '+esc(root.orderNo)+' · '+count(items,'Delivered')+' delivered</p><div class="scroll"><table><thead><tr><th>Work</th><th>Delivery</th><th>Dispatch</th><th>Destination / consignee</th><th>Trucks</th><th>Status</th><th>Created by</th><th>Next step</th></tr></thead><tbody>'+
 ordered.map(r=>'<tr><td>'+esc(name(r))+'</td><td>'+(r.id===s.id?'<strong>Viewing '+r.delivery+'</strong>':btn('open','Open '+r.delivery,r.id))+'</td><td>'+esc(displayDate(r.dispatch)||'—')+'</td><td>'+esc(r.destination||'—')+(r.consignee?'<br><small>'+esc(r.consignee)+'</small>':'')+'</td><td>'+r.truckCount+'</td><td><span class="tag">'+esc(r.stage)+'</span></td><td>'+esc(r.createdBy||'Not recorded')+'</td><td>'+
 (latest.get(r.branchRef||'')===r&&r.stage!=='Draft'&&r.branchType!=='Sample'?btn('next','Add delivery',r.id):'')+'</td></tr>').join('')+
 '</tbody></table></div>'+
 (root.orderNo?'<details><summary>Add sub-project, variation, snagging or sample</summary><form id="project-branch" data-root="'+root.id+'" data-version="'+root.revision+'"><div class="grid"><label>Work type<select name="type"><option>Sub-project</option><option>Variation</option><option>Snagging</option><option>Sample</option></select></label><label>Reference / sample document base<input name="ref" maxlength="50" required></label></div><p class="muted">Use a unique reference within this project. Samples start with blank recipient fields. Check the document base before printing.</p><button class="primary">Create linked draft</button></form></details>':'<p>Save a customer order number before adding work.</p>')+'</details>';
}
