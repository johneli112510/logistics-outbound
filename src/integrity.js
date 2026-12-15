// Develop by eligioardales.app
import {check} from './model.js';
export async function ensureRegister(db){
 await db.prepare(`CREATE TABLE IF NOT EXISTS print_register (
  kind INTEGER NOT NULL, number TEXT COLLATE NOCASE NOT NULL, shipment TEXT NOT NULL,
  scope TEXT NOT NULL, PRIMARY KEY(kind,number))`).run();
}
const fields=['packingNo','invoiceNo','receiptNo'];
// A legacy header belongs to the complete truck set. The single-truck case is scope 0.
export function claims(s){
 const rows=[];
 function add(obj,scope){
  fields.forEach((field,i)=>{
   const number=obj[field]?.trim();
   if(number)rows.push({kind:i+1,number,scope});
  });
 }
 add(s,(s.trucks||[]).map((_,i)=>i).join(',')||'header');
 s.trucks?.forEach((t,i)=>add(t,String(i)));
 return rows;
}
// Keep the decision in the same SQLite statement as the write, including restores.
// Only compare incoming references, so unrelated legacy conflicts do not block all edits.
export const activeNumbers=`SELECT s.id owner,k.value kind,
 trim(json_extract(s.body,'$.'||k.key)) number
 FROM shipments s,json_each('{"packingNo":1,"invoiceNo":2,"receiptNo":3}') k
 WHERE json_extract(s.body,'$.deleted') IS NULL
 UNION ALL SELECT s.id,k.value,trim(json_extract(t.value,'$.'||k.key))
 FROM shipments s,json_each(s.body,'$.trucks') t,
 json_each('{"packingNo":1,"invoiceNo":2,"receiptNo":3}') k
 WHERE json_extract(s.body,'$.deleted') IS NULL`;
export const freeNumbers=`NOT EXISTS (
 WITH candidate AS MATERIALIZED (SELECT json_extract(value,'$.kind') kind,json_extract(value,'$.number') number,
 json_extract(value,'$.scope') scope FROM json_each(?)), existing AS MATERIALIZED (${activeNumbers})
 SELECT 1 FROM candidate a JOIN candidate b ON a.kind=b.kind AND a.number=b.number COLLATE NOCASE AND a.scope<>b.scope
 UNION ALL SELECT 1 FROM candidate c JOIN existing x ON x.kind=c.kind AND x.number=c.number COLLATE NOCASE WHERE x.owner<>?
 UNION ALL SELECT 1 FROM candidate c JOIN print_register p ON p.kind=c.kind AND p.number=c.number COLLATE NOCASE
 WHERE p.shipment<>? OR p.scope<>c.scope)`;
export const numberArgs=(s,extra=[])=>[JSON.stringify([...claims(s),...extra]),s.id,s.id];
// Legacy records get deterministic keys when opened. New trucks get server-generated keys.
export function hydrate(s){
 s.trucks?.forEach((t,i)=>{t.truckKey ||= s.id+'-'+i});
}
export function assignKeys(s,old,input){
 const known=new Set(old?.trucks.map(t=>t.truckKey));
 s.trucks.forEach((t,i)=>{
  const key=input?.trucks[i].truckKey;
  if(key)check(known.delete(key),'Truck identity changed. Reload this delivery.',409);
  t.truckKey=key||crypto.randomUUID();
 });
}
export const pinnedScopes=`NOT EXISTS (SELECT 1 FROM print_register p,json_each(?) moved
 WHERE p.shipment=? AND instr(','||p.scope||',',','||moved.value||',')>0)`;
export function pinArgs(before,after){
 const moved=before.trucks.flatMap((t,i)=>t.truckKey===after.trucks[i]?.truckKey?[]:[i]);
 return [JSON.stringify(moved),after.id];
}
