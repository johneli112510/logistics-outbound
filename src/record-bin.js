import {liveParent} from './link-guards.js';
// Develop by eligioardales.app
import {check} from './model.js';
const conflict='This record changed. Refresh and try again.';
const active="json_extract(body,'$.deleted') IS NULL";
const removed="json_type(body,'$.deleted')='object'";
const tableFor=kind=>kind==='customs'?'customs_cases':'logistics_quotes';
const condition=kind=>kind==='customs'?'1':kind==='company'?"kind='company'":"kind='quote'";
const noQuotes=includeDeleted=>`NOT EXISTS (SELECT 1 FROM logistics_quotes q, json_each(q.body,'$.offers') o
 WHERE q.kind='quote' AND json_extract(o.value,'$.id')=? ${includeDeleted?'':"AND json_extract(q.body,'$.deleted') IS NULL"})`;
export async function moveRecord(req,db,kind,id,record,actor,admin){
 check(Number(req.headers.get('If-Match'))===record.revision,conflict,409);
 const company=kind==='company';
 if(company&&record.approved)check(admin,'Only an administrator can remove a protected provider.',403);
 const now=new Date().toISOString();
 const result=await db.prepare(`UPDATE ${tableFor(kind)} SET body=json_set(body,'$.deleted',json(?)),revision=revision+1,updated=?
  WHERE id=? AND revision=? AND ${condition(kind)} AND ${active} AND ${company?noQuotes(false):'1'}`)
  .bind(JSON.stringify({actor,at:now}),now,id,record.revision,...(company?[id]:[])).run();
 check(result.meta.changes,company?'Move linked quotations to the Recycle Bin first, then refresh the provider.':conflict,409);
 return Response.json({deleted:true});
}
export async function recordBin(req,env,admin,kind,id){
 const db=env.DB,table=tableFor(kind),conditionSQL=condition(kind);
 const company=kind==='company',quote=kind==='quote';
 const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();
 if(!id&&req.method==='GET'){
  if(!exists)return Response.json({admin,items:[],legacy:0});
  const fields=company?"json_extract(body,'$.name') ref,json_extract(body,'$.contact') project,CASE WHEN json_extract(body,'$.approved') THEN 'Protected' ELSE 'Standard' END stage":
   quote?"json_extract(body,'$.title') ref,json_extract(body,'$.shipment') project,json_extract(body,'$.stage') stage":
   "ref,json_extract(body,'$.project') project,CASE WHEN json_extract(body,'$.archived') THEN 'Archived' ELSE json_extract(body,'$.kind') END stage";
  const {results}=await db.prepare(`SELECT id,revision,${fields},json_extract(body,'$.createdBy') creator,
   json_extract(body,'$.deleted.actor') actor,json_extract(body,'$.deleted.at') removed,
   json_extract(body,'$.deleted.purging') purging FROM ${table} WHERE ${conditionSQL} AND ${removed} ORDER BY updated DESC`).all();
  return Response.json({admin,items:results,legacy:0});
 }
 const purge=req.method==='DELETE';
 check(id&&(purge||req.method==='POST'),'Unsupported operation.',405);
 if(purge)check(admin,'Only an administrator can permanently delete records.',403);
 check(exists,'Record not found.',404);
 const row=await db.prepare(`SELECT revision,body FROM ${table} WHERE id=? AND ${conditionSQL} AND ${removed}`).bind(id).first();
 check(row,'Record is not in the Recycle Bin.',404);
 check(row.revision===Number(req.headers.get('If-Match')),conflict,409);
 const r=JSON.parse(row.body),now=new Date().toISOString();
 if(!purge){
  check(!r.deleted.purging,'Permanent deletion has started. Ask the administrator to finish cleanup.',409);
  const parent=liveParent(r);
  const providersReady=quote?`NOT EXISTS(SELECT 1 FROM json_each(logistics_quotes.body,'$.offers') o
    WHERE NOT EXISTS (SELECT 1 FROM logistics_quotes p WHERE p.kind='company' AND p.id=json_extract(o.value,'$.id') AND json_extract(p.body,'$.deleted') IS NULL))`:'1';
  const result=await db.prepare(`UPDATE ${table} SET body=json_remove(body,'$.deleted'),revision=revision+1,updated=?
   WHERE id=? AND revision=? AND ${conditionSQL} AND ${removed} AND ${providersReady} AND ${parent.sql}`).bind(now,id,row.revision,...parent.args).run();
  check(result.meta.changes,company?conflict:'Restore the linked shipment and providers first, then refresh and try again.',409);
  return Response.json({restored:true});
 }
 const keys=(quote?r.offers:company?[]:r.tasks).map(t=>t.file).filter(Boolean);
 const prefix=(quote?'quotes/':'customs/')+id+'/';
 check(keys.every(k=>typeof k==='string'&&k.startsWith(prefix)&&/^[a-f0-9-]{36}\.(pdf|png|jpg)$/.test(k.slice(prefix.length))),'Unexpected attachment owner. Cleanup stopped.',409);
 let revision=row.revision;
 if(keys.length){
  check(env.POD,'POD storage is unavailable.',503);
  const claim=await db.prepare(`UPDATE ${table} SET body=json_set(body,'$.deleted.purging',1),revision=revision+1
   WHERE id=? AND revision=? AND ${conditionSQL} AND ${removed}`).bind(id,revision).run();
  check(claim.meta.changes,conflict,409);
  revision++;
  try{for(const key of keys)await env.POD.delete(key)}
  catch{check(false,'File cleanup interrupted. Refresh and retry permanent deletion.',503)}
 }
 const result=await db.prepare(`DELETE FROM ${table} WHERE id=? AND revision=? AND ${conditionSQL} AND ${removed} AND ${company?noQuotes(true):'1'}`)
  .bind(id,revision,...(company?[id]:[])).run();
 check(result.meta.changes,company?'This provider is referenced by a quotation, including in the Recycle Bin. Remove the quotation permanently first.':conflict,409);
 return Response.json({purged:true});
}
