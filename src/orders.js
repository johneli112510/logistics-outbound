import {projectGuard,guardArgs} from './projects.js';
import {shippingChoices,itemChoices} from '../public/saved-fields.js';
import {check,draft} from './model.js';
import {remainingLines,sequenceBase,nextTruckNumber,truckNumberFields} from '../public/delivery.js';
import {artworkURL,artworkFields} from './artwork.js';


export function numbers(s){
  if(!s.orderNo)return;
  const suffix=(s.branchOf?'-'+s.branchRef:'')+(s.delivery>1?'-'+s.delivery:'');
  s.invoiceNo ||= 'CI-'+s.orderNo+suffix;
  s.packingNo ||= 'PL-'+s.orderNo+suffix;
}
// Checked inside the INSERT/UPDATE itself so concurrent requests cannot claim the same reference.
export const freeNumbers=`NOT EXISTS (SELECT 1 FROM shipments
  WHERE id<>? AND json_extract(body,'$.deleted') IS NULL AND (
  coalesce(nullif(json_extract(body,'$.invoiceNo'),''),'CI-'||json_extract(body,'$.orderNo'))=? COLLATE NOCASE OR
  coalesce(nullif(json_extract(body,'$.packingNo'),''),'PL-'||json_extract(body,'$.orderNo'))=? COLLATE NOCASE))`;
