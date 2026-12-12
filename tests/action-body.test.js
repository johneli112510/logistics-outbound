import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';

async function scenario(){
 const env=fixture(),origin='https://test.local';
 const headers={Origin:origin,Authorization:'Basic '+btoa('tester:local-test-only-password-123'),'X-Logistics-Request':'1','Content-Type':'application/json'};
 async function post(path,body,revision=1){
  const r=await worker.fetch(new Request(origin+'/api/shipments'+path,{method:'POST',headers:{...headers,'If-Match':String(revision)},body}),env);
  return {status:r.status,value:await r.json()};
 }
 const data={orderNo:'TEST-30',numberBase:'770-TEST',sampleNumberBase:'771-TEST',currency:'AED',kind:'Export',customer:'Buyer',destination:'Site',project:'Test',dispatch:'2026-12-04',
  lines:[{qty:2,price:50,description:'Display',uom:'Pcs',ref:'1'},{sample:true,qty:1,price:10,description:'Sample',uom:'Pcs',ref:'S1'}],
  trucks:['A','B','C'].map((plate,i)=>({plate,driver:'Test',loads:[{line:i===2?1:0,qty:1}]}))};
 const saved=await post('',JSON.stringify(data));
 assert.equal(saved.status,201);
 return (op,body,rev)=>post('/'+saved.value.id+'/'+op,body,rev);
}
for(const op of ['issue','dispatch']){
 test(op+' accepts a zero-byte POST with two main trucks and one sample',async()=>{
  const send=await scenario();
  const r=await send(op,'');
  assert.equal(r.status,200,r.value.error);
  assert.equal(r.value.stage,op==='issue'?'Issued':'In transit');
  assert.ok(r.value.snapshot);
 });
}
test('empty JSON object and whitespace through issue then dispatch preserve saved truck data',async()=>{
 const send=await scenario();
 assert.equal((await send('issue','{}')).status,200);
 const r=await send('dispatch','  ',2);
 assert.equal(r.status,200,r.value.error);
 assert.equal(r.value.trucks[0].driver,'Test');
});
test('invalid action payloads return 400 without changing draft revision',async()=>{
 const send=await scenario();
 for(const bad of ['{bad','null','[]','"invalid"']){
  const r=await send('issue',bad);
  assert.equal(r.status,400);
 }
 assert.equal((await send('dispatch','{"group":[0,1]}')).status,200);
});
