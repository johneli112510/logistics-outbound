export const fields=[
 ['poDate','PO date','date'],['po','PO number'],['supplier','Supplier'],['currency','Currency'],['amount','Amount','number'],['item','Item reference'],['eta','ETA','date'],['orderedBy','Ordered by'],['poRemarks','PO remarks'],['projectNo','Project number'],['project','Project name'],['manager','Project manager'],['leader','Project team leader'],['incoterms','Incoterms'],['duty','Duty to pay?'],['rate','Exchange rate to AED','number'],['provider','Logistics provider'],['awb','AWB / Delivery order'],['logisticsRemarks','Logistics remarks'],['received','Received date','date'],['storage','Storage area'],['posted','Invoice posted'],['released','Released to project?'],['receivingRemarks','Receiving remarks'],['inboundRef','Inbound shipment reference']
];
export function totals(row){
 // Compute at full decimal precision and round once to fils, including half-fils.
 const parts=[row.amount,row.rate].map(v=>String(v??'').trim());
 if(parts.some(v=>v.length>240||!/^\d+(?:\.\d+)?$/.test(v)))return {};
 const [amount,rate]=parts.map(v=>BigInt(v.replace('.','')));
 const scale=10n**BigInt(parts.reduce((sum,v)=>sum+(v.split('.')[1]?.length||0),0));
 const rounded=factor=>Number((amount*rate*factor+scale/2n)/scale)/100;
 const aed=rounded(100n);
 if(!Number.isFinite(aed))return {};
 return {aed,duty:String(row.duty||'').trim().toLowerCase()==='yes'?rounded(5n):0};
}

export const shipmentGroups=[
 ['Purchase order details',fields.slice(0,9).filter(([key])=>!['po','supplier','item','eta'].includes(key))],
 ['Project details',fields.slice(9,13)],
 ['Logistics details',[
  fields[13],fields[16],
  ['providerQuotationRef','Logistics provider quotation reference'],
  ['providerLpoRef','Logistics provider ERP LPO reference'],
  fields[17],fields[14],fields[15],
  ['estimatedDuty','Estimated Custom Duty Amount (AED)','calculated'],
  ['logisticsRemarks','Logistics remarks','textarea'],
  ['providerComparison','Comparison with other providers','textarea']]],
 ['Receiving and storage',fields.slice(20,24)],
 ['General Remarks',[['generalRemarks','General Remarks','textarea']]]
];
