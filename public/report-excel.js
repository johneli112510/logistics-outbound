// Develop by eligioardales.app
import {sheet,excelBook} from './summary-excel.js';
import {dubaiTime} from './dates.js';
const base='Project number|Project name|Customer order|Work type|Work reference|Delivery|Delivery status|';
const tracker='S.N.|Date (DD/MM/YYYY)|PO number|Supplier|Currency|Amount|Item reference|ETA|Order by|Remarks|Project number|Project name|Project manager|Project team leader|Incoterms|Duty to pay?|Exchange rate|Value in AED|Estimated custom duty amount|Logistics provider|AWB / Delivery order|Remarks|Received date|Storage area|Invoice posted|Released to project?|Remarks|Inbound reference|Provider quotation|ERP LPO reference|Provider comparison|General remarks|Warehouse|Status|Created by|Last update (Dubai)|Record ID';
const specs={
 deliveries:['Deliveries',base+'Project manager|Customer|Consignee|Destination|Shipment type|Currency|Dispatch|Expected arrival|Main trucks|Sample trucks|Invoice header|Packing header|Created by|Last update (Dubai)|Record ID'],
 trucks:['Trucks',base+'Truck|Vehicle|Driver|Vehicle type|Dispatch|Truck status|Packing pieces|Invoice no.|Packing list no.|Receipt no.|Record ID'],
 register:['Print register',base+'Document type|Registered number|Truck selection|Record ID'],
 inbound:['Import Materials Tracker',tracker],tracker:['Imported tracker rows',tracker],
 items:['Item balances','Inbound reference|PO|Item|Description|UOM|Expected|Received|Remaining'],
 receipts:['Receipt history','Inbound reference|PO|Delivery note|Receipt date|Item|Quantity|Recorded by|Recorded at (Dubai)'],
 companies:['Providers','Company|Directory protection|Contact|Email|Phone|Coverage|Licence expiry|Insurance expiry|Payment terms|Created by|Last update (Dubai)'],
 quotes:['Comparisons','Request|Direction|Shipment|Status|Awarded provider|Quote reference|ERP LPO reference|Estimate AED|Actual AED|Reason|Created by|Last update (Dubai)|Record ID'],
 offers:['Offers','Request|Shipment|Provider|Quote reference|Currency|Rate|Transit days|Total AED|Selected|Comparison ID'],
 cases:['Customs cases','Case|Direction|Shipment|Project|From|To|Mode|Movement date|Owner|Stage|Outstanding|Alerts|Created by|Last update (Dubai)'],
 tasks:['Tasks','Case|Phase|Task|Owner|Status|Due|Alert|Reference|Attachment|Notes'],
 alerts:['Live reminders','Case|Project|Requirement|Owner|Due|Alert']
};
export const modules={outbound:['deliveries','trucks','register'],inbound:['inbound','items','receipts','tracker'],providers:['quotes','offers','companies'],customs:['cases','tasks','alerts']};
export function makeReport(keys,data){
 return excelBook(keys.map(key=>{
  const [name,line]=specs[key],headers=line.split('|'),isTracker=line===tracker;
  const rows=(data[key]||[]).map((r,i)=>isTracker?[i+1,...r]:r);
  if(rows.some(row=>row.length!==headers.length))throw Error('Unexpected columns in '+name);
  const widths=headers.map((h,i)=>Math.min(48,Math.max(14,h.length+4,...rows.slice(0,250).map(r=>String(r[i]??'').length+3))));
  const note='Dubai '+dubaiTime(new Date())+' · '+rows.length+' rows · '+(key==='tracker'?'Independent entries. Check for overlap with shipments before totaling.':key==='register'?'Numbers reserved for active records. A reservation does not confirm printing.':'Saved records only. Recycle Bin excluded.');
  return [name,sheet(name,note,headers,widths,rows,headers.map((_,i)=>i===0?2:0),2,isTracker)];
 }));
}
