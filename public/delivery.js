import {packageSummary} from './packing.js';
import {minor,factor,fixed,digits} from './currency.js';
// Quantities are recorded in thousandths, money in hundredths.
export const units=n=>Math.round(Number(n)*1000);
export const cents=n=>Math.round(Number(n)*100);
export function allocated(s) {
  const totals=s.lines.map(()=>0);
  for(const t of s.trucks)for(const a of t.loads)totals[a.line]+=units(a.qty);
  return totals;
}
function roundedRatio(value,numerator,denominator){
  return Number((2n*BigInt(value)*BigInt(numerator)+BigInt(denominator))/(2n*BigInt(denominator)));
}
export function lineValue(l,q,currency){
  if(!q||l.foc)return 0;
  return l.netAmount!==''&&l.netAmount!=null
    ?roundedRatio(minor(l.netAmount,currency),q,units(l.qty))
    :roundedRatio(minor(l.price,currency),q,1000);
}
export function partProgress(s,i){
 const loads=s.trucks.flatMap(t=>t.loads.filter(a=>a.line===i));
 return {count:loads.length,points:loads.reduce((sum,a)=>sum+Math.round(Number(a.percent||0)*100),0)};
}
export function partValue(line,points,currency){
 return roundedRatio(lineValue(line,1000,currency),points,10000);
}
// Round cumulative percentages once, then allocate the difference to each physical part.
function pricedTrucks(s){
 const progress=s.lines.map(l=>Number(l.priorPoints||0));
 return s.trucks.map(t=>({...t,loads:t.loads.map(a=>{
  const l=s.lines[a.line];
  if(!l?.partCount)return a;
  const before=progress[a.line];progress[a.line]+=Math.round(Number(a.percent||0)*100);
  return {...a,stageAmount:a.stageAmount??(partValue(l,progress[a.line],s.currency)-partValue(l,before,s.currency))};
 })}));
}
export function invoiceItems(s){
  const amounts=allocated(s);
  const trucks=pricedTrucks(s);
  return s.lines.flatMap((l,i)=>l.partCount?trucks.flatMap(t=>t.loads.filter(a=>a.line===i).map(a=>({...l,
    description:l.description+' · '+a.partDescription+' ('+a.percent+'%)',qty:1,uom:a.packUom||'Part',
    price:a.stageAmount/factor(s.currency),amount:a.stageAmount}))):amounts[i]>0?[{...l,qty:amounts[i]/1000,amount:lineValue(l,amounts[i],s.currency)}]:[]);
}
export function remainingLines(s){
  const amounts=allocated(s);
  return s.lines.flatMap((l,i)=>{
    if(l.partCount){
      const p=partProgress(s,i),priorParts=(l.priorParts||0)+p.count;
      return priorParts>=l.partCount?[]:[{...l,priorParts,priorPoints:(l.priorPoints||0)+p.points}];
    }
    const remaining=units(l.qty)-amounts[i];
    if(l.sample||remaining<=0)return [];
    const next={...l,orderedQty:l.orderedQty??l.qty,qty:remaining/1000};
    if(l.netAmount!==''&&l.netAmount!=null)next.netAmount=fixed(minor(l.netAmount,s.currency)-lineValue(l,amounts[i],s.currency),s.currency);
    return [next];
  })
}
const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function words(n){
  if(n<20)return small[n];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?'-'+small[n%10]:'');
  for(const [v,name] of [[1e12,'trillion'],[1e9,'billion'],[1e6,'million'],[1000,'thousand'],[100,'hundred']])
    if(n>=v)return words(Math.floor(n/v))+' '+name+(n%v?' '+words(n%v):'');
}
export function amountWords(amount,currency){
  if(!Number.isSafeInteger(amount)||amount<0)throw Error('The invoice total exceeds the supported range.');
  const whole=Math.floor(amount/factor(currency)),fraction=amount%factor(currency);
  const names={BHD:['Bahraini dinar','Bahraini dinars','fil','fils'],KWD:['Kuwaiti dinar','Kuwaiti dinars','fil','fils'],OMR:['Omani rial','Omani rials','baisa','baisa'],SAR:['Saudi riyal','Saudi riyals','halala','halalas'],QAR:['Qatari riyal','Qatari riyals','dirham','dirhams'],AED:['UAE dirham','UAE dirhams','fil','fils'],USD:['US dollar','US dollars','cent','cents'],EUR:['euro','euros','cent','cents'],GBP:['pound sterling','pounds sterling','penny','pence']};
  const unit=names[currency];
  const result=unit?words(whole)+' '+unit[whole===1?0:1]+(fraction?' and '+words(fraction)+' '+unit[fraction===1?2:3]:''):words(whole)+' '+currency+' and '+String(fraction).padStart(digits(currency),'0')+'/'+factor(currency);
  return result[0].toUpperCase()+result.slice(1)+' only';
}

