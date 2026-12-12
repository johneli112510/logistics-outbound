import {displayDate} from './dates.js';
// Develop by eligioardales.app
import {truckRoster,remainingLines,units,partValue} from './delivery.js';
import {fixed} from './currency.js';
import {unitPrice} from './draft-fields.js';
import {esc} from './documents.js';

const zero=()=>({qty:0,count:0,points:0});
function group(deliveries){
 const columns=[], totals=new Map();
 for(const {shipment,ids} of deliveries){
  truckRoster(shipment).forEach(({truck,number,isSample})=>{
   if(isSample)return;
   const values=new Map();
   for(const load of truck.loads){
    const id=ids[load.line];
    if(id==null)continue;
    for(const map of [values,totals]){
     if(!map.has(id))map.set(id,zero());
     const value=map.get(id);
     value.qty+=units(load.qty);
     value.count++;
     value.points+=Math.round(Number(load.percent||0)*100);
    }
   }
   columns.push({number,delivery:shipment.delivery||1,plate:truck.plate,date:truck.dispatch||shipment.dispatch,values});
  });
 }
 return {columns,totals};
}
// Follow the same filtering as the next-delivery operation. BOQ refs need not be unique.
function mapLines(chain){
 let ids=chain[0].lines.map((l,i)=>l.sample?null:i);
 return chain.map((shipment,index)=>{
  if(index){
   const prev=chain[index-1];
   const carry=remainingLines({...prev,lines:prev.lines.map((l,i)=>({...l,source:ids[i]}))});
   let cursor=0;
   ids=shipment.lines.map(l=>{
    if(l.sample)return null;
    const original=carry[cursor++];
    if(!original||original.ref!==l.ref||original.source==null)throw Error('History mismatch');
    return original.source;
   });
   if(cursor!==carry.length)throw Error('Missing lines');
  }
  return {shipment,ids};
 });
}
function heading(g,kind,label){
 const trucks=g.columns.map(c=>`<th class="${kind}" scope="col">D${esc(c.delivery)} · Main Truck ${c.number}<small>${esc(c.plate||'No plate')}</small><small>${esc(displayDate(c.date))}</small></th>`).join('');
 return {top:`<th class="${kind}" scope="colgroup" colspan="${g.columns.length+1}">${label}</th>`,bottom:trucks+`<th class="${kind} subtotal" scope="col">Total</th>`};
}
function cells(g,id,parts,kind,total){
 function cell(v,extra=''){
  const value=parts?v.count:v.qty/1000;
  const text=parts?value+' part'+(value===1?'':'s')+'<small>'+v.points/100+'%</small>':value;
  return `<td class="${kind} ${extra}">${!extra&&!value?'–':text}</td>`;
 }
 return g.columns.map(c=>cell(c.values.get(id)||zero())).join('')+cell(total,'subtotal');
}
export function orderSummary(s,history=[],message=''){
 let chain;
 try{chain=mapLines([...history,s])}
 catch{return orderSummary(s,[],'Earlier lines could not be matched. Showing carried totals only.')}
 const previous=group(chain.slice(0,-1)), current=group(chain.slice(-1));
 const a=heading(previous,'past','Previous deliveries'),b=heading(current,'now','Current delivery · D'+esc(s.delivery||1));
 const rows=chain[0].shipment.lines.map((l,id)=>{
  if(l.sample)return '';
  const parts=Number(l.partCount)>0,ordered=l.orderedQty??l.qty;
  const prior=previous.totals.get(id)||zero(),today=current.totals.get(id)||zero();
  if(!history.length&&s.parentId){
   prior.qty=units(ordered)-units(l.qty);
   prior.count=Number(l.priorParts||0);
   prior.points=Number(l.priorPoints||0);
  }
  let left=(units(ordered)-prior.qty-today.qty)/1000,details='';
  if(parts){
   left=Number(l.partCount)-prior.count-today.count;
   const points=prior.points+today.points, line={...l,price:unitPrice(l.price)};
   details='<small>'+points/100+'% billed</small>';
   if(line.price!==''&&Number.isFinite(points)&&Number.isFinite(Number(line.price))&&Number.isFinite(Number(l.netAmount||0))&&Number(l.qty)){
    const amount=partValue(line,10000,s.currency)-partValue(line,points,s.currency);
    details+='<small>'+esc(s.currency)+' '+fixed(amount,s.currency)+'</small>';
   }
  }
  return `<tr><th scope="row">${esc(l.ref)}</th><td>${esc(l.description)}</td><td>${parts?'1 unit<small>'+esc(l.partCount)+' parts</small>':esc(ordered)}</td>${cells(previous,id,parts,'past',prior)}${cells(current,id,parts,'now',today)}<td class="leftover ${left<0?'over':''}">${left}${parts?(left===1?' part':' parts'):''}${details}</td></tr>`;
 }).join('');
 return (message?'<p role="status">'+esc(message)+'</p>':'')+`<div class="scroll truck-summary" tabindex="0"><table aria-label="Order quantities by delivery and truck"><thead><tr><th rowspan="2">Ref.</th><th rowspan="2">Item</th><th rowspan="2">Ordered</th>${a.top}${b.top}<th class="leftover" rowspan="2">Remaining</th></tr><tr>${a.bottom}${b.bottom}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
