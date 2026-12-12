// Develop by eligioardales.app
export const sources={
 Dubai:'https://www.dubaicustoms.gov.ae/en/mobile/Pages/ServiceDescription.aspx?serviceid=18',
 Chamber:'https://www.dubaichambers.com/en/issuing-a-certificate-of-origin',
 MOFA:'https://www.mofa.gov.ae/en/services/edas-attestation-v2',
 'Dubai Trade':'https://www.dubaitrade.ae/en/downloads/send/54-cargo-clearance/590-e-gate-pass-request',
 ZATCA:'https://zatca.gov.sa/en/RulesRegulations/Taxes/Pages/customs-bussiness/import-pages/Import-Instructions.aspx',
 SABER:'https://saso.gov.sa/en/eservices/pages/details.aspx?serviceid=397',
 Bayan:'https://www.customs.gov.om/en/business-services/procedural_services/request-to-apply-a-custom-declaration/',
 Qatar:'https://www.customs.gov.qa/English/Procedures/UnifiedGuide/Documents/Unified%20Guide%20for%20Customs%20Procedures%20at%20First%20Points%20of%20Entry.pdf',
 Kuwait:'https://www.customs.gov.kw/Content/Files/Unified%20Guide%20for%20Customs%20Procedures%20at%20FPoE.pdf',
 Bahrain:'https://www.bahrain.bh/wps/portal/en/BNP/ServicesCatalogue/GSX-UI-PServiceDetails?psID=3165',
 Egypt:'https://www.nafeza.gov.eg/',
 EU:'https://taxation-customs.ec.europa.eu/customs/customs-security/import-control-system-2_en',
 Access2Markets:'https://trade.ec.europa.eu/access-to-markets/en/home',
 UK:'https://www.gov.uk/import-customs-declaration'
};
export const zones=['Mainland','Free zone','Bonded warehouse','Local warehouse provider','Overseas'];
export const modes=['Road','Air','Sea','Multimodal','Rail'];
export const purposes=['Commercial','Sample','Re-export','Temporary movement','Return','Collection','Transfer'];
export const states=['Pending','Submitted','On hold','Rejected','Completed','Not Required','Not applicable'];
export const taskFields={
 status:'Status',owner:'Assigned to',due:'Due date',submitted:'Submitted',completed:'Completed',
 authority:'Authority',reference:'Application / receipt ref.',fee:'Fee in AED',custody:'Originals held by',
 copies:'Original copies',courier:'Courier tracking',note:'Notes'
};
export const eu='AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' ');
export const countries=['AE','SA','QA','OM','BH','KW','EG','JO','LB','MA','TN','DZ','IQ','LY','TR','GB','CH','NO',...eu];
export const today=(ms=Date.now())=>new Date(ms+14400000).toISOString().slice(0,10);
export const offset=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10);
export const closed=t=>['Completed','Not Required','Not applicable'].includes(t.status);
export function alertFor(t,day=today()){
 if(closed(t))return '';
 if(['On hold','Rejected'].includes(t.status))return t.status;
 if(!t.due)return 'Set deadline';
 const days=(Date.parse(t.due)-Date.parse(day))/86400000;
 return days<0?'Overdue':days===0?'Due today':days===1?'Due tomorrow':days<=7?'Due in '+days+' days':'';
}
export function summary(r,day=today()){
 const outstanding=r.tasks.filter(t=>!closed(t)),alerts=outstanding.map(t=>({...t,alert:alertFor(t,day)})).filter(t=>t.alert);
 for(const [key,title] of [['gateExpiry','Gate pass expires'],['exitDue','Return or exit due'],['refundDue','Deposit refund outstanding']]){
  if(!r[key]||key==='refundDue'&&Number(r.deposit)<=Number(r.recovered))continue;
  const task={title,due:r[key],owner:r.owner,status:'Pending'};
  const alert=alertFor(task,day);if(alert)alerts.push({...task,alert});
 }
 const stage=r.archived?'Archived':alerts.some(t=>['Rejected','On hold','Overdue'].includes(t.alert))?'Attention':!outstanding.length&&(alerts.length||Number(r.deposit)>Number(r.recovered))?'Follow-up':!outstanding.length?'Checklist complete':outstanding.every(t=>t.phase==='Follow-up')?'Follow-up':'In progress';
 return {stage,remaining:outstanding.length,alerts:r.archived?[]:alerts};
}
export function checklist(r){
 const tasks=[],local=r.from==='AE'&&r.to==='AE',special=[r.start,r.end].some(x=>['Free zone','Bonded warehouse'].includes(x));
 const add=(title,source='',phase='Preparation',days=0)=>tasks.push({title,source,phase,due:r.date?offset(r.date,days):'',owner:r.owner,status:'Pending'});
 add('Confirm route, goods classification, HS codes and broker requirements');
 if(!local||special){
  if(!r.hs)add('Obtain missing HS codes and broker classification confirmation');
  if(r.hs&&/\b(?:44|94)\d*/.test(r.hs))add('Review wood, furniture and packaging restrictions with broker');
  if(!r.value)add('Confirm shipment value and currency before filing');
  add('Commercial or pro forma invoice and declared value');
  add('Packing list, package count and weights');
  add('Origin evidence and certificate of origin',r.from==='AE'?'Chamber':'');
  add('Check invoice certification and embassy legalization');
  add('Check product permits, conformity and packaging restrictions');
  add(({Sea:'Bill of lading',Air:'Air waybill',Road:'Road consignment note',Rail:'Rail consignment note'})[r.mode]||'Transport documents for each leg');
  add('Confirm transport insurance and freight charges');
  add(local?'Verify mainland, free-zone or bonded transfer declaration':'Verify import, export or re-export declaration', 'Dubai');
  if(r.to==='AE')add('Check UAE invoice attestation, exemptions and filing deadline','MOFA');
  if(!local)add('Confirm destination broker and import filing');
  if(r.transit)add('Transit declarations and border guarantees');
  if(r.purpose==='Sample')add('Confirm sample valuation, purpose and recipient');
  if(r.to==='SA'){
   add('Confirm FASAH filing time against port ETA','ZATCA','Preparation',-3);
   add('Check SABER product conformity or self-declaration','SABER');
   add('Check SABER shipment certificate','SABER');
  }
  if(r.to==='OM')add('Check Bayan declaration and permits','Bayan');
  if(r.to==='QA')add('Check Qatar import and delivery authorization','Qatar');
  if(r.to==='BH')add('Check OFOQ and product approvals','Bahrain');
  if(r.to==='KW')add('Confirm Kuwait declaration and invoice requirements','Kuwait');
  if(r.to==='EG')add('Confirm NAFEZA, ACI and ACID before loading','Egypt');
  if(eu.includes(r.to)||(r.transit||'').split(/[ ,]+/).some(x=>eu.includes(x)))add('Confirm carrier ICS2 entry summary filing','EU');
  if(eu.includes(r.to))add('Check importer EORI, tariff and product rules','Access2Markets');
  if(r.to==='GB')add('Check UK EORI and declaration route','UK');
  if(!['AE','SA','OM','QA','BH','KW','EG','GB',...eu].includes(r.to))add('Obtain country-specific written requirements from destination broker');
  if(r.from!=='AE')add('Verify origin-country export procedure with supplier');
  add('Duty assessment, payment or exemption evidence','','Clearance');
  add('Inspection and customs release evidence','','Clearance');
 }
 if(special){
  add('Zone authorization, driver and vehicle access');
  add('Check cargo gate pass and validity with zone operator','Dubai Trade');
  add('Confirm gate entry, exit and stock transfer','','Clearance');
 }
 if(local||[r.start,r.end].some(z=>z.includes('warehouse'))){
  add('Warehouse booking, stock ownership and release authority');
  add('Collection or delivery order and driver details');
  add('Warehouse receipt and quantity reconciliation','','Follow-up');
 }
 if(['Temporary movement','Re-export'].includes(r.purpose)||special){
  add('Record guarantee, deposit and return deadline');
  add('Exit proof, return or re-export evidence','','Follow-up');
  add('Deposit or guarantee refund reconciliation','','Follow-up');
 }
 add('Signed delivery receipt and offloading photos','','Follow-up');
 add('Original documents and custody handover','','Follow-up');
 return tasks;
}