export const truckNumberFields=['invoiceNo','packingNo','receiptNo'];
export function sequenceBase(s){
 return s.numberBase||(s.invoiceNo&&!s.invoiceNo.startsWith('CI-')?s.invoiceNo.replace(/\.\d+$/,''):'')||s.orderNo;
}
export function sampleDelivery(s,trucks){
 const loads=trucks.flatMap(t=>t.loads);
 if(!loads.length&&trucks.length&&trucks.every(t=>typeof t.sampleTruck==='boolean'))return trucks.every(t=>t.sampleTruck);
 return loads.length?loads.every(a=>s.lines[a.line]?.sample===true):s.kind==='FOC sample'||(s.lines.length>0&&s.lines.every(l=>l.sample));
}
// Display counters are per delivery. Keep the stored index for forms, print scopes and proofs.
export function truckRoster(s){
 let main=0,sample=0;
 return s.trucks.map((truck,index)=>{
  const isSample=sampleDelivery(s,[truck]);
  const number=isSample?++sample:++main;
  return {truck,index,isSample,number,label:(isSample?'Sample':'Main')+' Truck '+number};
 });
}
export function sampleBase(s){return s.sampleNumberBase?.trim()||''}
export function belongsToBase(value,base){
 if(!base)return false;
 const n=(value||'').toUpperCase(),b=base.toUpperCase();
 return n===b||n.startsWith(b+'.')&&/^\d+$/.test(n.slice(b.length+1));
}
export function nextTruckNumber(s,key,end=s.trucks.length,samples=sampleDelivery(s,s.trucks.slice(end,end+1))){
 const base=samples?sampleBase(s,key):sequenceBase(s);
 if(!base)return '';
 let last=samples&&s.sampleStartBase!==base?0:Number((samples?s.sampleStarts:s.sequenceStarts)?.[key]||0);
 for(const t of s.trucks.slice(0,end)){
  if(sampleDelivery(s,[t])!==samples)continue;
  const value=t[key]||'',suffix=value.slice(base.length+1);
  if(value.toUpperCase().startsWith(base.toUpperCase()+'.')&&/^\d{1,12}$/.test(suffix))last=Math.max(last,Number(suffix));
 }
 return base+'.'+String(last+1).padStart(2,'0');
}
const priorScope=new WeakMap();
export function alignSampleNumbers(s,fillOrder=true){
 s.trucks.forEach((t,i)=>{
  const samples=sampleDelivery(s,[t]);
  const changed=priorScope.has(t)&&priorScope.get(t)!==samples;
  priorScope.set(t,samples);
  for(const key of truckNumberFields){
   const legacy=samples&&/^SMP-(CI|PL|DR)-/i.test(t[key]||'')&&!belongsToBase(t[key],sampleBase(s));
   if(changed||legacy||(!t[key]&&(samples||fillOrder))){
    let candidate=nextTruckNumber(s,key,i,samples);
    if(candidate&&s.trucks.slice(i+1).some(other=>sampleDelivery(s,[other])===samples&&other[key]?.toUpperCase()===candidate.toUpperCase())){
     candidate=nextTruckNumber({...s,trucks:s.trucks.filter(other=>other!==t)},key,s.trucks.length-1,samples);
    }
    t[key]=candidate;
   }
  }
 });
}
// Keep order-line indexes intact because loads refer to them by position.
export function truckShipment(s,index){
  const truck=pricedTrucks(s)[index];
  const dispatch=truck.dispatch||s.dispatch;
  if(dispatch)s={...s,issued:dispatch,dispatch};
  if(s.trucks.length===1)return {...s,invoiceNo:truck.invoiceNo||s.invoiceNo,packingNo:truck.packingNo||s.packingNo,
    receiptNo:truck.receiptNo||'',pieces:truck.pieces||s.pieces};
  const before=allocated({...s,trucks:s.trucks.slice(0,index)});
  const packed=allocated({...s,trucks:[truck]});
  const lines=s.lines.map((line,i)=>{
    if(!packed[i]||line.partCount)return line;
    const amount=lineValue(line,before[i]+packed[i],s.currency)-lineValue(line,before[i],s.currency);
    return {...line,qty:packed[i]/1000,netAmount:fixed(amount,s.currency)};
  });
  const deliverySuffix=s.delivery>1?'-'+s.delivery:'';
  const suffix='-T'+String(index+1).padStart(2,'0');
  const number=(base,prefix)=>(base||prefix+s.orderNo+deliverySuffix)+suffix;
  const codes=lines.filter((_,i)=>packed[i]).map(line=>line.hs).filter(Boolean);
  return {...s,lines,trucks:[truck],pieces:truck.pieces||'',receiptNo:truck.receiptNo||'',wordsAr:'',summaryHS:[...new Set(codes)].join(', '),
    invoiceNo:truck.invoiceNo||number(s.invoiceNo,'CI-'),packingNo:truck.packingNo||number(s.packingNo,'PL-')};
}

