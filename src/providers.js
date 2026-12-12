// Develop by eligioardales.app
import {check} from './model.js';
import {fees,total,units,inboundChanges} from '../public/quote-math.js';
import {isoDate,displayDate} from '../public/dates.js';
function field(v,max=180,required=false){
 const s=String(v??'').trim();
 check(s.length<=max&&(!required||s),'Check required fields and text length.');
 return s;
}
function days(v){
 const n=field(v,4);
 check(!n||/^[1-9]\d*$/.test(n),'Transit days must be positive whole numbers.');
 return n;
}
function date(v){
 const s=field(v,10);
 check(!s||isoDate(displayDate(s))===s,'Check expiry date.');
 return s;
}
function compute(fn){
 try{return fn()}catch(e){check(false,e.message)}
}
function provider(b,old,admin){
 const p={name:field(b.name,180,true),licence:date(b.licence),insurance:date(b.insurance)};
 for(const k of ['contact','email','phone','coverage','terms'])p[k]=field(b[k],240);
 check(!p.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email),'Check email.');
 p.approved=admin?b.approved===true:!!old?.approved;
 if(!admin&&old?.approved)check(false,'Only administrators can edit approved providers.',403);
 return p;
}
async function comparison(b,old,read,db){
 const inbound=field(b.inbound,36);
 let shipment='';
 if(inbound){
  const row=await db.prepare("SELECT reference FROM inbound_shipments WHERE id=? AND json_extract(body,'$.deleted') IS NULL").bind(inbound).first();
  check(row,'Inbound shipment unavailable.');shipment=row.reference;
 }
 check(Array.isArray(b.offers)&&b.offers.length<=10,'Use up to ten offers.');
 const offers=[];
 for(const item of b.offers){
  const id=field(item?.id,36,true),p=await read('company',id);
  check(!offers.some(x=>x.id===id),'Choose each provider once.');
  const o={id,name:p.name,approved:p.approved,ref:field(item.ref),days:days(item.days),currency:field(item.currency,3,true)};
  o.rate=o.currency==='AED'?'1':field(item.rate,20);
  for(const k of Object.keys(fees))o[k]=field(item[k],20)||'0';
  o.fils=compute(()=>total(o));
  const prev=old?.offers.find(x=>x.id===id);
  if(prev?.file)o.file=prev.file;
  offers.push(o);
 }
 check(!old?.offers.some(x=>x.file&&!offers.some(o=>o.id===x.id)),'Keep providers with attached evidence. Start a new comparison to exclude them.');
 return {title:field(b.title,180,true),inbound,shipment,offers,target:days(b.target),selected:field(b.selected,36),reason:field(b.reason,1200),stage:'Draft'};
}
async function upload(req,bucket,id){
 const types={'application/pdf':['pdf',[37,80,68,70,45]],'image/jpeg':['jpg',[255,216,255]],'image/png':['png',[137,80,78,71,13,10,26,10]]};
 const type=req.headers.get('Content-Type');
 check(Object.hasOwn(types,type),'Upload PDF, JPEG or PNG.');
 const [ext,signature]=types[type],limit=5*1024*1024;
 check(+req.headers.get('Content-Length')<=limit,'Maximum upload is 5 MB.',413);
 const data=new Uint8Array(await req.arrayBuffer());
 check(data.length<=limit&&signature.every((v,i)=>data[i]===v),'Invalid or oversized file.');
 const file='quotes/'+id+'/'+crypto.randomUUID()+'.'+ext;
 await bucket.put(file,data);
 return file;
}
export async function providers(req,env,actor,admin,json){
 const db=env.DB,method=req.method;
 const path=new URL(req.url).pathname;
 const match=path.match(/^\/api\/providers(?:\/(company|quote)(?:\/([a-f0-9-]{36})(?:\/(submit|approve|return|cost|apply|file)(?:\/([a-f0-9-]{36}))?)?)?)?$/);
 check(match,'Unknown provider route.',404);
 const [,kind,id,op,offerId]=match;
 await db.prepare('CREATE TABLE IF NOT EXISTS logistics_quotes (id TEXT PRIMARY KEY,kind TEXT,revision INTEGER,updated TEXT,body TEXT NOT NULL)').run();
 async function read(type,key){
  const row=await db.prepare('SELECT revision,body FROM logistics_quotes WHERE kind=? AND id=?').bind(type,key).first();
  check(row,'Record not found.',404);
  return {...JSON.parse(row.body),id:key,revision:row.revision};
 }
 if(!kind&&method==='GET'){
  const {results}=await db.prepare("SELECT id,kind,revision,CASE WHEN kind='company' THEN json_remove(body,'$.history') ELSE json_remove(body,'$.offers','$.history','$.reason') END AS body FROM logistics_quotes ORDER BY updated DESC").all();
  return Response.json({admin,records:results.map(({body,...meta})=>({...JSON.parse(body),...meta}))});
 }
 check(kind&&(!op||kind==='quote')&&!!offerId===(op==='file'),'Invalid route.',404);
 const old=id?await read(kind,id):null;
 const offer=offerId&&old.offers.find(x=>x.id===offerId);
 if(offerId)check(offer&&env.POD,'Check provider and POD bucket binding.');
 if(method==='GET'&&offer){
  const obj=offer.file&&await env.POD.get(offer.file);
  check(obj,'File unavailable.',404);
  return new Response(obj.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="quotation.'+offer.file.split('.').pop()+'"'}});
 }
 if(method==='GET'&&old&&!op)return Response.json(old);
 check(method==='POST','Method unavailable.',405);
 check(!old||Number(req.headers.get('If-Match'))===old.revision,'Record changed. Reopen before saving.',409);
 const b=offer?{}:await json(req,true);
 const key=id||crypto.randomUUID(),now=new Date().toISOString();
 let data=old?structuredClone(old):{},note='',file;
 if(kind==='company')data=provider(b,old,admin);
 else if(!op){
  check(!old||old.stage==='Draft','Only drafts can be changed.',409);
  data=await comparison(b,old,read,db);
 }else if(offer){
  check(old.stage==='Draft','Attachments are locked.',409);
  file=await upload(req,env.POD,id);
  data.offers.find(o=>o.id===offerId).file=file;
  note=offer.name;
 }else if(op==='apply'){
  check(old.stage==='Approved'&&old.inbound,'Approve a linked comparison first.',409);
  const changes=inboundChanges(old);
  check(changes.providerComparison.length<=3000,'Shorten the comparison to fit inbound remarks.');
  const row=await db.prepare('SELECT body,revision FROM inbound_shipments WHERE id=?').bind(old.inbound).first();
  check(row&&row.revision===b.shipmentRevision,'Shipment changed. Review the update again.',409);
  const shipment=JSON.parse(row.body);
  check(!shipment.deleted,'Shipment is in the Recycle Bin.',409);
  Object.assign(shipment.details,changes);
  const result=await db.prepare('UPDATE inbound_shipments SET body=?,revision=revision+1,updated=? WHERE id=? AND revision=? AND EXISTS (SELECT 1 FROM logistics_quotes WHERE id=? AND revision=?)')
   .bind(JSON.stringify(shipment),now,old.inbound,row.revision,id,old.revision).run();
  check(result.meta.changes,'Record changed. Reopen before updating.',409);
  return Response.json({updated:true});
 }else if(op==='cost'){
  check(old.stage==='Approved','Approve before recording costs.',409);
  data.lpo=field(b.lpo);
  const actual=field(b.actual,20);
  data.actual=actual?Number(compute(()=>units(actual))):null;
  note='LPO '+(data.lpo||'—')+' · Actual AED '+(actual||'—');
 }else{
  if(op==='submit')check(old.stage==='Draft','Only drafts can be submitted.',409);
  else{
   check(admin,'Administrator approval required.',403);
   check(old.stage==='Submitted','Submit for review first.',409);
  }
  note=field(b.note,600,op==='return');
  if(op==='return')data.stage='Draft';
  else{
   const chosen=data.offers.find(o=>o.id===data.selected);
   check(chosen&&data.reason&&data.offers.every(o=>o.ref&&o.days&&o.fils>0),'Complete references, transit days, costs, selection and justification.');
   const p=await read('company',chosen.id);
   check(p.approved&&chosen.approved&&p.name===chosen.name,'Select an approved provider and save the updated draft.');
   data.stage=op==='submit'?'Submitted':'Approved';
   data.estimate=chosen.fils;
   note=[chosen.name,chosen.ref,data.reason,note].filter(Boolean).join(' · ');
  }
 }
 if(data.stage==='Draft')delete data.estimate;
 data.createdBy=old?.createdBy||actor;
 data.history=[...(old?.history||[]),{actor,at:now,action:op||(old?'Updated':'Created'),note:kind==='company'?(data.approved?'Approved':'Pending'):note}];
 const body=JSON.stringify(data);
 if(old){
  const res=await db.prepare('UPDATE logistics_quotes SET body=?,revision=revision+1,updated=? WHERE id=? AND revision=?').bind(body,now,id,old.revision).run();
  if(!res.meta.changes){if(file)await env.POD.delete(file);check(false,'Record changed. Reopen it.',409)}
  if(file&&offer.file)await env.POD.delete(offer.file);
 }else await db.prepare('INSERT INTO logistics_quotes VALUES (?,?,1,?,?)').bind(key,kind,now,body).run();
 return Response.json({...data,id:key,revision:(old?.revision||0)+1});
}
