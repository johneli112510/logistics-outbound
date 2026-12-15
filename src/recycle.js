import {ensureLinks,unlinked} from './link-guards.js';
import {ensureRegister,freeNumbers,numberArgs} from './integrity.js';
import {purgeAttachments} from './attachments.js';
import {recordBin} from './record-bin.js';
import {projectGuard,guardArgs} from './projects.js';
// Develop by eligioardales.app
import {check} from './model.js';


const conflict='The record changed. Refresh the Recycle Bin and try again.';
const deleted="json_type(body,'$.deleted')='object'";
const noChild="NOT EXISTS (SELECT 1 FROM shipments child WHERE coalesce(json_extract(child.body,'$.parentId'),json_extract(child.body,'$.branchOf'))=?)";

export async function recycle(req,env,admin){
 const path=new URL(req.url).pathname;
 const match=path.match(/^\/api\/recycle\/(outbound|inbound|company|quote|customs)(?:\/([a-f0-9-]{36}))?$/);
 check(match,'Unknown Recycle Bin endpoint',404);
 const [,kind,id]=match, outbound=kind==='outbound',db=env.DB;
 if(['company','quote','customs'].includes(kind))return recordBin(req,env,admin,kind,id);
 const table=outbound?'shipments':'inbound_shipments';
 if(!id&&req.method==='GET'){
  if(!outbound&&!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='inbound_shipments'").first())
   return Response.json({admin,items:[],legacy:0});
  const fields=outbound?"json_extract(body,'$.orderNo') AS ref,json_extract(body,'$.branchType') branchType,json_extract(body,'$.branchRef') branchRef,json_extract(body,'$.delivery') AS delivery,json_extract(body,'$.project') AS project":
    "reference AS ref,json_extract(body,'$.supplier') AS project,NULL AS delivery";
  const {results}=await db.prepare(`SELECT id,revision,${fields},
   json_extract(body,'$.stage') AS stage,json_extract(body,'$.createdBy') AS creator,
   json_extract(body,'$.deleted.actor') AS actor,json_extract(body,'$.deleted.at') AS removed,
   json_extract(body,'$.deleted.purging') AS purging
   FROM ${table} WHERE ${deleted} ORDER BY updated DESC`).all();
  const legacy=outbound?(await db.prepare("SELECT count(*) AS n FROM shipments WHERE json_type(body,'$.deleted')='true'").first()).n:0;
  return Response.json({admin,items:results,legacy});
 }
 const purge=req.method==='DELETE';
 check(id&&(purge||req.method==='POST'),'Unsupported Recycle Bin operation',405);
 if(purge)check(admin,'Only the administrator can permanently delete records.',403);
 const row=await db.prepare(`SELECT body,revision FROM ${table} WHERE id=? AND ${deleted}`).bind(id).first();
 check(row,'Record is not in the Recycle Bin.',404);
 check(row.revision===Number(req.headers.get('If-Match')),conflict,409);
 const s=JSON.parse(row.body),now=new Date().toISOString();
 if(!purge){
  check(!s.deleted.purging,'Permanent deletion has started. Ask the administrator to finish it.',409);
  let result;
  if(outbound){
   await ensureRegister(db);
   const key=s.deleted.orderKey;
   check(key&&s.id===id,'Cannot restore an incomplete delivery.',409);
   result=await db.prepare(`UPDATE shipments SET order_no=?,body=json_remove(body,'$.deleted'),revision=revision+1,updated=?
    WHERE id=? AND revision=? AND ${deleted}
    AND (? IS NULL OR EXISTS(SELECT 1 FROM shipments parent WHERE parent.id=? AND json_extract(parent.body,'$.deleted') IS NULL))
    AND NOT EXISTS(SELECT 1 FROM shipments other WHERE other.order_no=? AND other.id<>?)
    AND ${freeNumbers} AND ${projectGuard}`).bind(key,now,id,row.revision,s.parentId||s.branchOf||null,s.parentId||s.branchOf||null,key,id,...numberArgs(s),...guardArgs(s)).run();
   check(result.meta.changes,'Restore earlier deliveries first. Check for a reused order, delivery or document number, then refresh.',409);
  }else{
   result=await db.prepare(`UPDATE inbound_shipments SET body=json_remove(body,'$.deleted'),revision=revision+1,updated=? WHERE id=? AND revision=? AND ${deleted}`).bind(now,id,row.revision).run();
   check(result.meta.changes,conflict,409);
  }
  return Response.json({restored:true});
 }
 await ensureLinks(db);
 const noLinks=unlinked(kind,true);
 const ready=await db.prepare('SELECT 1 WHERE '+noLinks).bind(id,id).first();
 check(ready,'Linked customs cases or quotations remain. Restore the shipment or resolve these records first.',409);
 let revision=row.revision;
 if(outbound){
  // Only shipment-owned files are removed. Shared artwork and the print register are independent.
  const keys=[s.snapshot,...(s.events||[]).map(e=>e.supersededSnapshot),...s.trucks.map(t=>t.pod?.key)].filter(Boolean);
  check(keys.every(k=>k.startsWith('issued/'+id+'/')||k.startsWith(id+'/')),'Unexpected attachment owner.',409);
  if(keys.length)check(env.POD,'Storage is unavailable. Restore the POD binding before deleting.',503);
  // Claim this revision before R2 deletion. A failed cleanup can be retried, never restored halfway.
  const claim=await db.prepare(`UPDATE shipments SET body=json_set(body,'$.deleted.purging',1),revision=revision+1
   WHERE id=? AND revision=? AND ${deleted} AND ${noChild} AND ${noLinks}`).bind(id,revision,id,id,id).run();
  check(claim.meta.changes,'Delete later deliveries permanently first, then refresh the bin.',409);
  revision++;
  try{await purgeAttachments(env,id);for(const key of keys)await env.POD.delete(key)}
  catch{check(false,'File cleanup interrupted. Refresh and retry permanent deletion.',503)}
 }
 const result=await db.prepare(`DELETE FROM ${table} WHERE id=? AND revision=? AND ${deleted} AND ${noLinks}`).bind(id,revision,id,id).run();
 check(result.meta.changes,conflict,409);
 return Response.json({purged:true});
}
