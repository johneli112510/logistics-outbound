import {ensureRegister,freeNumbers,numberArgs,activeNumbers} from './integrity.js';
import {sampleDelivery,sampleBase,belongsToBase,sequenceBase} from '../public/delivery.js';
import {check} from './model.js';

export async function printRegister(db,s,method,input,sequenceKind,scopeQuery,revision){
 await ensureRegister(db);
 if(method==='GET'&&sequenceKind){
  const kind=Number(sequenceKind),base=scopeQuery&&sampleDelivery(s,scopeQuery.split(',').map(i=>s.trucks[Number(i)]).filter(Boolean))?sampleBase(s):sequenceBase(s);
  check([1,2,3].includes(kind),'Invalid document type');
  const prefix=base+'.';
  const row=await db.prepare(`SELECT max(CAST(substr(number,?) AS INTEGER)) last
   FROM (SELECT kind,number FROM print_register UNION ALL SELECT kind,number FROM (${activeNumbers}) WHERE owner<>?) WHERE kind=? AND substr(number,1,?)=? COLLATE NOCASE
   AND length(substr(number,?)) BETWEEN 1 AND 12 AND substr(number,?) NOT GLOB '*[^0-9]*'`)
   .bind([...prefix].length+1,scopeQuery?.includes(',')?'':s.id,kind,[...prefix].length,prefix,[...prefix].length+1,[...prefix].length+1).first();
  return Response.json({base,next:Number(row.last||0)+1});
 }
 if(method==='GET'){
  const rows=await db.prepare('SELECT kind,number,scope FROM print_register WHERE shipment=? ORDER BY rowid').bind(s.id).all();
  return Response.json(rows.results);
 }
 const {kind,entries}=input||{};
 check([1,2,3].includes(kind)&&Array.isArray(entries)&&entries.length>0&&entries.length<=s.trucks.length,'Invalid print selection');
 const seen=new Set(),numbers=new Set();
 for(const entry of entries){
  check(entry&&typeof entry==='object'&&!Array.isArray(entry),'Invalid print entry');
  const {scope,number}=entry;
  check(typeof scope==='string'&&/^\d+(,\d+)*$/.test(scope),'Invalid truck selection');
  const indexes=scope.split(',').map(Number);
  check(indexes.join(',')===scope&&!indexes.some(i=>seen.has(i)),'Select each truck once.');
  indexes.forEach(i=>seen.add(i));
  check(indexes.every((i,j)=>i<s.trucks.length&&(!j||i>indexes[j-1])),'Invalid truck selection');
  check(typeof number==='string'&&number.trim()===number&&number.length>0&&number.length<=60&&!/[\x00-\x1f]/.test(number),'Enter a manual document number of 1–60 characters');
  const samples=sampleDelivery(s,indexes.map(i=>s.trucks[i]));
  if(belongsToBase(number,samples?sequenceBase(s):sampleBase(s))){
   const prior=await db.prepare('SELECT shipment,scope FROM print_register WHERE kind=? AND number=?').bind(kind,number).first();
   check(prior?.shipment===s.id&&prior.scope===scope,'Use separate order and sample numbering');
  }
  check(!numbers.has(number.toLowerCase()),'Each truck document needs a unique number');
  numbers.add(number.toLowerCase());
 }
 const data=JSON.stringify(entries);
 const result=await db.prepare(`WITH requested AS (
  SELECT json_extract(value,'$.scope') scope,json_extract(value,'$.number') number FROM json_each(?))
  INSERT INTO print_register(kind,number,shipment,scope)
  SELECT ?,number,?,scope FROM requested WHERE ${freeNumbers}
   AND EXISTS(SELECT 1 FROM shipments WHERE id=? AND revision=? AND json_extract(body,'$.deleted') IS NULL)
  ON CONFLICT(kind,number) DO UPDATE SET scope=excluded.scope`).bind(data,kind,s.id,...numberArgs(s,entries.map(e=>({...e,kind}))),s.id,revision).run();
 check(result.meta.changes===entries.length,'Number already used or shipment changed. Check the truck selection and reload the delivery.',409);
 return Response.json({saved:true});
}