export function remember(s,prior={}){
  const sets=Object.fromEntries([...shippingChoices,...itemChoices,'hs','origin','uom','shipper','transportMode','clearingFrom','clearingTo'].map(k=>[k,new Set(prior[k]||[])]));
  const add=(k,v)=>{if(v)sets[k].add(v)};
  for(const key of shippingChoices)add(key,s[key]);
  add('shipper',s.shipper);add('hs',s.summaryHS);
  for(const l of s.lines)for(const k of ['hs','origin','uom',...itemChoices])add(k,l[k]);
  for(const t of s.trucks)for(const a of t.loads)add('uom',a.packUom);
  for(const k of ['transportMode','clearingFrom','clearingTo']){
    add(k,s[k]);for(const t of s.trucks)add(k,t[k])
  }
  return Object.fromEntries(Object.entries(sets).map(([k,values])=>[k,[...values]]))
}
export async function catalog(db){
  const values=new Map();
  let after='';
  while(true){
    const {results}=await db.prepare("SELECT id,body FROM shipments WHERE id>? ORDER BY id LIMIT 25").bind(after).all();
    for(const row of results){
      const data=JSON.parse(row.body);
      const groups=remember({...data,lines:data.lines||[],trucks:data.trucks||[]},data.choices);
      for(const [key,items] of Object.entries(groups)){
        if(!Array.isArray(items))continue;
        if(!values.has(key))values.set(key,new Set());
        for(const item of items)if(typeof item==='string'&&item)values.get(key).add(item);
      }
      after=row.id;
    }
    if(results.length<25)break;
  }
  return Object.fromEntries([...values].map(([key,items])=>[key,[...items].sort()]));

}
export function edited(before,input){
  const data=draft(input,before,true);check(!data.orderNo.startsWith('@delivery/'),'Reserved order number prefix');
  if(before.branchOf||before.parentId)check(data.orderNo===before.orderNo&&data.projectCode===before.projectCode,'Project and order references are inherited.');
  if(before.branchType==='Sample')check(data.lines.every(l=>l.sample),'Use sample lines only for a separate sample delivery.');
  if(before.parentId){
    const original=before.lines.filter(l=>!l.sample),incoming=data.lines.filter(l=>!l.sample);
    check(data.orderNo===before.orderNo&&data.currency===before.currency&&original.length===incoming.length,'This delivery inherits its order lines and currency');
    for(let i=0;i<original.length;i++){
      const old=original[i],copy=data.lines[i];check(copy&&!copy.sample&&Object.keys(old).every(k=>k==='orderedQty'||old[k]===copy[k]),'Inherited order lines are read-only');
      copy.orderedQty=old.orderedQty;
    }
  }
  const s={...before,...data};numbers(s);s.choices=remember(s,remember(before,before.choices));return s
}
export async function insert(db,s,key,now,rootRevision=null){
  numbers(s);s.choices=remember(s,s.choices);
  const parent=s.parentId||s.branchOf||null;
  const result=await db.prepare(`INSERT INTO shipments SELECT ?,?,1,?,? WHERE ${freeNumbers} AND ${projectGuard}
    AND (? IS NULL OR EXISTS(SELECT 1 FROM shipments WHERE id=? AND json_extract(body,'$.deleted') IS NULL AND (? IS NULL OR revision=?)))
    ON CONFLICT DO NOTHING`)
    .bind(s.id,key,now,JSON.stringify(s),s.id,s.invoiceNo||null,s.packingNo||null,...guardArgs(s),parent,parent,rootRevision,rootRevision).run();
  return result.meta.changes===1
}
// A later partial (even a restorable one) inherits the exact outstanding BOQ.
export async function protectBalance(db,before,after){
  if(!before.events?.some(e=>e.status==='Returned to draft'))return;
  const child=await db.prepare("SELECT id FROM shipments WHERE json_extract(body,'$.parentId')=? LIMIT 1").bind(before.id).first();
  if(!child)return;
  const carry=s=>JSON.stringify([s.orderNo,s.projectCode,s.currency,remainingLines(s).map(l=>Object.entries(l).sort(([a],[b])=>a.localeCompare(b)))]);
  check(carry(before)===carry(after),'A later delivery uses this balance. Keep the inherited order lines, currency and remaining amounts unchanged. Check the Recycle Bin for later deliveries too.',409);
}
export async function nextDelivery(db,s,now,actor,parentRevision){
  check(s.stage!=='Draft','Issue or dispatch this delivery before creating its successor',409);
  const key='@delivery/'+s.id;
  const find=()=>db.prepare('SELECT body,revision FROM shipments WHERE order_no=?').bind(key).first();
  const previous=await find();if(previous)return {...JSON.parse(previous.body),revision:previous.revision};
  const next={...s,createdBy:actor,id:crypto.randomUUID(),parentId:s.id,delivery:(s.delivery||1)+1,stage:'Draft',events:[],lines:remainingLines(s),trucks:[],invoiceNo:'',packingNo:'',dispatch:'',eta:'',issued:'',pieces:'',originals:'',snapshot:null,issuedAt:null,signatureImage:''};
  check(next.lines.length,'No outstanding order quantities. For samples or additional work, create a linked draft under Project monitoring.',409);
  next.numberBase=sequenceBase(s);
  next.sequenceStarts=Object.fromEntries(truckNumberFields.map(key=>[key,Number(nextTruckNumber(s,key,s.trucks.length,false).split('.').at(-1))-1]));
  next.sampleStartBase=s.sampleNumberBase||'';
  next.sampleStarts=Object.fromEntries(truckNumberFields.map(key=>[key,Math.max(0,Number(nextTruckNumber(s,key,s.trucks.length,true).split('.').at(-1))-1)]));
  if(await insert(db,next,key,now,parentRevision))return {...next,revision:1};
  const raced=await find();if(raced)return {...JSON.parse(raced.body),revision:raced.revision};
  // A user may have previously assigned the suggested number to a different delivery.
  next.invoiceNo+='-'+next.id.slice(0,8);next.packingNo+='-'+next.id.slice(0,8);
  check(await insert(db,next,key,now,parentRevision),'Document number conflict',409);return {...next,revision:1}
}
export async function archive(s,env,now,group){
  if(s.snapshot)return;
  check(s.trucks.some(t=>t.loads.length),'Pack at least one item before issuing');
  check(env.POD,'The Worker is missing its POD bucket binding.',503);
  const key='issued/'+s.id+'/'+crypto.randomUUID()+'.v1.bin';
  const all=s.trucks.map((_,i)=>i);
  if(group!=null)check(Array.isArray(group)&&group.length>=2&&group.every((i,j)=>Number.isInteger(i)&&i>=0&&i<all.length&&(!j||i>group[j-1])),'Invalid consolidation group');
  const groups=all.length>1?[all]:[];
  if(group&&group.length!==all.length)groups.push(group);
  // Freeze issue-time values and original artwork once. No account metadata in the print payload.
  const {events,choices,createdBy,manager,id,revision,snapshot,...shipment}=s;
  shipment.stage='Issued';
  const images=[],files=[];
  for(const field of artworkFields){
   const selected=s[field];
   if(!selected&&field!=='letterheadImage')continue;
   const path=selected?artworkURL(selected):'/smme-letterhead.png';
   check(path&&(!selected||selected.split('/')[1]===field),'Invalid artwork selection');
   const file=selected?await env.POD.get(selected):await env.ASSETS.fetch(new Request('https://assets.local'+path));
   check(file&&file.ok!==false,'Company artwork unavailable. Check the selected letterhead, stamp and signature.',503);
   const bytes=await new Response(file.body).arrayBuffer();
   images.push({path,type:path.endsWith('.png')?'image/png':'image/jpeg',size:bytes.byteLength});
   files.push(bytes);
  }
  const header=new TextEncoder().encode(JSON.stringify({format:'issued-v1',shipment,groups,images}));
  const size=new Uint8Array(4);
  new DataView(size.buffer).setUint32(0,header.length);
  await env.POD.put(key,new Blob([size,header,...files]));
  s.snapshot=key;s.issuedAt=now
}
