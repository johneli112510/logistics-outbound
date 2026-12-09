import {check,draft} from './model.js';
import {remainingLines,truckShipment,combinedShipment} from '../public/delivery.js';
import {artworkURL,artworkFields} from './artwork.js';
import {companyForm,receipt} from '../public/forms.js';

export function numbers(s){
  const suffix=s.delivery>1?'-'+s.delivery:'';
  s.invoiceNo ||= 'CI-'+s.orderNo+suffix;
  s.packingNo ||= 'PL-'+s.orderNo+suffix;
}
// Checked inside the INSERT/UPDATE itself so concurrent requests cannot claim the same reference.
export const freeNumbers=`NOT EXISTS (SELECT 1 FROM shipments
  WHERE id<>? AND (
  coalesce(nullif(json_extract(body,'$.invoiceNo'),''),'CI-'||json_extract(body,'$.orderNo'))=? COLLATE NOCASE OR
  coalesce(nullif(json_extract(body,'$.packingNo'),''),'PL-'||json_extract(body,'$.orderNo'))=? COLLATE NOCASE))`;
export function remember(s,prior={}){
  const sets=Object.fromEntries(['hs','origin','uom','shipper','transportMode','clearingFrom','clearingTo'].map(k=>[k,new Set(prior[k]||[])]));
  const add=(k,v)=>{if(v)sets[k].add(v)};
  add('shipper',s.shipper);add('hs',s.summaryHS);
  for(const l of s.lines)for(const k of ['hs','origin','uom'])add(k,l[k]);
  for(const t of s.trucks)for(const a of t.loads)add('uom',a.packUom);
  for(const k of ['transportMode','clearingFrom','clearingTo']){
    add(k,s[k]);for(const t of s.trucks)add(k,t[k])
  }
  return Object.fromEntries(Object.entries(sets).map(([k,values])=>[k,[...values]]))
}
export async function catalog(db){
  // Select only distinct dropdown values. Include older rows created before catalogs existed.
  const query=`WITH values_used(kind,value) AS (
   SELECT category.key,entry.value FROM shipments,json_each(body,'$.choices') category,json_each(category.value) entry
   UNION SELECT field.key,field.value FROM shipments,json_each(body) field WHERE field.key IN ('transportMode','clearingFrom','clearingTo')
   UNION SELECT field.key,field.value FROM shipments,json_each(body,'$.trucks') truck,json_each(truck.value) field WHERE field.key IN ('transportMode','clearingFrom','clearingTo')
   UNION SELECT 'shipper',json_extract(body,'$.shipper') FROM shipments
   UNION SELECT 'hs',json_extract(body,'$.summaryHS') FROM shipments
   UNION SELECT field.key,field.value FROM shipments,json_each(body,'$.lines') item,json_each(item.value) field WHERE field.key IN ('hs','uom','origin')
   UNION SELECT 'uom',json_extract(load.value,'$.packUom') FROM shipments,json_each(body,'$.trucks') truck,json_each(truck.value,'$.loads') load
  ) SELECT kind,value FROM values_used WHERE value IS NOT NULL AND value<>'' ORDER BY kind,value`;
  const result=await db.prepare(query).all(),combined={};
  for(const {kind,value} of result.results)(combined[kind]??=[]).push(value);
  return combined
}
export function edited(before,input){
  const data=draft(input);check(!data.orderNo.startsWith('@delivery/'),'Reserved order number prefix');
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
export async function insert(db,s,key,now){
  numbers(s);s.choices=remember(s,s.choices);
  const result=await db.prepare('INSERT INTO shipments SELECT ?,?,1,?,? WHERE '+freeNumbers+' ON CONFLICT DO NOTHING')
    .bind(s.id,key,now,JSON.stringify(s),s.id,s.invoiceNo,s.packingNo).run();
  return result.meta.changes===1
}
export async function nextDelivery(db,s,now){
  check(s.stage!=='Draft','Issue or dispatch this delivery before creating its successor',409);
  const key='@delivery/'+s.id;
  const find=()=>db.prepare('SELECT body,revision FROM shipments WHERE order_no=?').bind(key).first();
  const previous=await find();if(previous)return {...JSON.parse(previous.body),revision:previous.revision};
  const next={...s,id:crypto.randomUUID(),parentId:s.id,delivery:(s.delivery||1)+1,stage:'Draft',events:[],lines:remainingLines(s),trucks:[],invoiceNo:'',packingNo:'',dispatch:'',eta:'',issued:'',pieces:'',originals:'',snapshot:null,issuedAt:null,signatureImage:''};
  if(await insert(db,next,key,now))return {...next,revision:1};
  const raced=await find();if(raced)return {...JSON.parse(raced.body),revision:raced.revision};
  // A user may have previously assigned the suggested number to a different delivery.
  next.invoiceNo+='-'+next.id.slice(0,8);next.packingNo+='-'+next.id.slice(0,8);
  check(await insert(db,next,key,now),'Document number conflict',409);return {...next,revision:1}
}
export async function archive(s,env,now,group){
  if(s.snapshot)return;
  check(s.trucks.some(t=>t.loads.length),'Pack at least one item before issuing');
  const key='issued/'+s.id+'/'+crypto.randomUUID()+'.json';
  const copy={...s,stage:'Issued'};
  const bundle=shipment=>{
    return [companyForm(shipment,false,'en'),companyForm(shipment,true,'en'),
      companyForm(shipment,false,'ar'),companyForm(shipment,true,'ar'),
      receipt(shipment,'ar'),receipt(shipment,'en')];
  };
  const bundles=copy.trucks.map((_,i)=>bundle(truckShipment(copy,i)));
  const sheets=bundles.flat(),groups={};
  if(copy.trucks.length>1){
    const all=copy.trucks.map((_,i)=>i);
    if(group!=null)check(Array.isArray(group)&&group.length>=2&&group.every((i,j)=>Number.isInteger(i)&&i>=0&&i<all.length&&(!j||i>group[j-1])),'Invalid consolidation group');
    for(const indexes of [all,...(group?[group]:[])]){
      const key=indexes.join(',');
      if(groups[key]!=null)continue;
      groups[key]=sheets.length;
      sheets.push(...bundle(combinedShipment(copy,indexes)));
    }
  }
  for(const field of artworkFields){
    if(!copy[field])continue;
    const path=artworkURL(copy[field]);check(path&&copy[field].split('/')[1]===field,'Invalid artwork selection');
    const file=await env.POD.get(copy[field]);check(file,'Selected artwork unavailable',400);
    const bytes=new Uint8Array(await new Response(file.body).arrayBuffer());
    let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const type=path.endsWith('.png')?'png':'jpeg';
    for(let i=0;i<sheets.length;i++)sheets[i]=sheets[i].replaceAll('"'+path+'"','"data:image/'+type+';base64,'+btoa(binary)+'"');
  }
  for(const name of ['logo','footer']){
    const path='/company-'+name+'.jpg';
    const image=await env.ASSETS.fetch(new Request('https://assets.local'+path));
    check(image.ok,'Company artwork missing',503);
    const bytes=new Uint8Array(await image.arrayBuffer());
    let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const source='data:image/jpeg;base64,'+btoa(binary);
    for(let i=0;i<sheets.length;i++)sheets[i]=sheets[i].replaceAll(path,source);
  }
  const contents=JSON.stringify(bundles.length===1?sheets:{format:'truck-v1',sheets,groups});
  await env.POD.put(key,new Blob([contents]).stream());
  s.snapshot=key;s.issuedAt=now
}