export function combinedShipment(s,indexes){
  const priced=pricedTrucks(s);
  const trucks=indexes.map(i=>priced[i]);
  const all=trucks.length===s.trucks.length;
  const scoped={...s,trucks,consolidated:true};
  const dates=[...new Set(trucks.map(t=>t.dispatch||s.dispatch||s.issued))];
  if(dates.length===1&&dates[0])scoped.issued=dates[0];
  const sums=allocated(scoped);
  const selected=new Set(indexes);
  const before=s.lines.map(()=>0),amounts=s.lines.map(()=>0);
  s.trucks.forEach((truck,i)=>{
    const quantities=allocated({...s,trucks:[truck]});
    quantities.forEach((qty,j)=>{
      if(qty&&selected.has(i))amounts[j]+=lineValue(s.lines[j],before[j]+qty,s.currency)-lineValue(s.lines[j],before[j],s.currency);
      before[j]+=qty;
    });
  });
  scoped.lines=s.lines.map((line,j)=>sums[j]&&!line.partCount?{...line,qty:sums[j]/1000,netAmount:fixed(amounts[j],s.currency)}:line);
  for(const field of ['transportMode','clearingFrom','clearingTo']){
    scoped[field]=[...new Set(trucks.map(t=>t[field]||s[field]).filter(Boolean))].join(' / ');
  }
  const suffix=all?'':'-T'+indexes.map(i=>String(i+1).padStart(2,'0')).join('-');
  const delivery=s.delivery>1?'-'+s.delivery:'';
  scoped.invoiceNo=(s.invoiceNo||'CI-'+s.orderNo+delivery)+suffix;
  scoped.packingNo=(s.packingNo||'PL-'+s.orderNo+delivery)+suffix;
  if(!all){
    scoped.pieces='';scoped.wordsAr='';
    scoped.summaryHS=[...new Set(s.lines.filter((_,i)=>sums[i]).map(l=>l.hs).filter(Boolean))].join(', ');
  }
  if(trucks.some(t=>t.pieces)){
    scoped.pieces=trucks.map(t=>[t.plate,t.pieces||packageSummary([t])].join(': ')).join(' / ');
  }
  if(sampleDelivery(s,trucks)){
    for(const key of truckNumberFields)scoped[key]=trucks[0][key]||nextTruckNumber(s,key,indexes[0],true);
  }
  return scoped;
}
