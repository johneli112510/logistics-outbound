import {sampleDelivery,sampleBase} from '../public/delivery.js';
import {check} from './model.js';

export async function printRegister(db,s,method,input,sequenceKind,scopeQuery){
 await db.prepare(`CREATE TABLE IF NOT EXISTS print_register (
  kind INTEGER NOT NULL, number TEXT COLLATE NOCASE NOT NULL, shipment TEXT NOT NULL,
  scope TEXT NOT NULL, PRIMARY KEY(kind,number))`).run();
 if(method==='GET'&&sequenceKind){
  const kind=Number(sequenceKind),base=scopeQuery&&sampleDelivery(s,scopeQuery.split(',').map(i=>s.trucks[Number(i)]).filter(Boolean))?sampleBase(s,['','packingNo','invoiceNo','receiptNo'][kind]):s.numberBase||s.orderNo;
  check([1,2,3].includes(kind),'Invalid document type');
  const prefix=base+'.';
  const row=await db.prepare(`SELECT max(CAST(substr(number,?) AS INTEGER)) last
   FROM print_register WHERE kind=? AND substr(number,1,?)=? COLLATE NOCASE
   AND length(substr(number,?)) BETWEEN 1 AND 12 AND substr(number,?) NOT GLOB '*[^0-9]*'`)
   .bind([...prefix].length+1,kind,[...prefix].length,prefix,[...prefix].length+1,[...prefix].length+1).first();
  return Response.json({base,next:Number(row.last||0)+1});
 }
 if(method==='GET'){
  const rows=await db.prepare('SELECT kind,number,scope FROM print_register WHERE shipment=? ORDER BY rowid').bind(s.id).all();
  return Response.json(rows.results);
 }
 const {kind,entries}=input||{};
 check([1,2,3].includes(kind)&&Array.isArray(entries)&&entries.length>0&&entries.length<=s.trucks.length,'Invalid print selection');
 const scopes=new Set(),numbers=new Set();
 for(const {scope,number} of entries){
  check(typeof scope==='string'&&/^\d+(,\d+)*$/.test(scope),'Invalid truck selection');
  const indexes=scope.split(',').map(Number);
  check(indexes.every((i,j)=>i<s.trucks.length&&(!j||i>indexes[j-1])),'Invalid truck selection');
  check(typeof number==='string'&&number.trim()===number&&number.length>0&&number.length<=60&&!/[\x00-\x1f]/.test(number),'Enter a manual document number of 1–60 characters');
  const samples=sampleDelivery(s,indexes.map(i=>s.trucks[i]));
  const prefix=['','SMP-PL-','SMP-CI-','SMP-DR-'][kind];
  const reserved=/^SMP-(CI|PL|DR)-/i.test(number);
  if(samples?!number.toUpperCase().startsWith(prefix):reserved){
   const prior=await db.prepare('SELECT shipment,scope FROM print_register WHERE kind=? AND number=?').bind(kind,number).first();
   check(prior?.shipment===s.id&&prior.scope===scope,samples?'Use a sample document number starting with '+prefix:'This prefix is reserved for sample documents.');
  }
  check(!numbers.has(number.toLowerCase())&&!scopes.has(scope),'Each truck document needs a unique number');
  numbers.add(number.toLowerCase());scopes.add(scope);
 }
 const data=JSON.stringify(entries);
 const result=await db.prepare(`WITH requested AS (
  SELECT json_extract(value,'$.scope') scope,json_extract(value,'$.number') number FROM json_each(?))
  INSERT INTO print_register(kind,number,shipment,scope)
  SELECT ?,number,?,scope FROM requested WHERE NOT EXISTS (
   SELECT 1 FROM requested r JOIN print_register p ON p.kind=? AND p.number=r.number
   WHERE p.shipment<>? OR p.scope<>r.scope)
  ON CONFLICT(kind,number) DO UPDATE SET scope=excluded.scope`).bind(data,kind,s.id,kind,s.id).run();
 check(result.meta.changes===entries.length,'Number already used for another delivery or truck group. Check the manual register.',409);
 return Response.json({saved:true});
}
