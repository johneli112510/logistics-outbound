import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
test('inbound planning, duplicate references, partial receiving, conflicts and completion',async()=>{
 const env=fixture(),base='https://test.local';
 const call=async(path,body,revision)=>worker.fetch(new Request(base+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+btoa('tester:local-test-only-password-123'),Origin:base,'X-Logistics-Request':'1','If-Match':String(revision)},body:body?JSON.stringify(body):undefined}),env);
 const plan={reference:'IN-001',po:'PO-001',supplier:'Supplier A',warehouse:'Dubai',eta:'2026-12-15',lines:[{item:'01.10',description:'Frame',uom:'pcs',expected:10}]};
 const root='/api/inbound',result=await call(root,plan);
 assert.equal(result.status,201);
 assert.equal((await call(root,plan)).status,409);
 const path=root+'/'+(await result.json()).id;
 const receipt={reference:'DN-A',date:'2026-12-15',quantities:[4]};
 const partial=await (await call(path+'/receive',receipt,1)).json();
 assert.equal(partial.lines[0].received,4);assert.equal(partial.stage,'Partially received');
 assert.equal((await call(path+'/receive',receipt,2)).status,409);
 const final={...receipt,reference:'DN-B',quantities:[6]};
 assert.equal((await call(path+'/receive',final,1)).status,409);
 assert.equal((await call(path+'/receive',{...final,quantities:[7]},2)).status,400);
 const complete=await (await call(path+'/receive',final,2)).json();
 const edited=await call(path+'/details',{project:'Showroom',awb:'AWB-123',providerQuotationRef:'Q-42',providerLpoRef:'LPO-85',providerComparison:'Provider B: AED 450\nProvider C: AED 500',amount:'100',rate:'4',duty:'Yes'},3);
 assert.equal(edited.status,200);
 const updated=await edited.json();
 assert.equal(updated.details.awb,'AWB-123');
 const reopened=await (await call(path)).json();
 assert.equal(reopened.details.providerQuotationRef,'Q-42');
 assert.equal(reopened.details.providerLpoRef,'LPO-85');
 assert.equal(reopened.details.providerComparison,'Provider B: AED 450\nProvider C: AED 500');
 assert.equal(updated.history.length,2);
 assert.equal((await (await call(root)).json())[0].project,'Showroom');
 assert.equal(complete.stage,'Received');assert.equal(complete.history.length,2);
 assert.equal((await (await call(path)).json()).lines[0].received,10);
 assert.deepEqual(await (await call('/api/shipments')).json(),[]);
 assert.equal((await (await call(root)).json()).length,1);
});

test('staff accounts accept eight characters and reject seven',async()=>{
 const env=fixture();
 env.STAFF_USERS=JSON.stringify({first:'A1b2C3d4',second:'E5f6G7h8',short:'ABC1234'});
 for(const [name,password,status] of [['first','A1b2C3d4',200],['second','E5f6G7h8',200],['short','ABC1234',401],['first','wrong123',401]]){
  const headers={Authorization:'Basic '+btoa(name+':'+password)};
  assert.equal((await worker.fetch(new Request('https://test.local/api/inbound',{headers}),env)).status,status);
 }
});

test('configured admin manages database staff without changing the legacy accounts',async()=>{
 const env={...fixture(),STAFF_ADMIN:'tester'};
 const call=(path,name,password,body)=>worker.fetch(new Request('https://test.local'+path,{
  method:body?'POST':'GET',headers:{Authorization:'Basic '+btoa(name+':'+password),Origin:'https://test.local','X-Logistics-Request':'1'},
  body:body?JSON.stringify(body):undefined
 }),env);
 const admin=body=>call('/api/staff-accounts','tester','local-test-only-password-123',body);
 const user=(password,path='/api/inbound')=>call(path,'warehouse',password);
 assert.equal((await admin({name:'warehouse',password:'abc12345',action:'create'})).status,200);
 assert.equal((await user('abc12345')).status,200);
 assert.equal((await user('abc12345','/api/staff-accounts')).status,403);
 assert.deepEqual(await (await admin()).json(),[{username:'warehouse',enabled:1}]);
 assert.equal((await admin({name:'warehouse',password:'def67890',action:'reset'})).status,200);
 assert.equal((await user('abc12345')).status,401);
 assert.equal((await user('def67890')).status,200);
 assert.equal((await admin({name:'warehouse',action:'disable'})).status,200);
 assert.equal((await user('def67890')).status,401);
});
