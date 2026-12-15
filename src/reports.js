import {quoteStage} from '../public/quote-math.js';
// Develop by eligioardales.app
import {check} from './model.js';
import {truckRoster} from '../public/delivery.js';
import {summary,alertFor} from '../public/customs-rules.js';
import {displayDate as date,dubaiTime as time} from '../public/dates.js';
import {totals} from '../public/tracker-fields.js';

const sources={outbound:'shipments',inbound:'inbound_shipments',tracker:'inbound_import_tracker',providers:'logistics_quotes',customs:'customs_cases'};
const numeric=x=>x!==''&&x!=null&&Number.isFinite(Number(x))?Number(x):'';
function inbound(s,legacy){
 const r=legacy?s:{...s.details,po:s.po,supplier:s.supplier,eta:s.eta,inboundRef:s.reference,
  received:s.history?.at(-1)?.date||s.details?.received,item:s.lines.map(l=>l.item).join(', ')};
 const {aed,duty}=totals(r);
 return [date(r.poDate),r.po,r.supplier,r.currency,numeric(r.amount),r.item,date(r.eta),r.orderedBy,r.poRemarks,
  r.projectNo,r.project,r.manager,r.leader,r.incoterms,r.duty,numeric(r.rate),aed,duty,r.provider,r.awb,r.logisticsRemarks,
  date(r.received),r.storage,r.posted,r.released,r.receivingRemarks,r.inboundRef,r.providerQuotationRef,r.providerLpoRef,
  r.providerComparison,r.generalRemarks,s.warehouse,s.stage,s.createdBy,time(s.updated),s.id];
}
export function reportRows(kind,s,prints=[]){
 if(kind==='outbound'){
  const roster=truckRoster({...s,trucks:s.trucks||[]}),base=[s.projectCode,s.project,s.orderNo,s.branchType||'Main',s.branchRef,s.delivery||1,s.stage];
  return {deliveries:[[...base,s.manager,s.customer,s.consignee,s.destination,s.kind,s.currency,date(s.dispatch),date(s.eta),
   roster.filter(t=>!t.isSample).length,roster.filter(t=>t.isSample).length,s.invoiceNo,s.packingNo,s.createdBy,time(s.updated),s.id]],
   trucks:roster.map(({truck:t,label})=>[...base,label,t.plate,t.driver,t.type,date(t.dispatch||s.dispatch),t.status||s.stage,t.pieces,t.invoiceNo,t.packingNo,t.receiptNo,s.id]),
   register:prints.map(p=>[...base,['','Packing list','Invoice','Delivery receipt'][p.kind],p.number,p.scope.split(',').map(i=>roster[Number(i)]?.label||'Legacy '+i).join(', '),s.id])};
 }
 if(kind==='tracker')return {tracker:[inbound(s,true)]};
 if(kind==='inbound')return {inbound:[inbound(s,false)],
  items:s.lines.map(l=>[s.reference,s.po,l.item,l.description,l.uom,l.expected,l.received,l.expected-l.received]),
  receipts:(s.history||[]).flatMap(h=>h.quantities.flatMap((n,i)=>n?[[s.reference,s.po,h.reference,date(h.date),s.lines[i]?.item,n,h.actor,time(h.at)]]:[]))};
 if(kind==='customs'){
  const info=summary(s);
  return {cases:[[s.ref,s.kind,s.source?.label,s.project,s.from,s.to,s.mode,date(s.date),s.owner,info.stage,info.remaining,info.alerts.length,s.createdBy,time(s.updated)]],
   tasks:s.tasks.map(t=>[s.ref,t.phase,t.title,t.owner,t.status,date(t.due),s.archived?'':alertFor(t),t.reference,t.file?'Yes':'No',t.note]),
   alerts:info.alerts.map(a=>[s.ref,s.project,a.title,a.owner,date(a.due),a.alert])};
 }
 if(s.recordKind==='company')return {companies:[[s.name,s.approved?'Protected':'Standard',s.contact,s.email,s.phone,s.coverage,date(s.licence),date(s.insurance),s.terms,s.createdBy,time(s.updated)]]};
 const direction=s.inbound?'Inbound':s.outbound?'Outbound':'Standalone',winner=quoteStage(s.stage)==='Awarded'?s.offers.find(o=>o.id===s.selected):null;
 return {quotes:[[s.title,direction,s.shipment,quoteStage(s.stage),winner?.name,winner?.ref,s.lpo,s.estimate==null?'':s.estimate/100,s.actual==null?'':s.actual/100,s.reason,s.createdBy,time(s.updated),s.id]],
  offers:s.offers.map(o=>[s.title,s.shipment,o.name,o.ref,o.currency,o.rate,o.days,o.fils/100,o.id===s.selected?'Yes':'No',s.id])};
}
export async function reportPage(db,kind,after=''){
 check(Object.hasOwn(sources,kind)&&typeof after==='string'&&after.length<=100,'Invalid report');
 const table=sources[kind],legacy=kind==='tracker';
 const tables=(await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN (?, 'print_register')").bind(table).all()).results.map(r=>r.name);
 if(!tables.includes(table))return Response.json({data:{},next:null});
 const cols=legacy?'':',updated'+(kind==='providers'?',kind':'');
 const {results}=await db.prepare(`SELECT id,body${cols} FROM ${table} WHERE id>? AND json_extract(body,'$.deleted') IS NULL ORDER BY id LIMIT 20`).bind(after).all();
 let prints=[];
 if(kind==='outbound'&&tables.includes('print_register')&&results.length){
  prints=(await db.prepare('SELECT shipment,scope,number,kind FROM print_register WHERE shipment IN (SELECT value FROM json_each(?)) ORDER BY rowid').bind(JSON.stringify(results.map(r=>r.id))).all()).results;
 }
 const data={};
 for(const row of results){
  const s={...JSON.parse(row.body),id:row.id,updated:row.updated,recordKind:row.kind};
  for(const [key,rows] of Object.entries(reportRows(kind,s,prints.filter(r=>r.shipment===row.id))))(data[key]??=[]).push(...rows);
 }
 return Response.json({data,next:results.length===20?results.at(-1).id:null});
}
