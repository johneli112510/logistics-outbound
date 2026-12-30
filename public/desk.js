import {tabs,direct,revealField} from './tabs.js';
import {documentPanels,connectFiles} from './attachments.js';
import {projectHome,projectPanel} from './projects.js';
import {operation,shipmentResponse} from './response.js';
import {displayDate,dubaiTime,isoDate} from './dates.js';
import {dateField,enableCalendars,validateDates} from './date-input.js';
import {packagingTypes,openings,stackOptions} from './packing.js';
// Develop by eligioardales.app
import {workbook} from './summary-excel.js';
import {matrix,fullTable,readSeries} from './order-summary.js';
import {currencyCodes} from './currency.js';
import {unitPrice,missingFields} from './draft-fields.js';
import {shippingChoices,itemChoices} from './saved-fields.js';
import {companyForm,receipt} from './forms.js';
import {truckRoster,alignSampleNumbers,sampleDelivery,nextTruckNumber,truckNumberFields,truckShipment,combinedShipment} from './delivery.js';
import {columns,overlappingRefs,repeatLoads,importLines,allocationTemplate,importAllocations} from './csv.js';
const app=document.querySelector('#app'),msg=document.querySelector('#msg'),paper=document.querySelector('#paper');
import {esc,labels,docs,loadingNumbers,documentHTML,printableArchive} from './documents.js';
const defaultShipper='Store Makers Interiors LLC\nDubai, United Arab Emirates\nTRN No. 100000327500003';
let artwork=[],printLanguage='en';
let choices={};let previewType=1,attestationPrinting=false;
const choiceKey={hs:'hs',summaryHS:'hs',origin:'origin',uom:'uom',packUom:'uom'};
let lookupWarning='';
async function refreshChoices(){
 const [saved,images]=await Promise.allSettled([api('/choices'),api('/artwork')]);
 if(saved.status==='fulfilled')choices=saved.value;
 if(images.status==='fulfilled')artwork=images.value;
 lookupWarning=[saved.status==='rejected'?'Saved dropdown choices: '+saved.reason.message:'',
   images.status==='rejected'?'Artwork list: '+images.reason.message:''].filter(Boolean).join(' ');
 notice('');
}
function suggested(k){return [...new Set([...(choices[k]||[]),...({shipper:[defaultShipper],transportMode:['Road','Sea','Air','Rail','Multimodal'],origin:['UAE'],uom:['Pcs','set'],hs:['940360900001']}[k]||[])])]}
function choiceLists(){return ['origin','uom','hs'].map(k=>'<datalist id="choices-'+k+'">'+suggested(k).map(v=>'<option value="'+esc(v)+'"></option>').join('')+'</datalist>').join('')}
let signedInUser='',s=null,rows=[],dirty=false,busy=false;
const blankLine=()=>({ref:'',description:'',hs:'',origin:'',uom:'pcs',qty:1,price:''});
Object.assign(labels,{projectCode:'Main project number',receiptNo:'Delivery receipt number',partCount:"Parts across deliveries (optional, for 1 unit)",percent:"Billing % of complete unit",numberBase:'Manual document number base · Orders',sampleNumberBase:'Manual document number base · Samples',descriptionAr:'Arabic item description',shipperAr:'Arabic shipper',consigneeAr:'Arabic consignee',destinationAr:'Arabic delivery address',customerAr:'Arabic invoice recipient',goodsAr:'Arabic goods description',termsAr:'Arabic delivery terms',originAr:'Arabic origin declaration',wordsAr:'Arabic amount in words (reviewed wording)',clearingFrom:'UAE clearing agent',clearingTo:'Destination clearing agent',transportMode:'Mode of transport',declared:'Declared unit value',foc:'Free of charge'});
const fresh=()=>({createdBy:signedInUser,stage:'Draft',orderNo:'',project:'',customer:'',currency:'AED',shipper:defaultShipper,kind:'Export',lines:[blankLine()],trucks:[],events:[]});
const btn=(a,title,data='',primary=false)=>'<button type="button" data-action="'+a+'" data-arg="'+esc(data)+'" class="'+(primary?'primary':'')+'">'+esc(title)+'</button>';
const options=(vals,v)=>vals.map(x=>'<option '+(String(x)===String(v)?'selected':'')+'>'+esc(x)+'</option>').join('');
const entryField=(k,v,path=k)=>['dispatch','eta','orderDate','issued'].includes(k)?dateField(labels[k]||k,path,v,false,true):'<label>'+esc(labels[k]||k)+(['consignee','shipper'].includes(k)?'<textarea data-path="'+path+'" rows="4">'+esc(v)+'</textarea>':k==='kind'?'<select data-path="'+path+'">'+options(['Local','Export','FOC sample'],v)+'</select>':'<input '+(k==='manager'?'list="staff-choices" ':choiceKey[k]?'list="choices-'+choiceKey[k]+'" ':'')+'data-path="'+path+'" value="'+esc(v)+'">')+'</label>';
function field(k,v,path=k){
 if(k==='reverseCharge')return '<label>Reverse charge statement (optional)<textarea data-path="reverseCharge" maxlength="240" rows="3">'+esc(v)+'</textarea>'+btn('reverse-charge','Insert reverse charge wording')+'</label>';

 if(k==='currency')return '<label>Currency<select data-path="currency">'+options([...new Set([...currencyCodes,...(v?[v]:[])])],v)+'</select></label>';

 const entry=entryField(k,v,path);
 if(!shippingChoices.includes(k)&&k!=='summaryHS'&&k!=='shipper')return entry;
 const key=k==='summaryHS'?'hs':k;
 const values=suggested(key);
 if(!values.length)return entry;
 return '<div class="saved-field">'+entry+'<details class="saved-menu"><summary aria-label="Saved '+esc(labels[k]||k)+'" title="Choose a saved value">▾</summary><div class="saved-options">'+
  values.map((value,i)=>'<button type="button" data-fill-path="'+esc(path)+'" data-fill-index="'+i+'">'+esc(value)+'</button>').join('')+
  '</div></details></div>';

}
const grid=(keys,o,p='')=>'<div class="grid">'+keys.map(k=>field(k,o[k],p+k)).join('')+'</div>';
function notice(t){msg.textContent=[t,lookupWarning].filter(Boolean).join(' ');msg.className=msg.textContent?'note':''}
async function api(path,method='GET',data,revision=s?.revision){
 const h={'X-Logistics-Request':'1'};if(revision)h['If-Match']=String(revision);
 let body;if(data instanceof FormData)body=data;else if(data){h['Content-Type']='application/json';body=JSON.stringify(data)}
 const action=operation(path,method);
 let r;
 try{r=await fetch('/api/shipments'+path,{method,headers:h,body})}
 catch{throw Error(action+' — connection interrupted. Check the shipment status before retrying.')}
 if(path===''&&method==='GET'&&r.ok)signedInUser=decodeURIComponent(r.headers.get('X-Logistics-User')||'');
 return shipmentResponse(r,action)
}
function home(){
 tabState={};
 app.innerHTML=projectHome(rows,btn);
 const search=app.querySelector('#find-project');
 if(search)search.oninput=()=>{for(const tr of app.querySelectorAll('[data-search]'))tr.hidden=!tr.dataset.search.includes(search.value.toLowerCase().trim())};
}
function syncRow(){
 if(!s?.id)return;
 const {id,orderNo,project,projectCode,dispatch,consignee,destination,kind,branchOf,branchRef,branchType,parentId,stage,createdBy,revision}=s;
 const row={id,orderNo,project,projectCode,dispatch,consignee,destination,kind,branchOf,branchRef,branchType,parentId,stage,createdBy,revision,delivery:s.delivery||1,truckCount:s.trucks.length};
 rows=[row,...rows.filter(r=>r.id!==s.id)];
}
const receiptKeys=['transportMode','clearingFrom','clearingTo'];
function receiptDropdown(k,truck,index){
 const value=truck[k]||s[k]||'';
 const values=[...new Set([...suggested(k),s[k],...s.trucks.map(t=>t[k])].filter(Boolean))];
 return '<label>'+esc(labels[k])+'<select data-receipt-key="'+k+'" data-truck-index="'+index+'"><option value="">Select…</option>'+
  values.map(v=>'<option value="'+esc(v)+'" '+(value===v?'selected':'')+'>'+esc(v)+'</option>').join('')+
  '<option data-add-value>Add new…</option></select></label>';
}
function mainFirst(draw){
 return truckRoster(s).sort((a,b)=>Number(a.isSample)-Number(b.isSample))
  .map(({truck,index,label})=>draw(truck,index,label)).join('');
}
function providerSection(){
 if(!s.id)return '';
 return '<details class="panel" data-fold="providers" data-shipment="'+esc(s.id)+'"><summary>Logistics providers &amp; quotations</summary>'+
 '<p><a href="/providers.html?outbound='+encodeURIComponent(s.id)+'">+ New outbound comparison</a></p>'+
 '<small>Uses the saved delivery. Save truck changes first. Reopen this section to refresh.</small><div data-awards></div></details>';
}
app.addEventListener('toggle',async ev=>{
 const section=ev.target;
 if(!section.open||section.dataset.fold!=='providers')return;
 const panel=section.querySelector('[data-awards]');
 panel.textContent='Loading quotations…';
 try{
  const response=await fetch('/api/providers/outbound/'+section.dataset.shipment);
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Could not load quotations.');
  const amount=v=>v==null?'—':(v/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  panel.innerHTML=data.quotes.length?'<div class="scroll"><table><thead><tr><th>Request</th><th>Status</th><th>Coverage</th><th>Provider</th><th>Quotation</th><th>ERP LPO ref.</th><th>Estimate AED</th><th>Actual AED</th></tr></thead><tbody>'+
   data.quotes.map(q=>'<tr><td><a href="/providers.html?quote='+encodeURIComponent(q.id)+'">'+esc(q.title)+'</a></td><td>'+esc(q.stage)+'</td><td>'+
   (q.current?'':'<strong>Review changed delivery</strong><br>')+(q.trucks.map(t=>esc(t.label+' · '+t.plate)).join('<br>')||'Whole delivery')+'</td><td>'+esc(q.provider||'—')+'</td><td>'+esc(q.ref||'—')+'</td><td>'+esc(q.lpo||'—')+'</td><td>'+amount(q.estimate)+'</td><td>'+amount(q.actual)+'</td></tr>').join('')+'</tbody></table></div>':'<p>No quotations linked to this delivery.</p>';
 }catch(err){panel.textContent=err.message}
},true);
function fleetStatus(){
 const roster=truckRoster(s);
 if(!roster.length)return '';
 const main=roster.filter(r=>!r.isSample),sample=roster.filter(r=>r.isSample);
 const progress=list=>s.stage==='Draft'||s.stage==='Issued'?list.length:
  list.filter(r=>r.truck.status==='Delivered').length+' of '+list.length+' delivered';
 return '<p><strong>Main trucks · '+progress(main)+'</strong> &nbsp; | &nbsp; Sample trucks · '+progress(sample)+'</p>';
}
function mapFields(base,object,selectKey,title,choices,textKey,caption){
 return '<div class="grid"><label>'+title+'<select data-path="'+base+selectKey+'">'+options(['',...choices],object[selectKey])+'</select></label>'+
  '<label>'+caption+'<input maxlength="240" data-path="'+base+textKey+'" value="'+esc(object[textKey])+'"></label></div>';
}
function truck(t,i,label){
 const path='trucks.'+i+'.';
 const loads=t.loads.map((load,j)=>{
  const prefix=path+'loads.'+j+'.', id=i+','+j;
  const choice=s.lines.map((l,n)=>'<option value="'+n+'" '+(load.line===n?'selected':'')+'>'+esc((n+1)+' · '+(l.sample?'Sample · ':'')+l.ref+' '+l.description)+'</option>').join('');
  const keys=['drawing','pallet','dimensions','netKg','grossKg','partDescription'];
  function packFields(part,base){
   return packageInputs(part,base)+mapFields(base,part,'stackable','Stackable?',stackOptions,'mapPosition','Map position (e.g. 03 Left, lower)');
  }
  function packageInputs(part,base){
   if(!s.lines[load.line]?.sample)return grid(keys,part,base);
   part.packageType ||= part.pallet?'Pallet':'Box';
   return '<div class="grid">'+field('drawing',part.drawing,base+'drawing')+
    '<label>Packaging type<select data-path="'+base+'packageType">'+options(packagingTypes,part.packageType)+'</select></label>'+
    '<label>Package no. (optional)<input data-path="'+base+'pallet" value="'+esc(part.pallet)+'"></label>'+
    keys.slice(2).map(k=>field(k,part[k],base+k)).join('')+'</div>';
  }
  const parts=(load.parts||[]).map((part,k)=>'<fieldset><legend>Part '+(k+2)+'</legend>'+packFields(part,prefix+'parts.'+k+'.')+btn('dropPart','Remove part',id+','+k)+'</fieldset>').join('');
  return '<div class="load"><div class="grid"><label>Order line<select data-path="'+prefix+'line">'+choice+'</select></label>'+field('qty',load.qty,prefix+'qty')+(Number(s.lines[load.line]?.partCount)>0?field('percent',load.percent,prefix+'percent'):'')+field('packUom',load.packUom,prefix+'packUom')+'</div><fieldset><legend>Part 1</legend>'+packFields(load,prefix)+'</fieldset>'+parts+'<div class="actions">'+btn('part','Add packing part',id)+btn('dropLoad','Remove allocation',id)+'</div></div>'
 }).join('');
 return '<details class="panel" data-fold="truck-'+i+'"><summary>'+label+(t.plate?' · '+esc(t.plate):'')+'</summary>'+grid(['plate','driver','phone','type','dispatch'],{...t,dispatch:t.dispatch||s.dispatch},path)+mapFields(path,t,'opening','Truck opening',openings,'openingNote','Door or access notes')+'<fieldset><legend>Truck map</legend><a href="/Truck-Mapping-Template.xlsx" download>Download Excel template</a><label>Import map for this truck (.xlsx)<input type="file" data-truck-map="'+i+'" accept=".xlsx"></label><small>Enter this plate in I4. Assign packages before importing. Review the matches before applying.</small></fieldset>'+btn('allocation-template','Download truck allocation CSV template',i)+'<label>Import truck allocation CSV<input type="file" data-allocation-csv="'+i+'" accept=".csv,text/csv"></label>'+loads+'<fieldset><legend>Truck document details</legend>'+grid([...truckNumberFields,'pieces'],t,path)+'</fieldset><div class="actions">'+btn('load','Assign order line',i)+btn('dropTruck','Remove truck',i)+'</div><fieldset><legend>Delivery receipt details</legend>'+'<div class="grid">'+receiptKeys.map(k=>receiptDropdown(k,t,i)).join('')+'</div>'+'</fieldset></details>' 
}
let past=null;
function summaryPanel(){
 return app.querySelector('#draft-balance');
}
function balance(){
 const controls='<div class="actions">'+btn('summary-excel','Download Excel','',true)+btn('summary-refresh','Refresh summary')+'</div>';
 if(!s.id)return controls+fullTable(matrix([s],s));
 if(past?.current!==s){
  past={current:s};
  void refreshSummary();
 }
 if(past.error)return controls+'<p role="alert">'+esc(past.error)+' Full summary unavailable. Export paused.</p>';
 if(!past.series)return controls+'<p>Loading all deliveries…</p>';
 try{
  return controls+'<p class="muted">All deliveries in this order series, including draft allocations. Viewing D'+esc(s.delivery||1)+'. Updated '+esc(past.time)+' Dubai time.</p>'+fullTable(matrix(past.series,s));
 }catch{return controls+'<p role="alert">Order lines could not be matched across deliveries. Check delivery history before exporting.</p>'}
}
async function refreshSummary(download=false){
 if(!s)return;
 const current=s,state=past?.current===s?past:(past={current:s});
 if(state.pending&&!download)return;
 const token=state.pending={};
 try{
  const series=await readSeries(current,api,state.series);
  if(current!==s||state!==past||token!==state.pending)return;
  const model=matrix(series,current);
  state.error='';state.series=series;state.time=dubaiTime(new Date());
  if(download){
   const url=URL.createObjectURL(workbook(model,dirty||!s.id));
   const a=document.createElement('a');
   a.href=url;a.download='Order-summary-'+String(s.projectCode||s.orderNo||'Draft').replace(/[^a-z0-9_.-]/gi,'_')+'.xlsx';
   a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
 }catch(error){
  if(token===state.pending)state.error=error.message;
 }finally{
  if(state===past&&current===s&&token===state.pending){
   state.pending=null;
   const panel=summaryPanel();
   if(panel){
    const old=panel.querySelector('.truck-summary');
    const left=old?.scrollLeft||0,top=old?.scrollTop||0;
    panel.innerHTML=balance();
    const next=panel.querySelector('.truck-summary');
    if(next){next.scrollLeft=left;next.scrollTop=top}
   }
  }
 }
}
function checkOpenSummary(){
 if(!busy&&!document.hidden&&s?.id&&app.querySelector('details[data-fold="balance"][open]'))void refreshSummary();
}
app.addEventListener('toggle',e=>{if(e.target.dataset?.fold==='balance'&&e.target.open)checkOpenSummary()},true);
window.addEventListener('focus',checkOpenSummary);
if(typeof window.setInterval==='function')window.setInterval(checkOpenSummary,45000);

function lineEditor(l,i){
 const prefix='lines.'+i+'.';
 return '<div class="load">'+grid(l.sample?[...columns,'descriptionAr','declared']:[...columns,'descriptionAr','netAmount','partCount'],l,prefix)+(l.sample?'<label><input type="checkbox" data-path="'+prefix+'foc" '+(l.foc?'checked':'')+'> Free of charge</label>':'')+btn('dropLine',l.sample?'Remove sample':'Remove line',i)+'</div>'
}
const titles={letterheadImage:'Letterhead',stampImage:'Company stamp',signatureImage:'Staff signature'};
function artworkControls(){
 return '<details class="panel" data-fold="art"><summary>Document artwork and signature</summary><div class="grid">'+Object.entries(titles).map(([key,title])=>'<label>'+title+'<select data-path="'+key+'"><option value="">'+(key==='letterheadImage'?'SMME Letterhead (default)':'Leave blank')+'</option>'+artwork.filter(a=>a.kind===key).map(a=>'<option value="'+esc(a.key)+'" '+(a.key===s[key]?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label>').join('')+'</div><form id="upload-artwork"><div class="grid"><label>Artwork type<select name="kind">'+Object.entries(titles).map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('')+'</select></label><label>Display name / staff name<input name="name" maxlength="100" required></label><label>Artwork file (PDF letterhead, PNG or JPEG)<input name="file" type="file" accept=".pdf,image/png,image/jpeg" required></label></div><p>Upload a single-page PDF for a letterhead. Use PNG or JPEG for a stamp or signature.</p><button>Upload to artwork library</button></form></details>'
}
let combined=false;
let checkedTrucks=new Set([0]);
function truckSelection(){
 return '<fieldset><legend>Trucks to print</legend>'+mainFirst((t,i,label)=>
  '<label><input type="checkbox" data-print-truck="'+i+'" '+(checkedTrucks.has(i)?'checked':'')+'> '+label+(t.plate?' · '+esc(t.plate):'')+'</label>')+'</fieldset>';
}
function selectedIndexes(){
 const indexes=s.trucks.map((_,i)=>i).filter(i=>checkedTrucks.has(i));
 if(!indexes.length&&s.stage==='Draft')revealField(app.querySelector('[data-print-options]'));
 if(!indexes.length)throw Error('Select at least one truck to preview or print.');
 return indexes;
}
function officeControls(){
 const kinds=[2,1,3,...(['Draft','Issued'].includes(s.stage)?[0]:[])];
 return '<fieldset><legend>Word and Excel</legend><label>Document<select id="office-kind">'+kinds.map(n=>'<option value="'+n+'">'+(docs[n]||'Delivery receipt')+'</option>').join('')+'</select></label><label>Office layout<select id="office-layout"><option value="native">Editable Word tables / Excel cells with artwork</option><option value="exact">Print only • fixed page image (not editable)</option><option value="plain">Editable tables • no artwork</option></select></label><div class="actions">'+btn('word' ,'Download Word (.docx)')+btn('excel','Download Excel (.xlsx)')+'</div><small>Edit text directly in the table or cells. The letterhead, stamp and signature remain images. Layout may shift. Share only with authorized recipients. Check edits in Print Preview. Loading lists use plain tables. Exports do not register numbers or update saved records.</small></fieldset>';
}
function languageControl(){return truckSelection()+'<label>Document grouping<select id="print-group"><option value="separate">Separate documents per truck</option><option value="combined" '+(combined?'selected':'')+'>One consolidated set for checked trucks</option></select></label><label>Print language<select id="print-language"><option value="en">English</option><option value="ar" '+(printLanguage==='ar'?'selected':'')+'>العربية</option></select></label>'+
 (['Draft','Issued'].includes(s.stage)?btn('print','Print loading list',0):'')+
 '<p><a href="/Truck-Mapping-Template.xlsx" download>Download truck map (Excel)</a> · Import each sheet in Draft under Truck allocations. To keep the original file, attach it under Delivery documents as Truck map. Loading lists print in English.</p>'+officeControls()}
function output(s,n,idx){return n===3?receipt(s,printLanguage):n===0?documentHTML(s,n,idx):companyForm(s,n===2,printLanguage)}
function editor(){const separate=s.branchType==='Sample';return choiceLists()+'<section class="panel" data-main><h2>Delivery details</h2>'+grid(s.parentId||s.branchOf?['project','manager','customer','kind',...(s.parentId?[]:['currency']),'dispatch','eta']:['orderNo','projectCode','project','manager','customer','kind','currency','dispatch','eta'],s)+'</section><details '+(separate?'open ':'')+'data-fold="shipping"><summary>Shipping and document details</summary><div data-shipping-main>'+
 '<fieldset><legend>Invoice and packing list header</legend>'+grid(['consignee','contact','shipper','po','invoiceLPO','clientNo','orderDate','issued','destination','terms','goods'],s)+'</fieldset>'+
 '<fieldset><legend>Invoice payment and VAT</legend>'+grid(['payment','reverseCharge','vatRate'],s)+'</fieldset>'+
 '<fieldset><legend>Origin and packing details</legend>'+grid(['originText','summaryHS'],s)+'</fieldset>'+
 '<fieldset><legend>Delivery receipt</legend>'+grid(['originals'],s)+'</fieldset>'+
 '</div><details data-fold="shipping-ar"><summary>Arabic print fields</summary>'+grid(['consigneeAr','shipperAr','customerAr','destinationAr','termsAr','goodsAr','originAr','wordsAr'],s)+'</details></details>'+(separate?'':'<details class="panel" data-fold="lines"><summary>Order lines</summary>'+(s.parentId?'<p>Order lines are inherited. See Order summary for balances.</p>':'<p><a href="/sample.csv" download>Download CSV template</a></p><label>Import CSV<input type="file" id="csv" accept=".csv,text/csv"></label>'+s.lines.map((l,i)=>l.sample?'':lineEditor(l,i)).join('')+btn('line','Add order line'))+'</details><details class="panel" data-fold="balance"><summary>Order summary</summary><div id="draft-balance">'+balance()+'</div></details>')+'<details '+(separate?'open ':'')+'class="panel" data-fold="samples"><summary>Delivery samples</summary>'+s.lines.map((l,i)=>l.sample?lineEditor(l,i):'').join('')+btn('sample','Add sample')+'</details><details class="panel" data-fold="trucks"><summary>Truck allocations</summary>'+'<div class="grid truck-bases">'+(separate?'':field('numberBase',s.numberBase))+field('sampleNumberBase',s.sampleNumberBase)+'</div>'+'<p>Main and sample trucks start at 1 for each delivery. Mixed loads count as main trucks. Document numbers remain editable.</p>'+mainFirst(truck)+'<div class="actions">'+(separate?'':btn('truck','Add main truck','',true))+btn('sampleTruck','Add sample truck')+'</div>'+'</details>'+artworkControls()+'<section class="panel" data-print-options>'+languageControl()+'<div class="actions">'+btn('preview','Preview packing list',1)+btn('preview','Generate invoice · Preview',2)+btn('preview','Preview delivery receipt',3)+'</div></section><div class="actions">'+btn('save','Save draft','',true)+(s.id?btn('issue','Issue documents')+btn('dispatch','Dispatch delivery'):'')+'</div>'}
function tracking(){return '<section class="panel"><h2>'+esc(s.project)+'</h2><p>'+esc(s.customer)+' · '+esc(s.destination)+'</p><p>Dispatch '+esc(displayDate(s.dispatch))+' · Expected arrival '+esc(displayDate(s.eta)||'—')+'</p><div class="actions">'+docs.map((d,i)=>btn('print',d,i)).join('')+'</div></section>'+mainFirst((t,i,label)=>'<section class="panel"><div class="bar"><h2>'+label+' · '+esc(t.plate)+'</h2><span class="tag">'+esc(t.status)+'</span></div><p>'+esc([t.driver,t.phone,t.type].filter(Boolean).join(' · '))+'</p>'+btn('loading','Print truck loading list',i)+(t.pod?' <a href="/api/shipments/'+s.id+'/pod/'+i+'">Download delivery proof</a>':'')+(t.status!=='Delivered'?'<form data-truck="'+i+'"><div class="grid"><label>Status<select name="status">'+options(['In transit','At border','Detained','Offloading','Delivered'],t.status)+'</select></label><label>Tracking note<input name="note" maxlength="1000"></label><label>Proof for delivery (PDF, JPEG, PNG)<input type="file" name="proof" accept=".pdf,.jpg,.jpeg,.png"></label></div><button class="primary">Save truck update</button></form>':'')+'</section>')+'<section class="panel"><h2>Shipment history</h2>'+s.events.slice().reverse().map(e=>'<p><b>'+esc(e.plate?[truckRoster(s).find(r=>r.truck.plate===e.plate)?.label,e.plate].filter(Boolean).join(' · '):s.orderNo)+' · '+esc(e.status)+'</b><br>'+esc(e.note)+'<br><small>'+esc(dubaiTime(e.at))+' · '+esc(e.actor)+'</small></p>').join('')+'</section>'}
let tabState={};
function outboundTabs(){
 if(!app.ownerDocument)return;
 const q=selector=>app.querySelector(selector);
 const fold=name=>q('[data-fold="'+name+'"]');
 const shipping=fold('shipping'),trucks=fold('trucks'),project=fold('project');
 const draft=s.stage==='Draft';
 const first=q('[data-tab-start]');
 const main=q('[data-main]');
 const files=q('[data-attachments]');
 if(files&&q('[data-customs-link]'))files.append(q('[data-customs-link]'));
 tabs(app,'Outbound sections',[
  ['Project',project],['Main',main],['Shipping',shipping],['Order lines',fold('lines')],['Order summary',fold('balance')],
  ['Samples',fold('samples')],['Truck allocations',trucks],['Artwork & signature',fold('art')],
  ['Print',q('[data-print-options]')],['Documents',files],
  ['Providers',fold('providers')],['History',fold('history')]
 ],tabState,'outbound',first);
 if(shipping)tabs(shipping,'Shipping fields',[['Document details',q('[data-shipping-main]')],['Arabic print fields',fold('shipping-ar')]],tabState);
 if(files)tabs(files,'Attachments',[['Project documents',q('[data-files="project"]')],['Delivery documents',q('[data-files="delivery"]')]],tabState);
 if(project)tabs(project,'Project monitoring',[['Deliveries',project.querySelector('.scroll')],['Add linked work',project.querySelector('details')]],tabState);
 if(trucks){
  const nodes=direct(trucks,'details');
  const controls=direct(trucks,'.actions')[0];
  if(controls&&nodes.length)nodes[0].before(controls);
  tabs(trucks,'Allocated trucks',nodes.map(el=>[el.querySelector('summary').textContent,el,el.dataset.fold]),tabState,'vehicle');
 }
 if(!draft&&main&&s.stage!=='Issued'){
  const tracked=direct(main,'section');
  if(tracked.length>1)tabs(main,'Delivery tracking',tracked.map((el,i)=>[i?el.querySelector('h2').textContent:'Overview',el,String(i)]),tabState);
 }
}
function render(){if(!s){past=null;return home()}
 if(tabState.stage&&tabState.stage!==s.stage)tabState={};tabState.stage=s.stage;
 if(s.stage==='Draft'){
  const priorNumbers=s.trucks.map(t=>truckNumberFields.map(k=>t[k]||''));
  alignSampleNumbers(s);
  if(s.id&&s.trucks.some((t,i)=>truckNumberFields.some((k,j)=>(t[k]||'')!==priorNumbers[i][j])))dirty=true;
  for(const t of s.trucks)for(const a of t.loads){
   if(!s.lines[a.line]?.sample)for(const part of [a,...(a.parts||[])])delete part.packageType;
  }
 }
 if(s.stage==='Draft')s.trucks.forEach((t,i)=>{
  
  if(s.trucks.length===1&&t.pieces===undefined&&s.pieces){t.pieces=s.pieces;dirty=true}
 });
app.innerHTML=btn('back','← All projects')+'<div class="bar"><div><h1>'+esc(s.orderNo||'New shipment')+'</h1><span class="tag">'+esc(s.stage)+'</span></div>'+(s.id?btn('reload','Reload shipment')+btn('delete','Move to Recycle Bin'):'')+'</div>'+'<p>'+esc(s.branchType?s.branchType+' · '+s.branchRef+' · ':'')+'Delivery '+esc(s.delivery||1)+' · Created by: <strong>'+esc(s.createdBy||'Not recorded')+'</strong></p>'+fleetStatus()+'<span hidden data-tab-start></span>'+returnHistory()+projectPanel(rows,s,btn)+(s.id?'<section class="panel" data-attachments>'+documentPanels(s)+'</section>':'')+ (s.id?'<p data-customs-link><a class="link" href="/customs.html?outbound='+encodeURIComponent(s.id)+'">Customs &amp; attestation</a></p>':'')+providerSection()+(s.stage==='Draft'?editor():'<details class="panel" data-fold="balance"><summary>Order summary</summary><div id="draft-balance">'+balance()+'</div></details>'+'<div data-main>'+lockedView()+'</div>');outboundTabs();if(s.id)connectFiles(app,s.id,run);if(s.stage==='Draft')for(const path of missingFields(s))app.querySelector('[data-path="'+path+'"]')?.setAttribute('aria-invalid','true')}
function returnHistory(){
 const changes=(s.events||[]).filter(e=>e.status==='Returned to draft');
 if(!changes.length||!['Draft','Issued'].includes(s.stage))return '';
 return '<details data-fold="history"><summary>Document history</summary>'+changes.reverse().map(e=>'<p>Returned to draft by '+esc(e.actor)+' · '+esc(dubaiTime(e.at))+'</p>').join('')+'</details>';
}
function lockedView(){
 const controls=(s.stage==='Issued'?btn('reopen','Return to draft')+btn('send','Dispatch delivery'):'');
 const view=s.stage==='Issued'?'<section class="panel"><h2>Issued documents</h2>'+btn('print','Packing list',1)+btn('print','Commercial invoice',2)+'</section>':tracking();
 return languageControl()+(s.snapshot&&s.trucks.length>1?'<a href="/api/shipments/'+esc(s.id)+'/documents" download="issued-documents.json">Download original documents (JSON archive)</a>':'')+btn('print','Delivery receipt',3)+(s.stage==='Issued'?'<section class="panel"><h2>Dispatch details</h2>'+field('dispatch',s.dispatch)+mainFirst((t,i,label)=>'<div class="load"><h3>'+label+' · '+esc(t.plate)+'</h3>'+grid(['driver','phone','type'],t,'trucks.'+i+'.')+'</div>')+'</section>':'')+'<div class="actions">'+controls+'</div>'+view
}
function checkDocument(dispatch=false){
 validateDates(app);
 const paths=missingFields(s,dispatch);
 for(const input of app.querySelectorAll('[aria-invalid]'))input.removeAttribute('aria-invalid');
 for(const path of paths){
  const input=app.querySelector('[data-path="'+path+'"]');
  if(!input)continue;
  input.setAttribute('aria-invalid','true');

 }
 if(paths.length){const first=app.querySelector('[aria-invalid]');revealField(first);setTimeout(()=>{if(first?.isConnected)first.focus()},0);throw Error('Complete the fields marked in red before generating the document.')}
 // Price normalization happens on the outgoing copy and on the server.
 if(!s.trucks.some(t=>t.loads.length)){revealField(app.querySelector('[data-fold="trucks"]'));throw Error('Assign at least one order line to a truck before generating documents.')}
}
async function saveDraft(){
 validateDates(app);
 const payload=structuredClone(s);
 for(const line of payload.lines)line.price=unitPrice(line.price);
 if(!payload.parentId&&payload.lines.some(l=>l.sample)&&payload.lines[0]&&!payload.lines[0].sample&&!payload.lines[0].ref&&!payload.lines[0].description&&!payload.trucks.some(t=>t.loads.some(a=>a.line===0))){
  payload.lines.shift();payload.trucks.forEach(t=>t.loads.forEach(a=>a.line--))
 }
 s=await api(s.id?'/'+s.id:'',s.id?'PUT':'POST',payload);dirty=false;syncRow();
 await refreshChoices()
}
async function printDoc(n,idx,clean=false,format='',source=s){
 const s=source;
 if(!s.snapshot&&(n===1||n===2)){const {readyArtwork}=await import('./forms.js');await readyArtwork()}
 const indexes=idx==null?selectedIndexes():[idx];
 const slot=printLanguage==='ar'?n+1:n===3?5:n-1;
 let archive=null,renderIssued;
 if(s.snapshot&&n>0){
  const response=await fetch('/api/shipments/'+s.id+'/documents?compact=1',{headers:{'X-Logistics-Request':'1'}});
  if(response.ok&&response.headers.get('content-type')?.startsWith('application/octet-stream')){
   const module=await import('./issued-v1.js');
   archive=module.readIssued(await response.arrayBuffer());
   renderIssued=module.issuedSheet;
  }else archive=await shipmentResponse(response,'Load issued documents');
 }
 const legacy=Array.isArray(archive)&&s.trucks.length>1;
 if(legacy&&indexes.length!==s.trucks.length)throw Error('This older delivery has one combined document. Select every truck to reprint the issued original.');
 if(legacy&&!confirm('Print the original combined document for all trucks?'))return;
 const combine=n!==0&&combined&&indexes.length>1;
 let refs;
 if(n===0){
  if(indexes.some(i=>!s.trucks[i]?.loads.length))throw Error('Assign items to each selected truck before printing the loading list.');
  const path='/'+s.id+'/print-register';
  const history=s.id?await api(path):[];
  const scope=indexes.join(',');
  let suggestion='';
  if(s.id&&combined&&indexes.length>1&&!history.some(r=>r.kind===1&&r.scope===scope)){
   const sequence=await api(path+'?sequence=1&scope='+scope);
   if(sequence.base)suggestion=sequence.base+'.'+String(sequence.next).padStart(2,'0');
  }
  refs=loadingNumbers(s,indexes,combined,history,suggestion);
 }
 const pages=(legacy||combine?[0]:indexes).map((i,j)=>{
  if(renderIssued)return renderIssued(archive,combine?indexes:[i],slot);
  if(combine&&!legacy){
    if(archive){
      const offset=archive.groups?.[indexes.join(',')];
      if(offset==null)throw Error('This truck combination was not archived at issue. Select the original group or print separate truck documents.');
      return archive.sheets[offset+slot];
    }
    return output(combinedShipment(clean?{...s,stage:'Print'}:s,indexes),n);
  }
  if(!archive)return n===0?documentHTML(s,0,i,refs[j]):output(truckShipment(clean?{...s,stage:'Print'}:s,i),n);
  if(archive.format==='truck-v1')return archive.sheets[6*i+slot];
  return archive[slot];
 });
 if(pages.some(page=>!page))throw Error('This print option is unavailable in the issued archive.');
 const numbered=n>0&&pages.every(page=>page.includes('data-manual-title='));
 const fragments=pages.map(page=>{const template=document.createElement('template');template.innerHTML=archive?printableArchive(page):page;return template.content});
 let entries=[];
 if(numbered){
  const path='/'+s.id+'/print-register',history=await api(path);
  const sequences=new Map();
  const scopes=combine?[indexes.join(',')]:indexes.map(String);
  const titles=printLanguage==='ar'?['','قائمة التعبئة رقم','الفاتورة التجارية رقم','إيصال التسليم رقم']:['','Packing List No.','Commercial Invoice No.','Delivery Receipt No.'];
  for(const [j,scope] of scopes.entries()){
   const sample=sampleDelivery(s,scope.split(',').map(i=>s.trucks[Number(i)]));
   if(!sequences.has(sample))sequences.set(sample,await api(path+'?sequence='+n+'&scope='+scope));
   const sequence=sequences.get(sample);
   const previous=history.filter(row=>row.kind===n&&row.scope===scope).at(-1);
   const trucks=scope.split(',').map(i=>truckRoster(s)[Number(i)].label).join(', ');
   const truckNumber=scope.includes(',')?'':s.trucks[Number(scope)]?.[['','packingNo','invoiceNo','receiptNo'][n]];
   const suggested=previous?.number||truckNumber||(sequence.base?sequence.base+'.'+String(sequence.next).padStart(2,'0'):'');
   const input=window.prompt((format?'Editable copy (number not reserved) · ':'')+titles[n]+' · '+trucks+' — enter your manual number. Keep the same number for a copy.',suggested);
   if(input===null)return;
   const number=input.trim();
   if(!number||number.length>60)throw Error('Enter a manual document number of 1–60 characters.');
   const suffix=number.slice(sequence.base.length+1);
   if(number.startsWith(sequence.base+'.')&&/^\d{1,12}$/.test(suffix))sequence.next=Math.max(sequence.next,Number(suffix)+1);
   entries.push({scope,number});
   for(const group of fragments[j].querySelectorAll('[data-manual-title]')){
    const text=group.querySelector('text');group.replaceChildren(text);
    text.textContent=titles[n]+' '+number;
    if(text.textContent.length>32){text.setAttribute('textLength',n===3?'365':'245');text.setAttribute('lengthAdjust','spacingAndGlyphs')}
   }
   const invoice=history.filter(row=>row.kind===2&&row.scope===scope).at(-1);
   if(n===3&&invoice)for(const group of fragments[j].querySelectorAll('[data-invoice-reference]')){
    const text=group.querySelector('text');if(text){group.replaceChildren(text);text.textContent=invoice.number}
   }
  }
 }
 if(format){
  const layout=document.querySelector('#office-layout').value;
  if(n&&layout==='native'){
   const {downloadNative}=await import('./office-native.js');
   await downloadNative(fragments,format,[docs[n]||'Delivery receipt',entries[0]?.number||s.orderNo].join(' '));
   return;
  }
  if(n&&layout!=='plain'){
   const {saveA4}=await import('./office-a4.js');
   await saveA4(fragments,format,layout,[docs[n]||'Delivery receipt',entries[0]?.number||s.orderNo].join(' '));
   return;
  }
  const {downloadOffice}=await import('./office.js');
  downloadOffice(fragments,format,[docs[n]||'Delivery receipt',entries[0]?.number||refs?.[0]||s.orderNo].join(' '));
  return;
 }
 paper.replaceChildren(...fragments);
 const URLs=[...new Set([...paper.querySelectorAll('image')].map(el=>el.getAttribute('href')).filter(Boolean))];
 await Promise.all(URLs.map(src=>{const image=new Image();image.src=src;return image.decode()}));
 await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 if(numbered)await api('/'+s.id+'/print-register','POST',{kind:n,entries});
 window.print()
}
app.addEventListener('input',e=>{const p=e.target.dataset.path;if(!p)return;e.target.removeAttribute('aria-invalid');if(p==='numberBase'||p==='sampleNumberBase'){
 const old={...s,trucks:s.trucks.map(t=>({...t}))};
 s[p]=e.target.value.trim();dirty=true;
 s.trucks.forEach((t,i)=>{for(const key of truckNumberFields){
   if(sampleDelivery(s,[t])!==(p==='sampleNumberBase'))continue;
   if(!t[key]||t[key]===nextTruckNumber(old,key,i)){
    t[key]=nextTruckNumber(s,key,i);
    const input=app.querySelector('[data-path="trucks.'+i+'.'+key+'"]');if(input)input.value=t[key];
   }
 }});
 return
}const keys=p.split('.'),key=keys.pop();const o=keys.reduce((a,k)=>a[k],s);o[key]=e.target.dataset.uaeDate!==undefined?(isoDate(e.target.value)??e.target.value):e.target.type==='checkbox'?e.target.checked:key==='line'?Number(e.target.value):e.target.value;dirty=true;const summary=document.querySelector('#draft-balance');if(summary&&['qty','line','ref','description','percent','partCount','plate','dispatch','price','netAmount','currency','project','projectCode','orderNo','destination'].includes(key))summary.innerHTML=balance()});
enableCalendars(window);
window.addEventListener('desk-before-logout',e=>{
 if(busy){e.preventDefault();return}
 if(dirty&&!confirm('Log out and discard unsaved shipment changes?'))e.preventDefault();
});
window.addEventListener('desk-signed-out',()=>{dirty=false});
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}});
app.addEventListener('change',async e=>{if(e.target.dataset.truckMap!==undefined){
 const input=e.target,file=input.files[0],i=Number(input.dataset.truckMap);
 if(!file)return;
 try{await run(async()=>{
  const shipment=s,truck=s.trucks[i];
  if(s.stage!=='Draft'||!truck)throw Error('Open a draft truck to import a map.');
  const {importMap}=await import('./truck-map.js');
  const result=await importMap(file,truck);
  if(!result)return;
  if(s!==shipment||s.stage!=='Draft'||s.trucks[i]!==truck)throw Error('Truck changed. Reopen the map.');
  Object.assign(truck,{opening:result.copy.opening,openingNote:result.copy.openingNote,loads:result.copy.loads});
  dirty=true;render();notice(result.count+' packages mapped for '+truck.plate+'. Save the draft to keep these changes.');
 })}finally{input.value=''}
 return
}if(e.target.hasAttribute('data-allocation-csv')){
 const input=e.target,file=input.files[0];if(!file)return;
 await run(async()=>{
  if(file.size>450000)throw Error('CSV exceeds 450 KB');
  const i=Number(input.dataset.allocationCsv),loads=importAllocations(await file.text(),s,i);
  if(repeatLoads(s.trucks[i].loads,loads)&&!confirm('Matching allocations already exist on this truck. Append the repeated loads anyway?'))return;
  s.trucks[i].loads.push(...loads);dirty=true;render();notice(loads.length+' allocations added to '+truckRoster(s)[i].label+'. Save the draft to keep them.');
 });input.value='';return
}if(e.target.dataset.path==='kind'||e.target.dataset.path?.endsWith('.line')||e.target.dataset.path?.endsWith('.partCount')){render();return}if(e.target.dataset.receiptKey){
 const select=e.target,key=select.dataset.receiptKey,truck=s.trucks[Number(select.dataset.truckIndex)];
 let value=select.value;
 if(select.selectedOptions[0]?.hasAttribute('data-add-value')){
   value=window.prompt('Enter '+labels[key])?.trim();
   if(!value){render();return}
 }
 truck[key]=value;dirty=true;render();return
}if(e.target.id==='print-group'){combined=e.target.value==='combined';return}if(e.target.hasAttribute('data-print-truck')){const i=Number(e.target.dataset.printTruck);if(e.target.checked)checkedTrucks.add(i);else checkedTrucks.delete(i);return}if(e.target.id==='print-language'){printLanguage=e.target.value;return}if(e.target.id==='shipper-choice'&&e.target.value!==''){s.shipper=suggested('shipper')[Number(e.target.value)];app.querySelector('[data-path="shipper"]').value=s.shipper;dirty=true;return}if(e.target.id!=='csv')return;
 const input=e.target,file=input.files[0];if(!file)return;
 try{await run(async()=>{
  if(file.size>450000)throw Error('CSV exceeds 450 KB');
  const imported=importLines(await file.text());
  const blank=s.lines.length===1&&!s.lines[0].ref&&!s.lines[0].description&&!s.trucks.length;
  const lines=blank?[]:s.lines;
  if(lines.length+imported.length>200)throw Error('An order can contain at most 200 lines.');
  const overlap=overlappingRefs(lines,imported);
  if(overlap.length&&!confirm('Repeated BOQ references: '+overlap.slice(0,6).join(', ')+'. This may duplicate a previous import and prevent allocation by reference. Append these rows anyway?'))return;
  s.lines=[...lines,...imported];dirty=true;render();notice(imported.length+' lines imported. Save the draft to keep them.');
 })}finally{input.value=''}
});
async function run(fn){if(busy)return;busy=true;app.inert=true;notice('');try{await fn()}catch(e){notice(e.message)}finally{busy=false;app.inert=false}}
app.addEventListener('click',e=>{
 const button=e.target.closest('[data-fill-path]');
 if(!button)return;
 const path=button.dataset.fillPath,key=path.split('.').at(-1);
 const input=app.querySelector('[data-path="'+path+'"]');
 input.value=suggested(key==='summaryHS'?'hs':key)[Number(button.dataset.fillIndex)];
 input.dispatchEvent(new Event('input',{bubbles:true}));
 button.closest('details').open=false;
 input.focus();
});
app.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;run(async()=>{const a=b.dataset.action,arg=b.dataset.arg,i=Number(arg);
 if(a==='summary-excel'||a==='summary-refresh'){await refreshSummary(a==='summary-excel');return}
 if(['back','reload','open'].includes(a)&&dirty&&!confirm('Discard unsaved changes?'))return;
 if(['next','new'].includes(a)&&dirty)throw Error('Save or reload your changes first.');
 if(['open','new','next'].includes(a))tabState={};
 if(['open','new','next','reload'].includes(a)){combined=false;checkedTrucks=new Set([0])}
 if(a==='delete'){
  if(!confirm('Move delivery '+(s.delivery||1)+' for '+s.orderNo+(s.branchType?' · '+s.branchType+' · '+s.branchRef:'')+' to the Recycle Bin? Only saved changes can be restored.'))return;
  await api('/'+s.id,'DELETE');dirty=false;rows=rows.filter(row=>row.id!==s.id);s=null;render();notice('Delivery moved to the Recycle Bin.');return
 }
 if(a==='back'){rows=await api('');s=null;dirty=false}
 if(a==='new'){await refreshChoices();s=fresh();dirty=false}
 if(a==='open'||a==='reload'){past=null;s=await api('/'+(a==='open'?arg:s.id));dirty=false;syncRow();await refreshChoices();rows=await api('')}
 if(a==='save'||a==='dispatch'||a==='issue'){
  if(a!=='save')checkDocument(a==='dispatch');
  await saveDraft();render();
  if(a!=='save'&&confirm(a==='issue'?'Issue and freeze both documents before dispatch?':'Dispatch this delivery and freeze its documents?')){const indexes=combined?selectedIndexes():[];s=await api('/'+s.id+'/'+a,'POST',indexes.length>1?{group:indexes}:{})}
  syncRow();notice(s.stage==='Draft'?'Draft saved.':s.stage==='Issued'?'Documents issued.':'Delivery dispatched.')
 }
 if(a==='reopen'){
  if(s.stage!=='Issued')return;
  if(!confirm('Return delivery '+(s.delivery||1)+' of '+s.orderNo+' to draft? This covers all trucks. Unsaved dispatch edits will be discarded. Replace any copies already shared after reissuing.'))return;
  s=await api('/'+s.id+'/return-to-draft','POST',{});
  dirty=false;past=null;paper.replaceChildren();syncRow();
  notice('Returned to draft. Check all trucks and document numbers before issuing again.');
 }
 if(a==='send'&&confirm('Dispatch this issued delivery?')){validateDates(app);s=await api('/'+s.id+'/dispatch','POST',{dispatch:s.dispatch,trucks:s.trucks.map(({driver,phone,type})=>({driver,phone,type}))});dirty=false;syncRow()}
 if(a==='next'){s=await api('/'+(arg||s.id)+'/next','POST');dirty=false;past=null;syncRow();rows=await api('')}
 if(a==='sample'){if(s.lines.length===1&&!s.lines[0].ref&&!s.lines[0].description&&!s.trucks.length)s.lines=[];s.lines.push({...blankLine(),sample:true,foc:true,declared:''});dirty=true}
 if(a==='line'){s.lines.push(blankLine());dirty=true}
 if(a==='dropLine'){if(s.trucks.some(t=>t.loads.some(l=>l.line===i)))throw Error('Remove allocations for this line first');s.lines.splice(i,1);s.trucks.forEach(t=>t.loads.forEach(l=>{if(l.line>i)l.line--}));dirty=true}
 if(a==='allocation-template'){
  const url=URL.createObjectURL(new Blob([allocationTemplate(s.lines)],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=truckRoster(s)[i].label.replaceAll(' ','-')+'-allocations.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return
 }
 if(a==='reverse-charge'){
  s.reverseCharge='Customer to account for VAT subject to reverse charge mechanism as per FTA, VAT Decree Law No. 8, Article 48';
  dirty=true;
 }
 if(a==='truck'||a==='sampleTruck'){
  tabState.vehicle='truck-'+s.trucks.length;tabState.outbound='Truck allocations';s.trucks.push({plate:'',driver:'',loads:[],sampleTruck:a==='sampleTruck'});dirty=true
 }
 if(a==='dropTruck'){if(!confirm('Remove this truck and its allocations?'))return;s.trucks.splice(i,1);checkedTrucks=new Set([...checkedTrucks].filter(k=>k!==i).map(k=>k>i?k-1:k));dirty=true}
 if(a==='load'){const t=s.trucks[i],samples=sampleDelivery(s,[t]);
  const line=s.lines.findIndex(l=>!!l.sample===samples);
  if(line<0)throw Error(samples?'Add a sample under Delivery samples first.':'Add an order line under Order lines first.');
  t.loads.push({line,qty:1});dirty=true}
 if(a==='word'||a==='excel'){
  const n=Number(document.querySelector('#office-kind').value);
  if(s.stage==='Draft'&&n)checkDocument();
  const copy=structuredClone(s);
  if(n&&s.stage==='Draft')for(const l of copy.lines)l.price=unitPrice(l.price);
  await printDoc(n,null,true,a,copy);return
 }
 if(a==='preview'){
  checkDocument();previewType=i;const dialog=document.querySelector('#draftPreview');
  dialog.querySelector('h2').textContent=(docs[i]||'Delivery receipt')+' · Draft preview';
  const indexes=selectedIndexes();
  const previewData={...s,lines:s.lines.map(l=>({...l,price:unitPrice(l.price)}))};
  const rendered=combined&&indexes.length>1?output(combinedShipment(previewData,indexes),i):indexes.map(index=>output(truckShipment(previewData,index),i)).join('');
  if(rendered.includes('>NaN<'))throw Error('Enter valid quantities and prices to preview the draft.');
  dialog.querySelector('.preview-pages').innerHTML=rendered;
  dialog.querySelector('.preview-note').textContent=i===1&&!s.trucks.some(t=>t.loads.length)?'Assign an order line to a truck to see its packing rows.':'';
  dialog.showModal();return
 }
 if(a==='part'||a==='dropPart'){
  const [ti,li,pi]=arg.split(',').map(Number),load=s.trucks[ti].loads[li];
  load.parts??=[];
  if(a==='part'){load.parts.push({drawing:load.drawing||''})}
  else if(confirm('Remove this packing part?'))load.parts.splice(pi,1);
  dirty=true
 }
 if(a==='dropLoad'){const [t,j]=arg.split(',').map(Number);s.trucks[t].loads.splice(j,1);dirty=true}
 if(a==='print'||a==='loading'){await printDoc(a==='loading'?0:i,a==='loading'?i:null);return}render()
})});
app.addEventListener('submit',e=>{e.preventDefault();const form=e.target;run(async()=>{const data=new FormData(form);
 if(form.id==='project-branch'){
  if(dirty)throw Error('Save or reload your current changes before adding a linked delivery.');
  s=await api('/'+form.dataset.root+'/branch','POST',Object.fromEntries(data),form.dataset.version);
  tabState={};combined=false;checkedTrucks=new Set([0]);past=null;dirty=false;syncRow();render();
  notice(s.branchType==='Sample'?'Sample draft created. Enter the invoice recipient, consignee and delivery address.':'Linked draft created. Enter the new order lines and check shipping details.');return
 }
 if(form.id==='upload-artwork'){
  let file=data.get('file');const kind=data.get('kind'),isHead=kind==='letterheadImage';
  const limit=(isHead?8:1)*1048576;
  if(!file?.size||file.size>limit)throw Error(isHead?'Choose a letterhead up to 8 MiB.':'Choose a stamp or signature up to 1 MiB.');
  if(isHead&&/\.pdf$/i.test(file.name))file=await (await import('./letterhead.js')).renderLetterhead(file);
  else if(!/\.(png|jpe?g)$/i.test(file.name))throw Error('Choose a single-page PDF letterhead or a PNG or JPEG image.');
  if(file.size>limit)throw Error('Rendered letterhead exceeds 8 MiB.');
  const image=await createImageBitmap(file);image.close();
  const response=await fetch('/api/shipments/artwork?'+new URLSearchParams({kind,name:data.get('name')}),{method:'POST',headers:{'X-Logistics-Request':'1'},body:file});
  const result=await response.json();if(!response.ok)throw Error(result.error);
  artwork.push(result);s[kind]=result.key;dirty=true;render();notice('Artwork uploaded. Save the draft to retain the selection.');return
 }
const f=data.get('proof');if(f&&!f.size)data.delete('proof');if(f?.size>8*1024*1024)throw Error('Maximum proof size is 8 MiB');s=await api('/'+s.id+'/events/'+form.dataset.truck,'POST',data);syncRow();render();notice('Truck update saved.')})});
const preview=document.querySelector('#draftPreview');
window.addEventListener('beforeprint',()=>{if(preview.open&&!attestationPrinting)paper.innerHTML=preview.querySelector('.preview-pages').innerHTML});
preview.querySelector('#attest').addEventListener('click',async e=>{
 const button=e.currentTarget;button.disabled=true;
 try{
  if(!s.trucks.some(t=>t.loads.length))throw Error('Pack at least one item before printing for attestation.');
  checkDocument();await saveDraft();render();attestationPrinting=true;
  await printDoc(previewType,null,true);
 }catch(error){preview.querySelector('.preview-note').textContent=error.message}
 finally{attestationPrinting=false;button.disabled=false}
});
preview.querySelector('#close-preview').addEventListener('click',()=>preview.close());
window.addEventListener('afterprint',()=>{attestationPrinting=false});
preview.addEventListener('close',()=>{attestationPrinting=false;preview.querySelector('.preview-pages').replaceChildren();paper.replaceChildren()});
run(async()=>{rows=await api('');render();const id=new URLSearchParams(globalThis.location?.search||'').get('record');if(id&&rows.some(r=>r.id===id)){s=await api('/'+id);syncRow();await refreshChoices();render()}else if(id)notice('Delivery unavailable. Refresh the dashboard.')});
