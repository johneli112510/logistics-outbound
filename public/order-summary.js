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

// Scope by parent links only. Branches have separate BOQs even when project codes match.
export async function readSeries(current,api,cache=[]){
 if(!current.id)return [current];
 const index=await api('');
 const live=new Map(index.map(row=>[row.id,row]));
 const checked=live.get(current.id);
 if(!checked||checked.revision!==current.revision)throw Error('This delivery changed. Check your unsaved changes and reload the shipment before exporting.');
 const seen=new Set();
 let root=checked;
 while(root.parentId){
  if(seen.has(root.id)||!live.has(root.parentId))throw Error('Incomplete delivery history. Reload the project.');
  seen.add(root.id);root=live.get(root.parentId);
 }
 const chain=[],saved=new Map(cache.map(r=>[r.id,r]));
 seen.clear();
 while(root){
  if(seen.has(root.id))throw Error('Delivery links are inconsistent.');
  seen.add(root.id);
  let item=root.id===current.id?current:saved.get(root.id);
  if(!item||item.revision!==root.revision)item=await api('/'+encodeURIComponent(root.id));
  if(item.id!==root.id||item.revision!==root.revision)throw Error('Deliveries changed. Refresh the summary.');
  chain.push(item);
  const children=index.filter(r=>r.parentId===root.id);
  if(children.length>1)throw Error('Conflicting delivery links. Check the project.');
  root=children[0];
 }
 return chain;
}
export function matrix(series,view){
 const chain=mapLines(series),first=series[0];
 const groups=chain.map(entry=>{
  const s=entry.shipment;
  return {...group([entry]),label:'D'+(s.delivery||1)+' · '+s.stage,view:s===view,dispatch:displayDate(s.dispatch),destination:s.destination||''};
 });
 const all=group(chain).totals;
 const rows=[];
 first.lines.forEach((line,id)=>{
  if(line.sample)return;
  const parts=Number(line.partCount)||0;
  const ordered=line.orderedQty??line.qty;
  const value=v=>parts?(v?.count||0)+' part'+(v?.count===1?'':'s')+' · '+(v?.points||0)/100+'%':(v?.qty||0)/1000;
  const cells=groups.flatMap(g=>[...g.columns.map(c=>c.values.has(id)?value(c.values.get(id)):0),value(g.totals.get(id))]);
  const sum=all.get(id)||zero();
  let left=(units(ordered)-sum.qty)/1000,detail='';
  if(parts){
   left=parts-sum.count;
   detail=(sum.points/100)+'% allocated';
   const l={...line,price:unitPrice(line.price)};
   if(l.price!==''&&/^\d+(\.\d{1,3})?$/.test(l.price)&&(!l.netAmount||/^\d+(\.\d{1,3})?$/.test(l.netAmount))&&Number(l.qty)){
    const amount=partValue(l,10000,first.currency)-partValue(l,sum.points,first.currency);
    detail+=' · '+first.currency+' '+fixed(amount,first.currency)+' left';
   }
  }
  rows.push({ref:line.ref,description:line.description,ordered:parts?'1 unit / '+parts+' parts':ordered,cells,total:value(sum),left:parts?left+' part'+(left===1?'':'s'):left,detail,over:left<0});
 });
 return {groups,rows,project:[first.projectCode,first.project,first.orderNo,first.branchRef].filter(Boolean).join(' · ')};
}
export function fullTable(model){
 let top='',bottom='';
 const classes=[];
 for(const g of model.groups){
  const cls=g.view?'now':'past';
  top+='<th scope="colgroup" class="'+cls+'" colspan="'+(g.columns.length+1)+'">'+esc(g.label)+(g.view?' (viewing)':'')+'</th>';
  for(const c of g.columns){
   classes.push(cls);
   bottom+='<th class="'+cls+'">Main Truck '+c.number+'<small>'+esc(c.plate||'No plate')+'</small><small>'+esc(displayDate(c.date))+'</small></th>';
  }
  classes.push(cls+' subtotal');
  bottom+='<th class="'+cls+' subtotal">Total'+(!g.columns.length?'<small>No main trucks</small>':'')+'</th>';
 }
 const body=model.rows.map(r=>'<tr><th scope="row">'+esc(r.ref)+'</th><td>'+esc(r.description)+'</td><td>'+esc(r.ordered)+'</td>'+
  r.cells.map((v,i)=>'<td class="'+classes[i]+'">'+(v===0&&!classes[i].includes('subtotal')?'–':esc(v))+'</td>').join('')+
  '<td class="subtotal">'+esc(r.total)+'</td><td class="leftover '+(r.over?'over':'')+'">'+esc(r.left)+'<small>'+esc(r.detail)+'</small></td></tr>').join('');
 return '<div class="scroll truck-summary" tabindex="0"><table aria-label="All deliveries by truck"><thead><tr><th rowspan="2">Ref.</th><th rowspan="2">Item</th><th rowspan="2">Ordered</th>'+top+'<th rowspan="2">Total allocated</th><th rowspan="2">Remaining</th></tr><tr>'+bottom+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
