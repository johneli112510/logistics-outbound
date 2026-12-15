// Develop by eligioardales.app
import {offset} from './customs-rules.js';
import {projects} from './projects.js';
import {displayDate,dubaiTime,isoDate} from './dates.js';
export const labels={outbound:'Outbound',inbound:'Inbound',providers:'Quotations',customs:'Customs'};
const join=(...v)=>v.filter(Boolean).join(' · ');
export function schedule(date,day){
 return !date?'Date needed':date<day?'Overdue':date===day?'Today':date<=offset(day,7)?'Next 7 days':'Later';
}
export function buildViews(data,day,query=''){
 const token=query.trim().toLowerCase();
 const match=r=>!token||[...cells(r),r.search].some(x=>String(x??'').toLowerCase().includes(token));
 const v={focus:[],outbound:[],inbound:[],providers:[],customs:[],main:[],sample:[],alerts:[],review:[]};
 const groups=projects(data.filter(r=>r.kind==='outbound'));
 const roots=new Map(groups.flatMap(g=>g.items.map(i=>[i.id,g.root])));
 for(const r of data){
  const root=roots.get(r.id)||r;
  const project=join(root.code||r.code,root.project||r.project);
  const row={kind:r.kind,id:r.id,ref:r.ref||'Unnamed draft',project,detail:r.party,stage:r.stage,owner:r.owner,by:r.by,updated:r.updated};
  if(r.kind==='outbound'){
   const moving=r.stage==='In transit',done=r.stage==='Delivered';
   const pending=r.trucks.filter(t=>t.status!=='Delivered');
   const date=done?r.dispatch:moving?r.eta:pending.map(t=>t.dispatch).filter(Boolean).sort()[0]||r.dispatch;
   Object.assign(row,{ref:join(row.ref,'D'+r.delivery),detail:join(r.work,r.party),date,action:moving?'Arrival':'Dispatch',
    search:join(r.code,r.project,...r.trucks.map(t=>join(t.plate,t.invoice))),root:root.id});
   row.flag=done?'Closed':pending.some(t=>t.status==='Detained')?'Detained':schedule(date,day);
   if(match(row)){v.outbound.push(row);if(!done&&row.flag!=='Later')v.focus.push(row)}
   for(const t of pending){
    const d=moving?r.eta:t.dispatch||r.dispatch;
    const tr={...row,detail:join(t.label,t.plate,t.invoice,r.party),stage:t.status,date:d,flag:t.status==='Detained'?'Detained':schedule(d,day),search:join(r.code,r.project)};
    if(!done&&match(tr))v[t.isSample?'sample':'main'].push(tr);
   }
  }else if(r.kind==='inbound'){
   Object.assign(row,{detail:join(r.party,r.po,r.awb),owner:join(r.owner,r.manager),date:r.eta,action:'Arrival',flag:r.stage==='Received'?'Closed':schedule(r.eta,day)});
   if(match(row)){v.inbound.push(row);if(!['Closed','Later'].includes(row.flag))v.focus.push(row)}
  }else if(r.kind==='providers'){
   Object.assign(row,{detail:join(r.party,r.provider),action:'Updated',date:isoDate(dubaiTime(r.updated).slice(0,10)),flag:r.stage==='Submitted'?'Review':r.stage==='Approved'?'Closed':'Draft'});
   if(match(row)){v.providers.push(row);if(row.flag==='Review'){v.review.push(row);v.focus.push(row)}}
  }else if(r.kind==='customs'&&r.stage!=='Archived'){
   Object.assign(row,{date:r.date,action:'Movement',flag:r.alerts.length?r.alerts.length+' reminders':'—'});
   if(match(row))v.customs.push(row);
   for(const t of r.alerts){
    const a={...row,detail:join(t.title,r.party),date:t.due,action:'Deadline',flag:t.alert,owner:t.owner||r.owner};
    if(match(a)){v.alerts.push(a);v.focus.push(a)}
   }
  }
 }
 const rank=r=>['Detained','Rejected','On hold'].includes(r.flag)?0:r.flag==='Overdue'?1:['Today','Due today'].includes(r.flag)?2:r.flag==='Review'?3:r.flag==='Closed'?6:r.date?4:5;
 for(const rows of Object.values(v))rows.sort((a,b)=>rank(a)-rank(b)||(a.date||'').localeCompare(b.date||'')||a.ref.localeCompare(b.ref));
 v.openOut=v.outbound.filter(r=>r.stage!=='Delivered');
 v.openIn=v.inbound.filter(r=>r.stage!=='Received');
 return v;
}
export const headings=['Module','Reference','Project','Details','Status','Milestone','Date','Attention','Responsible','Created by','Updated (Dubai)'];
export const cells=r=>[labels[r.kind],r.ref,r.project,r.detail,r.stage,r.action,r.kind==='providers'?dubaiTime(r.updated).slice(0,10):displayDate(r.date),r.flag,r.owner,r.by,dubaiTime(r.updated)];
export const link=r=>({outbound:'/?record=',inbound:'/inbound.html?record=',providers:'/providers.html?quote=',customs:'/customs.html?record='}[r.kind])+encodeURIComponent(r.id);
