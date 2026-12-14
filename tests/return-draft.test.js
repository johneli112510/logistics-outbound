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
const back='/return-to-draft';
test('Issued returns to editable draft with original allocation and fresh reissue, audit and cleanup',async()=>{
 const {call,create,env}=setup(),a=await create(),p='shipments/'+a.id;
 await call(p+back,'POST',1,null,'staff',409);
 const first=await call(p+'/issue','POST',1);
 await call(p+back,'POST',1,null,'staff',409);
 const d=await call(p+back,'POST',2,{stage:'Delivered'});
 assert.equal(d.stage,'Draft');assert.equal(d.snapshot,null);assert.equal(d.issuedAt,null);
 assert.deepEqual(d.trucks,first.trucks);assert.equal(d.invoiceNo,first.invoiceNo);
 assert.equal(d.createdBy,'staff');assert.equal(d.events.at(-1).actor,'staff');
 assert.equal(d.events.at(-1).status,'Returned to draft');assert.ok(env.POD.get(first.snapshot));
 await call(p+'/documents','GET',0,null,'staff',404);
 await call(p+'/dispatch','POST',2,null,'staff',409);
 await call(p,'PUT',3,{...d,customer:'Corrected client'});
 const issued=await call(p+'/issue','POST',4);
 assert.notEqual(issued.snapshot,first.snapshot);
 assert.match(JSON.stringify(await call(p+'/documents')),/Corrected client/);
 await call(p,'DELETE',5);await call('recycle/outbound/'+a.id,'DELETE',6,null,'admin');
 assert.equal(env.POD.get(first.snapshot),null);assert.equal(env.POD.get(issued.snapshot),null);
});
test('Dispatch locks the delivery even for admin, stale requests and forged status',async()=>{
 const {call,create,env}=setup(),a=await create(),p='shipments/'+a.id;
 await call(p+'/issue','POST',1);
 const ready=await call(p+back,'POST',2);
 ready.destination='Dubai';ready.dispatch='2026-12-14';ready.trucks[0].driver='Driver';
 await call(p,'PUT',3,ready);await call(p+'/issue','POST',4);
 const transit=await call(p+'/dispatch','POST',5);
 assert.equal(transit.stage,'In transit');
 for(const rev of [5,6])await call(p+back,'POST',rev,{stage:'Issued'},'admin',409);
 assert.deepEqual(await call(p),transit);
 env.DB.prepare("UPDATE shipments SET body=json_set(body,'$.stage','Delivered') WHERE id=?").bind(a.id).run();
 await call(p+back,'POST',6,null,'staff',409);
});
test('Later partial stays intact while issued header is corrected',async()=>{
 const {call,create}=setup(),a=await create(),p='shipments/'+a.id;
 await call(p+'/issue','POST',1);
 const next=await call(p+'/next','POST',2);
 const d=await call(p+back,'POST',2);
 await call(p,'PUT',3,{...d,customer:'Revised'});
 d.trucks[0].loads[0].qty=2;
 await call(p,'PUT',4,d,'staff',409);
 assert.deepEqual(await call('shipments/'+next.id),next);
});
test('Issued button supports cancel, confirm and hides in draft and in transit',async()=>{
 const env=fixture(),events={};
 const app={querySelectorAll(){return []},querySelector(){return null},addEventListener(k,fn){events[k]=fn}};
 const other={replaceChildren(){},addEventListener(){},querySelector(){return other}};
 globalThis.window=other;
 globalThis.document={querySelector(k){return k==='#app'?app:other}};
 globalThis.fetch=async(url,opts={})=>worker.fetch(new Request('https://test.local'+url,{...opts,headers:{...opts.headers,Origin:'https://test.local','X-Logistics-Request':'1',Authorization:'Basic '+btoa('tester:local-test-only-password-123')}}),env);
 const wait=async()=>{for(let i=0;i<200&&app.inert;i++)await new Promise(r=>setTimeout(r,2));assert.equal(app.inert,false)};
 await import('../public/desk.js');await wait();
 const click=async(action,arg='')=>{events.click({target:{closest(){return {dataset:{action,arg}}}}});await wait()};
 const create=await fetch('/api/shipments',{method:'POST',body:JSON.stringify({...order,destination:'Dubai',dispatch:'2026-12-14',trucks:[{...order.trucks[0],driver:'Test'}]})});
 const id=(await create.json()).id;
 const post=async(op,rev)=>assert.equal((await fetch('/api/shipments/'+id+'/'+op,{method:'POST',headers:{'If-Match':String(rev)}})).status,200);
 await post('issue',1);await click('open',id);
 assert.match(app.innerHTML,/Return to draft/);
 globalThis.confirm=()=>false;await click('reopen');assert.match(app.innerHTML,/Return to draft/);
 globalThis.confirm=()=>true;await click('reopen');
 assert.match(app.innerHTML,/Save draft/);assert.match(app.innerHTML,/Returned to draft by tester/);
 assert.doesNotMatch(app.innerHTML,/data-action="reopen"/);
 await post('dispatch',3);await click('reload');
 assert.match(app.innerHTML,/Save truck update/);assert.doesNotMatch(app.innerHTML,/data-action="reopen"/);
});
