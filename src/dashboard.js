import {quoteStage} from '../public/quote-math.js';
// Develop by eligioardales.app
import {check} from './model.js';
import {truckRoster} from '../public/delivery.js';
import {summary,today} from '../public/customs-rules.js';
const tables={outbound:'shipments',inbound:'inbound_shipments',providers:'logistics_quotes',customs:'customs_cases'};
export function brief(kind,s,day=today()){
 const base={id:s.id,kind,stage:s.stage,updated:s.updated,by:s.createdBy};
 if(kind==='outbound'){
  const trucks=truckRoster({...s,lines:s.lines||[],trucks:s.trucks||[]}).map(({truck:t,label,isSample})=>({
   label,isSample,plate:t.plate,dispatch:t.dispatch||s.dispatch,status:t.status||s.stage,invoice:t.invoiceNo
  }));
  return {...base,ref:s.orderNo,project:s.project,code:s.projectCode,delivery:s.delivery||1,work:s.branchRef||s.branchType||'Main',
   parentId:s.parentId,branchOf:s.branchOf,party:s.destination||s.customer,owner:s.manager,dispatch:s.dispatch,eta:s.eta,trucks};
 }
 if(kind==='inbound'){
  const d=s.details||{};
  return {...base,ref:s.reference,code:d.projectNo,project:d.project,party:s.supplier,owner:d.orderedBy,manager:d.manager,
   po:s.po,awb:d.awb,eta:s.eta};
 }
 if(kind==='providers')return {...base,stage:quoteStage(s.stage),ref:s.title,party:s.shipment,owner:s.createdBy,provider:quoteStage(s.stage)==='Awarded'?s.offers?.find(o=>o.id===s.selected)?.name:''};
 const info=summary(s,day);
 return {...base,ref:s.ref,stage:info.stage,owner:s.owner,project:s.project,party:s.source?.label,date:s.date,
  alerts:info.alerts.map(({title,due,alert,owner})=>({title,due,alert,owner}))};
}
export async function dashboard(db,url){
 const kind=url.searchParams.get('module'),after=url.searchParams.get('after')||'';
 check(Object.hasOwn(tables,kind)&&after.length<=100,'Invalid dashboard selection');
 const table=tables[kind],day=today();
 const found=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(table).first();
 if(!found){
  check(kind!=='outbound','Shipment database unavailable',503);
  return Response.json({rows:[],next:null,day});
 }
 const filter=kind==='providers'?" AND kind='quote'":'';
 const {results}=await db.prepare('SELECT id,body,updated FROM '+table+" WHERE id>? AND json_extract(body,'$.deleted') IS NULL"+filter+' ORDER BY id LIMIT 8').bind(after).all();
 return Response.json({day,rows:results.map(r=>brief(kind,{...JSON.parse(r.body),id:r.id,updated:r.updated},day)),next:results.length===8?results.at(-1).id:null});
}
