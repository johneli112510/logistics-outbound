export const quoteStage=s=>s==='Approved'?'Awarded':s==='Submitted'?'Draft':s;
// Develop by eligioardales.app
import {currencyCodes,digits} from './currency.js';
export const fees={freight:'Freight',clearance:'Clearance',transport:'Transportation',other:'Other charges'};
export function units(value,precision=2){
 const s=String(value??'').trim();
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))throw Error('Enter a positive amount or zero. Check comma grouping.');
 const [whole,fraction='']=s.replaceAll(',','').split('.');
 if(fraction.length>precision||whole.length>11)throw Error('Check amount size and decimal places (maximum '+precision+').');
 return BigInt(whole+fraction.padEnd(precision,'0'));
}
export function total(o){
 if(!currencyCodes.includes(o.currency))throw Error('Choose a currency.');
 const p=digits(o.currency),rate=units(o.currency==='AED'?1:o.rate,6);
 if(!rate)throw Error('Enter the AED exchange rate.');
 const sum=Object.keys(fees).reduce((n,k)=>n+units(o[k]||'0',p),0n);
 const scale=10n**BigInt(p+4);
 const fils=(sum*rate+scale/2n)/scale;
 if(fils>9999999999999n)throw Error('Total exceeds the supported range.');
 return Number(fils);
}
export const money=fils=>(fils/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export function recommend(offers,target){
 return offers.filter(o=>o.fils>0&&Number(o.days)>0&&(!target||Number(o.days)<=Number(target)))
 .sort((a,b)=>a.fils-b.fils||a.days-b.days)[0];
}
export function inboundChanges(r){
 const winner=r.offers.find(x=>x.id===r.selected);
 const next={provider:winner.name,providerQuotationRef:winner.ref,providerComparison:r.offers.map(o=>o.name+' · AED '+money(o.fils)+' · '+o.days+' days').join('\n')+'\n'+r.reason};
 if(r.lpo)next.providerLpoRef=r.lpo;
 return next;
}
