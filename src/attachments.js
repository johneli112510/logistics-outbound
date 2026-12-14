// Develop by eligioardales.app
import {check} from './model.js';
const limit=15*1024*1024;
async function ensure(db){
 await db.prepare(`CREATE TABLE IF NOT EXISTS outbound_files (
  owner TEXT NOT NULL, scope TEXT NOT NULL, id TEXT NOT NULL,
  name TEXT NOT NULL, category TEXT NOT NULL, ref TEXT NOT NULL,
  bytes INTEGER NOT NULL, actor TEXT NOT NULL, created TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0, changed_by TEXT, changed_at TEXT,
  PRIMARY KEY(owner,scope,id))`).run();
}
const key=(owner,id)=>'outbound-files/'+owner+'/'+id;
export async function purgeAttachments(env,owner){
 const db=env.DB;
 if(!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='outbound_files'").first())return;
 const {results}=await db.prepare('SELECT id FROM outbound_files WHERE owner=?').bind(owner).all();
 for(let i=0;i<results.length;i+=500){
  const keys=results.slice(i,i+500).map(r=>key(owner,r.id));
  if(keys.length===1)await env.POD.delete(keys[0]);
  else await env.POD.delete(keys);
 }
 await db.prepare('DELETE FROM outbound_files WHERE owner=?').bind(owner).run();
}
async function ownerFor(db,shipment,scope){
 if(scope==='delivery')return shipment;
 // Follow actual parent keys, including variations and sample branches. Names are not unique.
 const root=await db.prepare(`WITH RECURSIVE family(id,parent) AS (
 SELECT id,coalesce(json_extract(body,'$.parentId'),json_extract(body,'$.branchOf')) FROM shipments
 WHERE id=? AND json_extract(body,'$.deleted') IS NULL
 UNION SELECT s.id,coalesce(json_extract(s.body,'$.parentId'),json_extract(s.body,'$.branchOf'))
 FROM shipments s JOIN family f ON s.id=f.parent WHERE json_extract(s.body,'$.deleted') IS NULL)
 SELECT id FROM family WHERE parent IS NULL`).bind(shipment).first();
 check(root,'Main project unavailable. Restore the project first.',409);
 return root.id;
}
async function readFile(req,ext){
 const size=Number(req.headers.get('Content-Length'));
 check(size<=limit,'Maximum file size is 15 MiB',413);
 check(req.body,'Choose a file');
 const reader=req.body.getReader(),parts=[];
 let length=0;
 while(true){
  const {done,value}=await reader.read();if(done)break;
  length+=value.length;
  if(length>limit){await reader.cancel();check(false,'Maximum file size is 15 MiB',413)}
  parts.push(value);
 }
 const bytes=new Uint8Array(await new Blob(parts).arrayBuffer());
 const starts=(...prefix)=>prefix.every((n,i)=>bytes[i]===n);
 let valid=ext==='pdf'?starts(37,80,68,70,45):ext==='png'?starts(137,80,78,71,13,10,26,10):
  ['jpg','jpeg'].includes(ext)&&starts(255,216,255);
 if((ext==='docx'||ext==='xlsx')&&starts(80,75,3,4)){
  const text=new TextDecoder().decode(bytes);
  valid=text.includes('[Content_Types].xml')&&text.includes(ext==='docx'?'word/document.xml':'xl/workbook.xml')&&!text.includes('vbaProject.bin');
 }
 check(valid,'Use a PDF, JPEG, PNG, DOCX or XLSX with a matching extension.');
 return bytes;
}
export async function attachments(req,env,actor,shipment,scope,id,action){
 const db=env.DB,owner=await ownerFor(db,shipment,scope);
 await ensure(db);
 const args=[owner,scope],now=new Date().toISOString();
 if(req.method==='GET'&&!id){
  const result=await db.prepare('SELECT id,name,category,ref,bytes,actor,created,archived,changed_by,changed_at FROM outbound_files WHERE owner=? AND scope=? ORDER BY created DESC').bind(...args).all();
  return Response.json(result.results);
 }
 if(id&&action&&req.method==='POST'){
  const flag=action==='archive'?1:0;
  const r=await db.prepare('UPDATE outbound_files SET archived=?,changed_by=?,changed_at=? WHERE owner=? AND scope=? AND id=? AND archived=?').bind(flag,actor,now,...args,id,1-flag).run();
  check(r.meta.changes,'File unavailable or already changed. Refresh the list.',409);
  return Response.json({archived:!!flag});
 }
 check(env.POD,'File storage is unavailable. Check the POD binding.',503);
 if(req.method==='GET'&&id&&!action){
  const row=await db.prepare('SELECT name FROM outbound_files WHERE owner=? AND scope=? AND id=?').bind(...args,id).first();
  check(row,'Document not found',404);
  const file=await env.POD.get(key(owner,id));check(file,'Stored copy unavailable',404);
  const encoded=encodeURIComponent(row.name).replace(/'/g,'%27');
  return new Response(file.body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encoded}});
 }
 check(req.method==='POST'&&!id,'Unsupported document action',405);
 let meta;
 try{meta=JSON.parse(decodeURIComponent(req.headers.get('X-File-Info')||''))}catch{check(false,'Invalid document details')}
 for(const field of ['name','category','ref'])check(typeof meta?.[field]==='string'&&meta[field].length<=(field==='name'?220:120)&&!/[\x00-\x1f\x7f]/.test(meta[field]),'Check document '+field);
 const name=meta.name.trim(),category=meta.category.trim(),ref=meta.ref.trim();
 check(category&&name.includes('.')&&!/[\\/]/.test(name),'Check filename and document type');
 const bytes=await readFile(req,name.split('.').at(-1).toLowerCase());
 const uuid=crypto.randomUUID(),path=key(owner,uuid);
 await env.POD.put(path,bytes);
 try{
  const r=await db.prepare(`INSERT INTO outbound_files(owner,scope,id,name,category,ref,bytes,actor,created)
   SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM shipments WHERE id=? AND json_extract(body,'$.deleted') IS NULL)
   AND EXISTS(SELECT 1 FROM shipments WHERE id=? AND json_extract(body,'$.deleted') IS NULL)`)
   .bind(...args,uuid,name,category,ref,bytes.length,actor,now,owner,shipment).run();
  check(r.meta.changes,'The record was removed during upload.',409);
 }catch(error){await env.POD.delete(path);throw error}
 return Response.json({id:uuid}, {status:201});
}
