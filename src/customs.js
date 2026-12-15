import {liveParent} from './link-guards.js';
import {moveRecord} from './record-bin.js';
// Develop by eligioardales.app
import {check} from './model.js';
import {notify} from './notifications.js';
import {isoDate,displayDate} from '../public/dates.js';
import {checklist,summary,states,taskFields,zones,modes,purposes,today,closed} from '../public/customs-rules.js';
const text=(v,max=240,required=false)=>{
 const s=String(v??'').trim();
 check(s.length<=max&&(!required||s),'Check required fields and maximum lengths.');
 return s;
};
function date(value){
 const d=text(value,10);
 check(!d||(/^\d{4}-\d\d-\d\d$/.test(d)&&isoDate(displayDate(d))===d&&d>='1900-01-01'&&d<'9999-01-01'),'Check date.');
 return d;
}
function choice(value,list){check(list.includes(value),'Choose a valid option.');return value}
function amount(value){
 const s=text(value,20);
 check(!s||/^(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,3})?$/.test(s),'Check amount and decimal places.');
 return s.replaceAll(',','');
}
async function setup(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS customs_cases (id TEXT PRIMARY KEY,ref TEXT UNIQUE COLLATE NOCASE, revision INTEGER NOT NULL,updated TEXT,body TEXT NOT NULL)').run();
}
async function linked(db,kind,id){
 if(!id){check(kind==='Local','Select a shipment.');return {label:'Local movement',people:[]}}
 const table=kind==='Inbound'?'inbound_shipments':'shipments';
 if(kind==='Inbound')check(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='inbound_shipments'").first(),'Inbound shipment not available.',404);
 const row=await db.prepare('SELECT body,revision FROM '+table+' WHERE id=?').bind(id).first();
 check(row,'Linked delivery missing.',404);
 const s=JSON.parse(row.body);
 check(!s.deleted,'This delivery is in the Recycle Bin.',409);
 const d=s.details||{};
 return {label:kind==='Inbound'?s.reference:[s.orderNo,s.branchType,s.branchRef,'Delivery '+(s.delivery||1)].filter(Boolean).join(' · '),
  project:d.project||s.project||'',people:[d.orderedBy,d.manager||s.manager,d.leader].filter(Boolean),revision:row.revision};
}
async function create(db,b,actor){
 const kind=choice(b.kind,['Inbound','Outbound','Local']),link=text(b.link,36);
 const source=await linked(db,kind,link);
 const r={kind,link,source,ref:text(b.ref,100,true),from:text(b.from,2,true).toUpperCase(),to:text(b.to,2,true).toUpperCase(),
  start:choice(b.start,zones),end:choice(b.end,zones),mode:choice(b.mode,modes),purpose:choice(b.purpose,purposes),
  owner:text(b.owner,100,true),date:date(b.date),createdBy:actor,history:[],ruleVersion:'0.1.2'};
 check(/^[A-Z]{2}$/.test(r.from)&&/^[A-Z]{2}$/.test(r.to),'Use two-letter country codes.');
 check(kind==='Inbound'?r.to==='AE'&&r.from!=='AE':kind==='Local'?r.from==='AE'&&r.to==='AE':r.from==='AE'&&r.to!=='AE','Use Local for UAE movements, Inbound for UAE imports or Outbound for UAE exports.');
 check((r.from==='AE')===(r.start!=='Overseas')&&(r.to==='AE')===(r.end!=='Overseas'),'Check mainland, zone or overseas endpoints.');
 r.transit=text(b.transit).toUpperCase();
 for(const k of ['hs','origin','terms','goods','scope','currency'])r[k]=text(b[k],k==='hs'?1200:240);
 r.value=amount(b.value);
 details(r,b);
 r.tasks=checklist(r);
 return r;
}
function details(r,b){
 for(const k of ['warehouse','warehouseRef','agent','gate','vehicle','driver','declaration','coordinator','project','remarks','stock','released','received','depositRef'])r[k]=text(b[k],k==='remarks'?1200:240);
 for(const k of ['gateExpiry','refundDue','exitDue'])r[k]=date(b[k]);
 for(const k of ['deposit','recovered'])r[k]=amount(b[k]);
 check(Number(r.recovered)<=Number(r.deposit),'Refund exceeds deposit.');
}
function updateTask(t,b,actor,admin){
 b={...t,...b};
 const status=choice(b.status,states),note=text(b.note,1200),ref=text(b.reference);
 check(!['Rejected','On hold','Not applicable'].includes(status)||note,'Add a reason for the exception.');
 check(status!=='Not applicable'||admin||t.status==='Not applicable','Select Not Required to skip a task.',403);
 check(status!=='Completed'||b.completed,'Enter the completion date.');
 check(status!=='Submitted'||b.submitted,'Enter the submission date.');
 const submitted=date(b.submitted),completed=status==='Completed'?date(b.completed):'';
 check(!b.copies||/^\d{1,8}$/.test(b.copies),'Enter whole original copy counts.');
 check(!submitted||!completed||submitted<=completed,'Completion precedes submission.');
 Object.assign(t,{status,note,reference:ref,owner:text(b.owner,100,true),due:date(b.due),submitted,completed,
  authority:text(b.authority),custody:text(b.custody),courier:text(b.courier),copies:text(b.copies,8),fee:amount(b.fee),by:actor});
}
async function upload(req,bucket,id){
 check(bucket,'POD bucket unavailable.',503);
 const max=5*1024*1024;
 check(req.body&&Number(req.headers.get('Content-Length'))<=max,'Upload up to 5 MiB.',413);
 const reader=req.body.getReader(),chunks=[];let size=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;
  if(size>max){await reader.cancel();check(false,'Upload up to 5 MiB.',413)}
  chunks.push(value);
 }
 const data=new Uint8Array(await new Blob(chunks).arrayBuffer());
 const sig=Array.from(data.slice(0,8),v=>v.toString(16).padStart(2,'0')).join('');
 const ext=sig.startsWith('255044462d')?'pdf':sig.startsWith('ffd8ff')?'jpg':sig==='89504e470d0a1a0a'?'png':'';
 check(ext,'Choose a PDF, JPEG or PNG.');
 const key='customs/'+id+'/'+crypto.randomUUID()+'.'+ext;
 await bucket.put(key,data);
 return key;
}
async function* records(db){
 let after='';
 for(;;){
  const {results}=await db.prepare("SELECT id,revision,updated,json_remove(body,'$.history') body FROM customs_cases WHERE id>? AND json_extract(body,'$.deleted') IS NULL ORDER BY id LIMIT 50").bind(after).all();
  for(const row of results){
   after=row.id;
   yield {...JSON.parse(row.body),id:row.id,updated:row.updated,revision:row.revision};
  }
  if(results.length<50)break;
 }
}
function notifyCase(env,ctx,r,event,lines,owners=[]){
 if(env.CUSTOMS_EMAIL!=='enabled'||!ctx?.waitUntil)return;
 notify(env,ctx,{id:'customs-'+r.id+'-'+event,people:[r.owner,r.coordinator,...r.source.people,...owners],
 subject:'Customs · '+r.ref.replace(/[\r\n]/g,' '),text:[r.source.label,r.project,...lines].filter(Boolean).join('\n')});
}
export async function reminders(env,ctx){
 if(env.CUSTOMS_EMAIL!=='enabled')return;
 await setup(env.DB);
 for await(const r of records(env.DB)){
  const {alerts}=summary(r);
  if(alerts.length)notifyCase(env,ctx,r,today(),alerts.map(t=>t.alert+' · '+t.title+' '+displayDate(t.due)),alerts.map(t=>t.owner));
 }
}
export async function customs(req,env,actor,admin,json,ctx){
 const db=env.DB,path=new URL(req.url).pathname;
 const m=path.match(/^\/api\/customs(?:\/([a-f0-9-]{36})(?:\/(details|task|add|archive|file)(?:\/(\d+))?)?)?$/);
 check(m,'Unknown customs route.',404);
 const [,key,op,index]=m;
 await setup(db);
 if(!key&&req.method==='GET'){
  const items=[];
  for await(const r of records(db)){
   const {stage,remaining,alerts}=summary(r);
   items.push({id:r.id,ref:r.ref,kind:r.kind,link:r.link,label:r.source.label,project:r.project,from:r.from,to:r.to,mode:r.mode,scope:r.scope,date:r.date,
    owner:r.owner,updated:r.updated,stage,remaining,total:r.tasks.length,alerts:alerts.map(({title,alert,due,owner})=>({title,alert,due,owner}))});
  }
  return Response.json({actor,admin,items:items.sort((a,b)=>b.updated.localeCompare(a.updated))});
 }
 const row=key&&await db.prepare("SELECT revision,body FROM customs_cases WHERE id=? AND json_extract(body,'$.deleted') IS NULL").bind(key).first();
 check(!key||row,'Case missing.',404);
 const id=key||crypto.randomUUID(),rev=row?.revision||0,now=new Date().toISOString();
 if(row&&req.method==='DELETE'&&!op)return moveRecord(req,db,'customs',key,row,actor,admin);
 const b=req.method==='POST'&&op!=='file'?await json(req,true):{};
 check(key||req.method==='POST','Invalid operation.',405);
 const r=row?JSON.parse(row.body):await create(db,b,actor);
 const t=index!==undefined?r.tasks[Number(index)]:null;
 check(['task','file'].includes(op)?!!t:index===undefined,'Invalid task.');
 if(req.method==='GET'&&op==='file'){
  const obj=t.file&&await env.POD?.get(t.file);
  check(obj,'Evidence not found.',404);
  return new Response(obj.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="evidence-'+index+'.'+t.file.split('.').pop()+'"'}});
 }
 if(req.method==='GET'&&!op){
  let changed=false;
  if(r.link)try{changed=(await linked(db,r.kind,r.link)).revision!==r.source.revision}catch{changed=true}
  return Response.json({...r,id,revision:rev,changed});
 }
 check(req.method==='POST'&&(!key||op),'Invalid operation.',405);
 check(!key||Number(req.headers.get('If-Match'))===rev,'Case changed. Reopen it before saving.',409);
 check(!r.archived||op==='archive','Reopen the archived case first.',409);
 let action='Created',file,previous;
 const audit={};
 if(op==='task'){
  const before={...t};
  updateTask(t,b,actor,admin);
  audit.task=Number(index);
  audit.changes=Object.keys(taskFields).filter(k=>(before[k]??'')!==(t[k]??''))
   .map(k=>[k,before[k]??'',t[k]??'']);
  if(!audit.changes.length)return Response.json({id,revision:rev,unchanged:true});
  action=t.title+' · '+t.status;
 }else if(op==='details'){
  details(r,b);r.owner=text(b.owner,100,true);r.date=date(b.date);
  action='Updated movement details';
 }else if(op==='add'){
  const title=text(b.title,160,true);
  check(r.tasks.length<80&&!r.tasks.some(x=>x.title.toLowerCase()===title.toLowerCase()),'Duplicate task or 80-task limit.');
  r.tasks.push({title,phase:choice(b.phase,['Preparation','Clearance','Follow-up']),status:'Pending',owner:text(b.owner,100,true),due:date(b.due)});
  audit.task=r.tasks.length-1;
  audit.changes=['status','owner','due'].map(k=>[k,'',r.tasks[audit.task][k]]);
  action='Added · '+title;
 }else if(op==='file'){
  check(!closed(t)||!t.file,'Reopen this task before replacing evidence.',409);
  audit.task=Number(index);
  previous=t.file;file=await upload(req,env.POD,id);t.file=file;action=(previous?'Attachment replaced · ':'Attachment uploaded · ')+t.title;
 }else if(op==='archive'){
  check(admin,'Administrator required.',403);
  r.archived=!r.archived;action=r.archived?'Archived · '+text(b.reason,240,true):'Reopened';
 }
 r.history.push({at:now,actor,action,...audit});
 const body=JSON.stringify(r);
 let result;
 try{
  check(new TextEncoder().encode(body).length<=900000,'Case history limit reached.',413);
  const parent=liveParent(r);
  result=row?await db.prepare('UPDATE customs_cases SET revision=revision+1,updated=?,body=? WHERE id=? AND revision=? AND '+parent.sql).bind(now,body,id,rev,...parent.args).run():
   await db.prepare('INSERT INTO customs_cases (id,ref,revision,updated,body) SELECT ?,?,1,?,? WHERE '+parent.sql+' ON CONFLICT DO NOTHING').bind(id,r.ref,now,body,...parent.args).run();
  check(result.meta.changes,'Duplicate case reference, stale record or inactive shipment. Refresh and check.',409);
 }catch(err){if(file)await env.POD.delete(file);throw err}
 if(previous)try{await env.POD.delete(previous)}catch{console.warn('Previous customs attachment cleanup pending',id)}
 if(!op||op==='task')notifyCase(env,ctx,{...r,id},rev+1,[t?t.title+' · '+t.status:'New case'],t?[t.owner]:[]);
 return Response.json({id,revision:rev+1},{status:row?200:201});
}
