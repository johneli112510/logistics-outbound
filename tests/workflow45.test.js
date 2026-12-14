import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
const order={orderNo:'770-TEST',customer:'Shop',project:'Project',kind:'Export',currency:'AED',lines:[{qty:2,ref:'2.1',description:'Display',price:10,uom:'set'}],trucks:[{plate:'A1',loads:[{line:0,qty:1,pallet:'ME-01'}]}]};
function setup(){
 const env=fixture(),origin='https://test.local';
 env.STAFF_ADMIN='admin';
 env.STAFF_USERS=JSON.stringify({admin:'sample-admin',staff:'sample-staff'});
 async function call(path,method='GET',rev=0,body,user='staff',expected=200){
  const r=await worker.fetch(new Request(origin+'/api/'+path,{method,headers:{Authorization:'Basic '+btoa(user+':sample-'+user),Origin:origin,'If-Match':String(rev),'X-Logistics-Request':'1'},body:body?JSON.stringify(body):undefined}),env);
  const data=await r.json();assert.equal(r.status,expected,path+' '+(data.error||r.status));return data;
 }
 const create=()=>call('shipments','POST',0,order,'staff',201);
 return {env,call,create};
}
import {projects} from '../public/projects.js';
import {overlappingRefs,repeatLoads,allocationTemplate,importAllocations} from '../public/csv.js';
import {totals} from '../public/tracker-fields.js';
test('Completed work rejects new empty successors and leaves linked sample creation available',async()=>{
 const {call}=setup(),a=await call('shipments','POST',0,{...order,lines:[{...order.lines[0],qty:1}]},'staff',201);
 const p='shipments/'+a.id;
 await call(p+'/issue','POST',1);
 await call(p+'/next','POST',2,null,'staff',409);
 assert.equal((await call('shipments')).length,1);
 const sample=await call(p+'/branch','POST',2,{type:'Sample',ref:'S123'},'staff',201);
 assert.equal(sample.branchOf,a.id);
});
test('Malformed nested values and numbered dispatch paths do not modify a shipment',async()=>{
 const {call,create}=setup(),a=await create(),p='shipments/'+a.id;
 for(const bad of [{lines:[null]},{trucks:[null]},{trucks:[{loads:[null]}]},{trucks:[{loads:[{line:0,qty:1,parts:[null]}]}]}]){
  await call(p,'PUT',1,{...a,...bad},'staff',400);
 }
 await call(p+'/print-register','POST',1,{kind:1,entries:[null]},'staff',400);
 await call(p+'/dispatch/999','POST',1,null,'staff',404);
 assert.deepEqual(await call(p),a);
});
test('Each truck document kind rejects duplicate numbers regardless of case',async()=>{
 const {call,create}=setup(),a=await create(),p='shipments/'+a.id;
 for(const k of ['invoiceNo','packingNo','receiptNo']){
  await call(p,'PUT',1,{...a,trucks:['A','B'].map((plate,i)=>({plate,loads:[],[k]:i?' inv-1 ':'INV-1'}))},'staff',400);
 }
 const t={...a.trucks[0],invoiceNo:'A.01',packingNo:'A.01',receiptNo:'A.01'};
 await call(p,'PUT',1,{...a,trucks:[t]});
});
test('Last update uses newest linked record regardless of input order',()=>{
 const main={id:'a',updated:'2026-12-01'},next={id:'b',parentId:'a',updated:'2026-12-10'};
 for(const rows of [[main,next],[next,main]])assert.equal(projects(rows)[0].updated,next.updated);
});
test('CSV repeats are detected, escaped references round trip and ambiguous matches are named',()=>{
 assert.deepEqual(overlappingRefs([{ref:'2.10'}],[{ref:'2.1'},{ref:'2.10'},{ref:'1'},{ref:'1'}]),['2.10','1']);
 assert.equal(repeatLoads([{line:0,qty:1,pallet:'ME-01'}],[{line:0,qty:'1',pallet:'me-01'}]),true);
 assert.equal(repeatLoads([{line:0,qty:1,pallet:'ME-01'}],[{line:0,qty:1,pallet:'ME-02'}]),false);
 const s={lines:[{ref:'=1+2',qty:3}],trucks:[{loads:[]}]};
 const csv=allocationTemplate(s.lines).replace('",,','",1,');
 assert.ok(csv.includes("'=1+2"));assert.equal(importAllocations(csv,s,0)[0].line,0);
 s.lines=[{ref:'1.1',description:'Chair'},{ref:'1.1',description:'Desk'}];
 assert.throws(()=>importAllocations('boq_ref,qty\n1.1,1',s,0),/Chair.*Desk/);
});
test('Duty rounds half a fils correctly and respects the duty flag',()=>{
 assert.deepEqual(totals({amount:'0.70',rate:'1',duty:'Yes'}),{aed:.7,duty:.04});
 assert.deepEqual(totals({amount:'10000',rate:'3.675',duty:'yes'}),{aed:36750,duty:1837.5});
 assert.equal(totals({amount:'10000',rate:'3.675',duty:'No'}).duty,0);
});
test('Failed save leaves visible sample and allocation indexes intact, CSV blocks navigation and repeat append can be cancelled',async()=>{
 const ev={},posted=[],app={querySelector(){return null},querySelectorAll(){return []},addEventListener(k,f){ev[k]=f}};
 const stub={addEventListener(){},querySelector(){return stub}};
 globalThis.window=stub;globalThis.document={querySelector:k=>k==='#app'?app:k==='#draft-balance'?null:stub};
 const a={...order,id:'a',stage:'Draft',revision:1,events:[],lines:[{ref:'',description:'',uom:'pcs',price:'',qty:1},{...order.lines[0],sample:true}],trucks:[{plate:'Sample',loads:[{line:1,qty:1}]}]};
 globalThis.fetch=async(url,options={})=>{
  if(options.method==='PUT'){posted.push(JSON.parse(options.body));return Response.json({error:'Offline'},{status:503})}
  return Response.json(url.endsWith('/a')?a:url.endsWith('/shipments')?[a]:[]);
 };
 const wait=async()=>{for(let i=0;app.inert&&i<100;i++)await new Promise(r=>setTimeout(r,1));assert.equal(app.inert,false)};
 await import('../public/desk.js');await wait();
 const click=async(action,arg='')=>{ev.click({target:{closest:()=>({dataset:{action,arg}})}});await wait()};
 await click('open','a');await click('save');
 assert.equal(posted[0].trucks[0].loads[0].line,0);
 ev.input({target:{dataset:{path:'lines.1.description'},value:'Corrected',removeAttribute(){}}});
 await click('save');assert.equal(posted[1].lines[0].description,'Corrected');
 assert.equal(posted[1].trucks[0].loads[0].line,0);
 let resolve;
 const delayed=new Promise(r=>resolve=r);
 const csv={id:'csv',dataset:{},hasAttribute:()=>false,files:[{size:10,text:()=>delayed}]};
 const importing=ev.change({target:csv});
 assert.equal(app.inert,true);
 ev.click({target:{closest:()=>({dataset:{action:'back'}})}});
 let asked=false;globalThis.confirm=()=>{asked=true;return false};
 resolve('ref,description,hs,origin,uom,qty,price\n2.1,Display,X,UAE,set,1,10');
 await importing;assert.ok(asked);assert.equal(csv.value,'');
 await click('save');assert.equal(posted[2].lines.length,1);
});
test('Inbound draft protects back, logout and browser close until confirmed discard',async()=>{
 const events={},win={},app={addEventListener(k,fn){events[k]=fn}};
 globalThis.window={addEventListener(k,fn){win[k]=fn}};
 globalThis.document={querySelector:k=>k==='#inbound'?app:{}};
 globalThis.fetch=async()=>Response.json([]);
 await import('../public/inbound.js');
 const wait=async()=>{for(let i=0;app.inert&&i<100;i++)await new Promise(r=>setTimeout(r,1))};
 const click=action=>events.click({target:{closest:()=>({dataset:{action}})}});
 await wait();click('new');
 events.input({target:{form:{id:'plan',querySelector:()=>null}}});
 globalThis.confirm=()=>false;click('list');assert.match(app.innerHTML,/Save expected shipment/);
 let blocked=0;
 for(const key of ['beforeunload','desk-before-logout'])win[key]({preventDefault(){blocked++}});
 assert.equal(blocked,2);
 globalThis.confirm=()=>true;click('list');await wait();
 win.beforeunload({preventDefault(){blocked++}});assert.equal(blocked,2);
});
