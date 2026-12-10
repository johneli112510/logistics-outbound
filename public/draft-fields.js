import {digits} from './currency.js';
export function unitPrice(value){
 const text=String(value??'').trim();
 return /^\d{1,3}(,\d{3})+(\.\d{1,3})?$/.test(text)?text.replaceAll(',',''):text;
}
export function missingFields(s,dispatch=false){
 const fields=[];
 const need=(obj,key,path='')=>{if(!String(obj[key]??'').trim())fields.push(path+key)};
 for(const key of ['orderNo','project','customer','currency','kind'])need(s,key);
 if(dispatch){need(s,'destination');need(s,'dispatch')}
 s.lines.forEach((l,i)=>{
  for(const k of ['ref','description','uom','qty','price'])need(l,k,'lines.'+i+'.');
  if(l.price!==''&&!new RegExp('^\\d{1,8}(\\.\\d{1,'+digits(s.currency)+'})?$').test(unitPrice(l.price)))fields.push('lines.'+i+'.price');
 });
 s.trucks.forEach((t,i)=>{
  const path='trucks.'+i+'.';need(t,'plate',path);if(dispatch)need(t,'driver',path);
  t.loads.forEach((a,j)=>{
   const prefix=path+'loads.'+j+'.';need(a,'qty',prefix);
   if(s.lines[a.line]?.partCount){need(a,'partDescription',prefix);need(a,'percent',prefix)}
  });
 });
 return fields;
}
