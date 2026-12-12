import {sampleDelivery,sequenceBase,belongsToBase,truckNumberFields} from './delivery.js';
import {digits} from './currency.js';
export function unitPrice(value){
 const text=String(value??'').trim();
 return /^\d{1,3}(,\d{3})+(\.\d{1,3})?$/.test(text)?text.replaceAll(',',''):text;
}
export function missingFields(s,dispatch=false){
 const fields=[];
 const need=(obj,key,path='')=>{if(!String(obj[key]??'').trim())fields.push(path+key)};
 for(const key of ['orderNo','project','customer','currency','kind'])need(s,key);
 if(s.branchType==='Sample'){need(s,'consignee');need(s,'destination')}
 if(dispatch){need(s,'destination');need(s,'dispatch')}
 s.lines.forEach((l,i)=>{
  for(const k of ['ref','description','uom','qty','price'])need(l,k,'lines.'+i+'.');
  if(l.price!==''&&!new RegExp('^\\d{1,8}(\\.\\d{1,'+digits(s.currency)+'})?$').test(unitPrice(l.price)))fields.push('lines.'+i+'.price');
 });
 const base=sequenceBase(s),sampleBase=s.sampleNumberBase?.trim();
 if(sampleBase&&sampleBase.toLowerCase()===base?.toLowerCase())fields.push('sampleNumberBase');
 s.trucks.forEach((t,i)=>{
  const sample=sampleDelivery(s,[t]);
  if(sample&&t.loads.length&&!sampleBase)fields.push('sampleNumberBase');
  for(const key of truckNumberFields)if(belongsToBase(t[key],sample?base:sampleBase))fields.push('trucks.'+i+'.'+key);
  const path='trucks.'+i+'.';need(t,'plate',path);if(dispatch)need(t,'driver',path);
  t.loads.forEach((a,j)=>{
   const prefix=path+'loads.'+j+'.';need(a,'qty',prefix);
   if(s.lines[a.line]?.partCount){need(a,'partDescription',prefix);need(a,'percent',prefix)}
  });
 });
 return fields;
}
