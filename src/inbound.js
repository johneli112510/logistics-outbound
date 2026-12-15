import {ensureLinks,unlinked} from './link-guards.js';
// Develop by eligioardales.app
import {shipmentGroups,totals} from '../public/tracker-fields.js';
import {check} from './model.js';

function value(text,label,required=true,maxLength=240){
 check(typeof text==='string'&&text.length<=maxLength&&(!required||text.trim()),'Check '+label);
 return text.trim();
}
function date(text,label){
 check(typeof text==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(text)&&Number.isFinite(Date.parse(text))&&new Date(text).toISOString().startsWith(text),'Check '+label);
 return text;
}
function details(input={}){
 check(input&&typeof input==='object','Invalid shipment details');
 const result=Object.fromEntries(shipmentGroups.flatMap(([,fields])=>fields.filter(([, ,type])=>type!=='calculated').map(([key,label,type])=>{
  const text=value(input[key]??'',label,false,type==='textarea'?3000:240);
  if(text&&type==='date')date(text,label);
  if(text&&type==='number')check(/^\d+(\.\d+)?$/.test(text)&&Number.isFinite(Number(text)),'Check '+label);
  return [key,text];
 })));
 result.estimatedDuty=totals(result).duty??null;
 return result;
}
function plan(input){
 check(input&&typeof input==='object','Invalid shipment');
 const supplier=value(input.supplier,'supplier'),po=value(input.po,'purchase order'),reference=value(input.reference,'inbound reference');
 const warehouse=value(input.warehouse,'receiving location'),eta=input.eta?date(input.eta,'expected arrival'):'';
 check(Array.isArray(input.lines)&&input.lines.length&&input.lines.length<=200,'Enter 1–200 item lines');
 const lines=input.lines.map(l=>{
  check(l&&typeof l==='object','Invalid expected item');
  const item=value(l.item,'item'),description=value(l.description,'description'),uom=value(l.uom,'unit');
  check(Number.isSafeInteger(l.expected)&&l.expected>0&&l.expected<=100000000,'Enter a positive whole expected quantity');
  return {item,description,uom,expected:l.expected,received:0};
 });
 return {supplier,po,reference,warehouse,eta,details:details(input.details),lines,history:[],stage:'Expected'};
}
function update(notify,s,id,revision,action){
 const d=s.details||{};
 notify?.({id:'inbound-'+id+'-'+revision,people:[d.orderedBy,d.manager,d.leader],
  subject:'Inbound '+s.reference+' · '+action,text:[s.reference,s.po,d.project,s.supplier,s.eta&&'ETA '+s.eta.split('-').reverse().join('/'),action].filter(Boolean).join('\n')});
}
export async function inbound(req,db,actor,formJSON,notify){
 const path=new URL(req.url).pathname;
 const match=path.match(/^\/api\/inbound(?:\/([a-f0-9-]{36})(\/receive|\/details)?)?$/);
 check(match,'Inbound endpoint missing',404);
 await db.prepare('CREATE TABLE IF NOT EXISTS inbound_shipments (id TEXT PRIMARY KEY, reference TEXT COLLATE NOCASE NOT NULL UNIQUE, revision INTEGER NOT NULL, body TEXT NOT NULL, updated TEXT NOT NULL)').run();
 const now=new Date().toISOString(),id=match[1];
 if(!id&&req.method==='GET'){
  const {results}=await db.prepare("SELECT id,reference,json_extract(body,'$.createdBy') createdBy,json_extract(body,'$.supplier') supplier,json_extract(body,'$.po') po,json_extract(body,'$.stage') stage,json_extract(body,'$.eta') eta,json_extract(body,'$.details.project') project,json_extract(body,'$.details.awb') awb FROM inbound_shipments WHERE json_extract(body,'$.deleted') IS NULL ORDER BY updated DESC").all();
  return Response.json(results,{headers:{'X-Logistics-User':encodeURIComponent(actor)}});
 }
 if(!id&&req.method==='POST'){
  const s={...plan(await formJSON(req)),createdBy:actor},key=crypto.randomUUID();
  const saved=await db.prepare('INSERT INTO inbound_shipments VALUES(?,?,1,?,?) ON CONFLICT(reference) DO NOTHING').bind(key,s.reference,JSON.stringify(s),now).run();
  check(saved.meta.changes,'Inbound reference already exists',409);
  update(notify,s,key,1,'Shipment created');
  return Response.json({...s,id:key,revision:1},{status:201});
 }
 check(id,'Unsupported inbound operation',405);
 const row=await db.prepare('SELECT revision,body FROM inbound_shipments WHERE id=?').bind(id).first();
 check(row,'Inbound shipment missing',404);
 const s=JSON.parse(row.body);
 check(!s.deleted,'Inbound shipment deleted',404);
 if(!match[2]&&req.method==='DELETE'){
  check(Number(req.headers.get('If-Match'))===row.revision,'Shipment changed. Reopen it before deleting.',409);
  await ensureLinks(db);
  const saved=await db.prepare('UPDATE inbound_shipments SET body=?,updated=?,revision=revision+1 WHERE id=? AND revision=? AND '+unlinked('inbound'))
   .bind(JSON.stringify({...s,deleted:{actor,at:now}}),now,id,row.revision,id,id).run();
  check(saved.meta.changes,'Refresh and move linked quotations and customs cases to the Recycle Bin first.',409);
  return Response.json({deleted:true});
 }
 if(!match[2]&&req.method==='GET')return Response.json({...s,id,revision:row.revision});
 if(match[2]==='/details'&&req.method==='POST'){
  check(Number(req.headers.get('If-Match'))===row.revision,'Shipment changed. Reopen it before editing.',409);
  const before=JSON.stringify(s.details);
  const input=await formJSON(req),prior=s.eta;
  s.details=details(input);
  if(input.eta!==undefined)s.eta=input.eta?date(input.eta,'expected arrival'):'';
  const saved=await db.prepare('UPDATE inbound_shipments SET body=?,updated=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(s),now,id,row.revision).run();
  check(saved.meta.changes,'Shipment changed. Reopen it before editing.',409);
  if(before!==JSON.stringify(s.details)||prior!==s.eta)update(notify,s,id,row.revision+1,prior!==s.eta?'ETA changed':'Details updated');
  return Response.json({...s,id,revision:row.revision+1});
 }
 check(match[2]==='/receive'&&req.method==='POST','Unsupported inbound operation',405);
 const input=await formJSON(req),ref=value(input.reference,'supplier delivery note');
 check(!s.history.some(r=>r.reference.toLowerCase()===ref.toLowerCase()),'Delivery note already recorded for this shipment',409);
 check(Number(req.headers.get('If-Match'))===row.revision,'Shipment changed. Reopen it to refresh balances.',409);
 const receivedOn=date(input.date,'receipt date'),qty=input.quantities;
 check(Array.isArray(qty)&&qty.length===s.lines.length&&qty.some(n=>n>0),'Enter the quantities received');
 s.lines.forEach((l,i)=>{
  check(Number.isSafeInteger(qty[i])&&qty[i]>=0&&qty[i]<=l.expected-l.received,'Check received quantity for '+l.item);
  l.received+=qty[i];
 });
 s.stage=s.lines.every(l=>l.expected===l.received)?'Received':'Partially received';
 s.history.push({reference:ref,date:receivedOn,quantities:qty,actor,at:now});
 const saved=await db.prepare('UPDATE inbound_shipments SET body=?,updated=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(s),now,id,row.revision).run();
 check(saved.meta.changes,'Shipment changed. Reopen it to refresh balances.',409);
 notify?.({id:'inbound-'+id+'-'+(row.revision+1),people:[s.details?.orderedBy,s.details?.manager,s.details?.leader],
  subject:'Inbound '+s.reference+' · '+s.stage,text:'Shipment '+s.reference+'\nPurchase order '+s.po+'\nDelivery note '+ref+'\nStatus: '+s.stage});
 return Response.json({...s,id,revision:row.revision+1});
}
