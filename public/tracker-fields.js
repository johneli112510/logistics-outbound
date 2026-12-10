export const fields=[
 ['poDate','PO date','date'],['po','PO number'],['supplier','Supplier'],['currency','Currency'],['amount','Amount','number'],['item','Item reference'],['eta','ETA','date'],['orderedBy','Ordered by'],['poRemarks','PO remarks'],['projectNo','Project number'],['project','Project name'],['manager','Project manager'],['leader','Project team leader'],['incoterms','Incoterms'],['duty','Duty to pay?'],['rate','Exchange rate to AED','number'],['provider','Logistics provider'],['awb','AWB / Delivery order'],['logisticsRemarks','Logistics remarks'],['received','Received date','date'],['storage','Storage area'],['posted','Invoice posted'],['released','Released to project?'],['receivingRemarks','Receiving remarks'],['inboundRef','Inbound shipment reference']
];
export function totals(row){
 const a=Number(row.amount),r=Number(row.rate);
 if(!row.amount||!row.rate||!Number.isFinite(a*r))return {};
 const rounded=n=>Math.round(n*100)/100;
 return {aed:rounded(a*r),duty:row.duty?.toLowerCase()==='yes'?rounded(a*r*.05):0};
}
