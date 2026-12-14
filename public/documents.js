import {truckRoster,nextTruckNumber} from './delivery.js';
import {displayDate} from './dates.js';
import {physicalParts,packageKey,packageLabel} from './packing.js';
import {companyForm} from './forms.js';
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const labels={orderNo:'Customer order number',projectCode:'Customer order code / project number',project:'Project name',manager:'Project manager',customer:'Invoice to / customer',shipper:'Shipper and address',consignee:'Consignee and address',destination:'Delivery address',contact:'Delivery contact',terms:'Delivery terms',payment:'Payment terms',dispatch:'Dispatch date',eta:'Expected arrival',currency:'Currency',kind:'Shipment type',originals:'Original documents held / outstanding',goods:'Goods / services',po:'Customer PO',plate:'Vehicle number',driver:'Driver name',phone:'Driver contact',type:'Vehicle type',ref:'BOQ ref.',hs:'HS code',origin:'Origin',description:'Description',qty:'Quantity',uom:'UOM',price:'Unit price',pallet:'Pallet no.',dimensions:'Dimensions (mm)',netKg:'Net kg for load',grossKg:'Gross kg for load'};
Object.assign(labels,{partDescription:'Packing description (defaults to order line)',packUom:'Packing UOM (e.g. set)',invoiceLPO:'Invoice LPO override',invoiceNo:'Commercial invoice number',packingNo:'Packing list number',clientNo:'Client code',orderDate:'LPO date',issued:'Document issue date',summaryHS:'Summary HS code',pieces:'Number / type of packing pieces',originText:'Origin declaration (approved wording)',vatRate:'VAT rate (%)',drawing:'Drawing number',netAmount:'Approved line total before VAT (optional)'});
export const docs=['Loading list','Packing list','Commercial invoice'];
// Loading is a read-only view. A registered packing list wins for the exact truck selection.
export function loadingNumbers(s,indexes,grouped,history=[],groupSuggestion=''){
 const group=grouped&&indexes.length>1;
 return indexes.map(i=>{
  const scope=group?indexes.join(','):String(i);
  const registered=history.filter(r=>r.kind===1&&r.scope===scope).at(-1);
  const first=group?indexes[0]:i,t=s.trucks[first];
  const value=registered?.number||(group&&groupSuggestion)||t.packingNo?.trim()||nextTruckNumber(s,'packingNo',first)||s.packingNo;
  if(!value)throw Error('Enter the packing list number in Truck document details before printing.');
  return value;
 });
}
export function documentHTML(s,n,idx,number){
 if(n===1||n===2)return companyForm(s,n===2);
 const roster=truckRoster(s);
 if(idx==null)return roster.map(({index})=>documentHTML(s,0,index,number)).join('');
 const {truck:t,label}=roster[idx];
 const ref=number||t.packingNo||nextTruckNumber(s,'packingNo',idx)||s.packingNo;
 const join=values=>values.filter(Boolean).map(esc).join(' · ');
 const heads=['Load','BOQ / drawing','Item','Qty / UOM','Package','Size (mm)','Net / gross kg','Map position','Stackable','Remarks'];
 const packages=new Map();
 for(const load of t.loads){
  const line=s.lines[load.line];
  if(!line)throw Error('Select an order line for each allocation on '+label+'.');
  for(const [k,part] of physicalParts(load).entries()){
   const key=packageKey(part);
   if(!packages.has(key))packages.set(key,{name:packageLabel(part),items:[]});
   const pack=packages.get(key);
   for(const field of ['dimensions','netKg','grossKg','mapPosition','stackable']){
    const value=part[field];
    if(!value)continue;
    if(pack[field]&&String(pack[field])!==String(value))throw Error('Check conflicting '+field+' entries for '+pack.name+' on '+label+'.');
    pack[field]=value;
   }
   pack.items.push([join([line.ref,part.drawing]),esc(part.partDescription||line.description),
    k?'Part '+(k+1):join([load.qty,load.packUom||line.uom,load.percent?load.percent+'%':''])]);
  }
 }
 const rows=[...packages.values()].map(p=>{
  const detail=p.items.map(item=>'<tr>'+item.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('');
  const cells=['<span class="load-box"></span>',esc(p.name),esc(p.dimensions),
   esc(p.netKg||'–')+' / '+esc(p.grossKg||'–'),esc(p.mapPosition),esc(p.stackable||'Check'),''];
  return '<tr><td>'+cells.shift()+'</td><td colspan="3" class="load-items"><table><colgroup><col style="width:27%"><col style="width:53%"><col style="width:20%"></colgroup><tbody>'+detail+'</tbody></table></td>'+cells.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
 }).join('');
 return '<div class="document loading-checklist"><table><colgroup>'+[5,10,20,8,10,10,9,9,8,11].map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup><thead><tr><th colspan="10">'+
  '<strong>Loading list No. '+esc(ref)+'</strong> &nbsp; '+join([label,t.plate,t.type,displayDate(t.dispatch||s.dispatch)])+
  '<div>'+join([s.projectCode,s.project,s.orderNo,s.customer,s.destination])+'</div>'+
  '<div>Opening: '+join([t.opening||'____________',t.openingNote])+' &nbsp; Driver: '+esc(t.driver||'________________')+
  ' &nbsp; Packages: '+packages.size+'</div></th></tr><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+
  '</tr></thead><tbody>'+rows+'</tbody></table><div class="load-sign">Remarks ______________________________________________________________________________________<br>'+
  'Loaded by _______________________ &nbsp; Checked by _______________________ &nbsp; Date / time _______________________</div></div>';
}

// Only remove the creator text generated by 0.3.26, leaving the archived original intact.
export function printableArchive(sheet){
 return sheet.replace(/<text x="(?:71|55|524\.28|540\.28)" y="70" font-size="[\d.]+" font-weight="normal" text-anchor="(?:start|end)">(?:Created by: |أنشأه: )[^<]*<\/text>/g,'');
}
