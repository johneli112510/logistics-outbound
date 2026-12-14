import {packagingTypes,openings,stackOptions} from '../public/packing.js';
import {digits} from '../public/currency.js';
import {unitPrice} from '../public/draft-fields.js';
import {partProgress,alignSampleNumbers,sampleDelivery,sequenceBase,belongsToBase,truckNumberFields} from '../public/delivery.js';
export function check(ok,message,status=400){if(!ok)throw Object.assign(new Error(message),{status})}
function field(v,max=240){check(typeof v==='string' && v.length<=max,'Invalid or oversized field');return v.trim()}
function required(v,label){const s=field(v);check(s,label+' is required');return s}
function decimal(v,places,max,label){
  const s=String(v);check(new RegExp('^\\d{1,8}(\\.\\d{1,'+places+'})?$').test(s)&&Number(s)<=max,'Invalid '+label);return Number(s)
}
export const headers=['sampleNumberBase','numberBase','orderNo','project','projectCode','manager','customer','shipper','consignee','destination','contact','terms','payment','reverseCharge','dispatch','eta','currency','kind','originals','goods','po','invoiceNo','packingNo','clientNo','orderDate','issued','originText','summaryHS','pieces','vatRate','invoiceLPO','logoImage','footerImage','letterheadImage','stampImage','signatureImage','shipperAr','consigneeAr','destinationAr','customerAr','goodsAr','termsAr','originAr','wordsAr','clearingFrom','clearingTo','transportMode'];
export const lineFields=['ref','hs','origin','description','uom','descriptionAr'];
export const truckFields=['opening','openingNote','invoiceNo','packingNo','receiptNo','pieces','dispatch','plate','driver','phone','type','transportMode','clearingFrom','clearingTo'];
export const packFields=['mapPosition','stackable','pallet','dimensions','netKg','grossKg','drawing','packUom'];
const clean=(o,keys)=>Object.fromEntries(keys.map(k=>[k,field(o?.[k]??'',k==='description'?500:240)]));
function validDate(d){check(!d||/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d),'Invalid date')}
export function draft(input,previous,partial=false){
  const record=(value,label)=>{
   check(value&&typeof value==='object'&&!Array.isArray(value),'Invalid '+label);
  };
  record(input,'shipment');
  const absent=v=>partial&&(v==null||String(v).trim()==='');
  const must=(v,label)=>absent(v)?'':required(v,label);
  const s=clean(input,headers);
  s.orderNo=must(s.orderNo,'Customer order');s.customer=must(s.customer,'Customer');s.project=must(s.project,'Project');
  if(!partial&&previous?.branchType==='Sample'){
   required(s.consignee,'Sample consignee');required(s.destination,'Sample delivery address');
  }
  check(absent(s.kind)||['Local','Export','FOC sample'].includes(s.kind),'Choose a shipment type');
  check(absent(s.currency)||/^[A-Z]{3}$/.test(s.currency),'Use a three-letter currency code');
  for(const d of [s.dispatch,s.eta,s.orderDate,s.issued])validDate(d);
  check(s.sampleNumberBase.length<=50&&s.numberBase.length<=50,'Document number base exceeds 50 characters');
  check(Array.isArray(input.lines)&&input.lines.length<=200,'Maximum 200 order and sample lines');
  if(s.vatRate)decimal(s.vatRate,2,100,'VAT rate');
  s.lines=input.lines.map((o,i)=>{record(o,"order line "+(i+1));const l=clean(o,lineFields);must(l.description,'Description');must(l.ref,'Reference');must(l.uom,'Unit');l.netAmount=field(String(o.netAmount??''));if(l.netAmount)decimal(l.netAmount,digits(s.currency),99999999,'approved line amount');l.qty=absent(o.qty)?'':decimal(o.qty,3,100000,'quantity');check(absent(l.qty)||l.qty>0,'Quantity must be positive');l.price=absent(o.price)?'':decimal(unitPrice(o.price),digits(s.currency),99999999,'unit price');
  if(o.partCount){
   l.partCount=Number(o.partCount);
   check((absent(l.qty)||l.qty===1)&&!o.sample&&Number.isInteger(l.partCount)&&l.partCount>=2&&l.partCount<=10000,'Part delivery requires one ordered unit and at least two whole parts.');
   l.priorParts=previous?.parentId?(previous.lines[i]?.priorParts||0):0;
   l.priorPoints=previous?.parentId?(previous.lines[i]?.priorPoints||0):0;
  }
  if(o.sample===true){l.sample=true;l.foc=o.foc===true;l.declared=String(o.declared??'');if(l.declared)decimal(l.declared,digits(s.currency),1000000,'declared unit value')}
  return l});
  check(Array.isArray(input.trucks)&&input.trucks.length<=25,'Maximum 25 trucks');
  s.trucks=input.trucks.map(o=>{record(o,"truck");const t=clean(o,truckFields);check(!t.opening||openings.includes(t.opening),'Invalid truck opening');if(typeof o.sampleTruck==='boolean')t.sampleTruck=o.sampleTruck;validDate(t.dispatch);must(t.plate,'Vehicle number');check(Array.isArray(o.loads)&&o.loads.length<=400,'Invalid truck loads');t.loads=o.loads.map(a=>{record(a,"truck allocation");const p=clean(a,packFields);check(Number.isInteger(a.line)&&s.lines[a.line],'Select an order line');p.line=a.line;p.qty=absent(a.qty)?'':decimal(a.qty,3,100000,'load quantity');check(absent(p.qty)||p.qty>0,'Load quantity must be positive');
    check(absent(p.qty)||Number.isInteger(p.qty),'Delivery quantity must be a whole number');
    if(s.lines[a.line].partCount){
      check((absent(p.qty)||p.qty===1)&&!a.parts?.length,'Assign each staged part separately with quantity 1.');
      must(a.partDescription,'Part description');
      p.percent=absent(a.percent)?'':decimal(a.percent,2,100,'billing percentage');check(absent(p.percent)||p.percent>0,'Enter a positive billing percentage');
      p.packUom||='Part';
    }
    const parts=a.parts??[];
    check(Array.isArray(parts)&&parts.length<=100,'Use up to 100 additional parts per allocation');
    parts.forEach(part=>record(part,'packing part'));
    p.parts=parts.map(part=>clean(part,['mapPosition','stackable','drawing','pallet','dimensions','netKg','grossKg','partDescription']));
    if(s.lines[a.line].sample){
      [p,...p.parts].forEach((part,i)=>{
       const type=(i?parts[i-1]:a).packageType;
       part.packageType=type|| (part.pallet?'Pallet':'Box');
       check(packagingTypes.includes(part.packageType),'Invalid sample packaging type');
      });
    }
    for(const part of [p,...p.parts])check(!part.stackable||stackOptions.includes(part.stackable),'Invalid stackable option');
    p.partDescription=field(a.partDescription??'');
    for(const part of [p,...p.parts])for(const k of ['netKg','grossKg'])if(part[k])decimal(part[k],3,99999999,'weight in kg');
    return p});return t});
  check(new Set(s.trucks.filter(t=>t.plate).map(t=>t.plate.toUpperCase())).size===s.trucks.filter(t=>t.plate).length,'Duplicate vehicle number');
  const used=allocations(s);s.lines.forEach((l,i)=>{
    if(!l.partCount){check(absent(l.qty)||used[i]<=Math.round(l.qty*1000),'Over-allocation for '+l.ref);return}
    const p=partProgress(s,i),count=l.priorParts+p.count,points=l.priorPoints+p.points;
    check(count<=l.partCount&&points<=10000,'Part count or billing exceeds the order for '+l.ref);
    check((partial&&s.trucks.some(t=>t.loads.some(a=>a.line===i&&absent(a.percent))))||(count===l.partCount)===(points===10000),'Final part and 100% billing must coincide for '+l.ref);
  });
  alignSampleNumbers({...s,sequenceStarts:previous?.sequenceStarts,sampleStarts:previous?.sampleStarts,sampleStartBase:previous?.sampleStartBase},false);
  for(const [field,name] of Object.entries({invoiceNo:'invoice',packingNo:'packing list',receiptNo:'delivery receipt'})){
   const used=new Map();
   s.trucks.forEach((t,i)=>{
    const key=t[field].trim().toUpperCase();
    if(!key)return;
    check(!used.has(key),'Duplicate '+name+' number '+t[field]+'. Check vehicles '+used.get(key)+' and '+(t.plate||'#'+(i+1))+'.');
    used.set(key,t.plate||'#'+(i+1));
   });
  }
  if(!partial&&previous?.stage!=='Issued'){
   const base=sequenceBase(s);
   check(!s.sampleNumberBase||s.sampleNumberBase.toLowerCase()!==base?.toLowerCase(),'Use a different document number base for samples');
   for(const t of s.trucks){
    const samples=sampleDelivery(s,[t]);
    if(samples&&t.loads.length)required(s.sampleNumberBase,'Sample document number base');
    for(const key of truckNumberFields)check(!belongsToBase(t[key],samples?base:s.sampleNumberBase),'Use separate order and sample numbering');
   }
  }
  return s
}
function allocations(s){const used=s.lines.map(()=>0);for(const t of s.trucks)for(const a of t.loads)used[a.line]+=Math.round(a.qty*1000);return used}
export function dispatch(s){check(['Draft','Issued'].includes(s.stage),'Shipment has already dispatched',409);const used=allocations(s);check(s.trucks.length&&s.trucks.every(t=>t.driver&&t.loads.length)&&s.dispatch&&s.destination,'Set dispatch date, destination, driver and loads for each truck');check(used.some(n=>n>0),'Pack at least one item before dispatch');s.stage='In transit';s.trucks.forEach(t=>t.status='Dispatched')}
export function updateTruck(s,index,status,note,pod,actor){
  const t=s.trucks[index];check(s.stage==='In transit'&&t&&t.status!=='Delivered','Truck is unavailable for updates',409);
  check(['In transit','At border','Detained','Offloading','Delivered'].includes(status),'Invalid status');
  check(!pod||status==='Delivered','Attach proof when marking delivered');check(status!=='Delivered'||pod,'Attach proof of delivery');
  t.status=status;s.events.push({at:new Date().toISOString(),actor,plate:t.plate,status,note:field(note,1000)});
  if(pod)t.pod=pod;if(s.trucks.every(t=>t.status==='Delivered'))s.stage='Delivered'
}
