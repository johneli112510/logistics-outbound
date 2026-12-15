import {fields} from '../public/tracker-fields.js';
import {check} from './model.js';
export async function tracker(req,db,read){
 await db.prepare('CREATE TABLE IF NOT EXISTS inbound_import_tracker (id TEXT PRIMARY KEY, body TEXT NOT NULL, revision INTEGER NOT NULL)').run();
 if(req.method==='GET'){
  const {results}=await db.prepare('SELECT id,body,revision FROM inbound_import_tracker ORDER BY id').all();
  return Response.json(results.map(({id,body,revision})=>({...JSON.parse(body),id,revision})));
 }
 check(req.method==='POST','Unsupported tracker operation',405);
 const rows=(await read(req))?.rows;
 check(Array.isArray(rows)&&rows.length>0&&rows.length<=40,'Send 1–40 tracker rows');
 const entries=rows.map(row=>{
  check(row&&typeof row==='object'&&!Array.isArray(row),'Invalid tracker record');
  check(row.revision==null||(Number.isSafeInteger(row.revision)&&row.revision>=0&&(!row.revision||row.id)),'Invalid revision');
  const id=row.id||crypto.randomUUID();
  check(typeof id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(id),'Invalid tracker ID');
  const data=Object.fromEntries(fields.map(([key,label,type])=>{
   const v=row[key]??'';
   check(typeof v==='string'&&v.length<=3000,'Invalid '+key);
   if(v.trim()&&type==='date')check(/^\d{4}-\d{2}-\d{2}$/.test(v.trim())&&Number.isFinite(Date.parse(v.trim()))&&new Date(v.trim()).toISOString().startsWith(v.trim()),'Check '+label);
   if(v.trim()&&type==='number')check(/^\d+(\.\d+)?$/.test(v.trim())&&Number.isFinite(Number(v)),'Check '+label);
   return [key,v.trim()];
  }));
  check(data.po||data.supplier||data.item,'Enter a PO, supplier or item reference');
  return {id,body:JSON.stringify(data),revision:row.revision||0};
 });
 if(entries.length===1&&entries[0].revision){
  const entry=entries[0];
  const saved=await db.prepare('UPDATE inbound_import_tracker SET body=?, revision=revision+1 WHERE id=? AND revision=?').bind(entry.body,entry.id,entry.revision).run();
  check(saved.meta.changes,'Tracker entry changed. Reload before editing.',409);
  return Response.json({added:0,updated:1});
 }
 check(entries.every(r=>!r.revision),"Edit one tracker record at a time");
 const saved=await db.prepare("INSERT INTO inbound_import_tracker SELECT json_extract(value,'$.id'),json_extract(value,'$.body'),1 FROM json_each(?) WHERE true ON CONFLICT(id) DO NOTHING").bind(JSON.stringify(entries)).run();
 return Response.json({added:saved.meta.changes});
}
