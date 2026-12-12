import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
const order={orderNo:'770-TEST',customer:'Shop',project:'Project',kind:'Export',currency:'AED',lines:[{qty:2,ref:'2.1',description:'Display',price:10,uom:'set'}],trucks:[{plate:'A1',loads:[{line:0,qty:1,pallet:'ME-01'}]}]};
const inbound={reference:'IN-32',po:'PO32',warehouse:'Dubai',supplier:'Tools',lines:[{item:'A',description:'Item',expected:3,uom:'pcs'}]};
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
test('outbound restore preserves issued documents, creator and allocations; staff cannot purge',async()=>{
 const {call,create}=setup(),s=await create(),path='shipments/'+s.id,bin='recycle/outbound/'+s.id;
 const issued=await call(path+'/issue','POST',1);
 const sheets=await call(path+'/documents');
 await call(bin,'DELETE',2,null,'admin',404);
 await call(path,'DELETE',2);
 const list=await call('recycle/outbound');
 assert.equal(list.admin,false);assert.equal(list.items[0].actor,'staff');assert.equal(list.items[0].creator,'staff');
 await call(bin,'DELETE',3,null,'staff',403);
 await call(bin,'POST',2,null,'staff',409);
 await call(bin,'POST',3);
 const restored=await call(path);
 assert.deepEqual(restored,{...issued,revision:4});
 assert.deepEqual(await call(path+'/documents'),sheets);
 assert.equal((await call('recycle/outbound')).items.length,0);
});
test('reused reference blocks restoration without overwriting either record',async()=>{
 const {call,create}=setup(),a=await create();
 await call('shipments/'+a.id,'DELETE',1);
 const b=await create();
 await call('recycle/outbound/'+a.id,'POST',2,null,'staff',409);
 assert.equal((await call('shipments'))[0].id,b.id);
 assert.equal((await call('recycle/outbound')).items[0].id,a.id);
});
test('linked delivery chain restores parent first and purges child first',async()=>{
 const {call,create}=setup(),a=await create(),p='shipments/'+a.id;
 await call(p+'/issue','POST',1);
 const child=await call(p+'/next','POST');
 await call('shipments/'+child.id,'DELETE',1);
 await call(p,'DELETE',2);
 await call('recycle/outbound/'+child.id,'POST',2,null,'staff',409);
 await call('recycle/outbound/'+a.id,'DELETE',3,null,'admin',409);
 await call('recycle/outbound/'+a.id,'POST',3);
 await call('recycle/outbound/'+child.id,'POST',2);
 assert.equal((await call(p+'/next','POST')).id,child.id);
});
test('administrator removes issued files, retry after interrupted storage cleanup prevents partial restore',async()=>{
 const {env,call,create}=setup(),a=await create(),path='shipments/'+a.id,bin='recycle/outbound/'+a.id;
 const issued=await call(path+'/issue','POST',1);
 await call(path,'DELETE',2);
 const remove=env.POD.delete;
 env.POD.delete=()=>{throw Error('offline')};
 await call(bin,'DELETE',3,null,'admin',503);
 const list=await call('recycle/outbound','GET',0,null,'admin');
 assert.ok(list.admin&&list.items[0].purging);
 await call(bin,'POST',4,null,'staff',409);
 env.POD.delete=remove;
 await call(bin,'DELETE',4,null,'admin');
 assert.equal(env.POD.get(issued.snapshot),null);
 assert.equal((await call('recycle/outbound')).items.length,0);
 await call(path,'GET',0,null,'admin',404);
});
test('inbound receiving history and status restored; only admin can purge',async()=>{
 const {call}=setup();
 assert.deepEqual((await call('recycle/inbound')).items,[]);
 const a=await call('inbound','POST',0,inbound,'staff',201),path='inbound/'+a.id,bin='recycle/'+path;
 const received=await call(path+'/receive','POST',1,{reference:'DN1',date:'2026-12-12',quantities:[2]});
 await call(path,'DELETE',2);
 assert.equal((await call('recycle/inbound')).items[0].ref,'IN-32');
 await call(bin,'DELETE',3,null,'staff',403);
 await call(bin,'POST',3);
 assert.deepEqual(await call(path),{...received,revision:4});
 await call(path,'DELETE',4);
 await call(bin,'DELETE',5,null,'admin');
 assert.deepEqual((await call('recycle/inbound')).items,[]);
});
test('legacy outbound deletions cannot become empty orders',async()=>{
 const {env,call,create}=setup(),a=await create();
 await env.DB.prepare('UPDATE shipments SET body=? WHERE id=?').bind('{"deleted":true,"choices":{}}',a.id).run();
 const list=await call('recycle/outbound');
 assert.equal(list.legacy,1);assert.deepEqual(list.items,[]);
 await call('recycle/outbound/'+a.id,'POST',1,null,'staff',404);
});
test('Restoring a linked sample requires its main project, and project codes cannot be reused on restore',async()=>{
 const {call}=setup();
 const main=await call('shipments','POST',0,{...order,projectCode:'ME-03'},'staff',201);
 const child=await call('shipments/'+main.id+'/branch','POST',1,{type:'Sample',ref:'FR-03'},'staff',201);
 await call('shipments/'+child.id,'DELETE',1);
 assert.equal((await call('recycle/outbound')).items[0].branchRef,'FR-03');
 await call('shipments/'+main.id,'DELETE',1);
 await call('recycle/outbound/'+child.id,'POST',2,null,'staff',409);
 await call('recycle/outbound/'+main.id,'DELETE',2,null,'admin',409);
 const replacement=await call('shipments','POST',0,{...order,orderNo:'Other',projectCode:'me-03'},'staff',201);
 await call('recycle/outbound/'+main.id,'POST',2,null,'staff',409);
 await call('shipments/'+replacement.id,'DELETE',1);
 await call('recycle/outbound/'+main.id,'POST',2);
 await call('recycle/outbound/'+child.id,'POST',2);
 assert.equal((await call('shipments/'+child.id)).branchOf,main.id);
});
