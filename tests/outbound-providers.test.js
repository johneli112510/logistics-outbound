import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
const id=crypto.randomUUID(),other=crypto.randomUUID();
async function setup(){
 const env=fixture();env.STAFF_ADMIN='tester';
 const shipment={orderNo:'770-M402453',delivery:2,stage:'Issued',project:'Shop',lines:[],trucks:[{plate:'DX1',loads:[],sampleTruck:false},{plate:'DX2',loads:[],sampleTruck:true}]};
 for(const [key,n] of [[id,2],[other,1]])env.DB.prepare('INSERT INTO shipments VALUES (?,?,1,?,?)').bind(key,key,'today',JSON.stringify({...shipment,id:key,delivery:n})).run();
 const change=body=>env.DB.prepare('UPDATE shipments SET revision=revision+1,body=? WHERE id=?').bind(JSON.stringify(body),id).run();
 const get=()=>env.DB.prepare('SELECT * FROM shipments WHERE id=?').bind(id).first();
 async function call(path,body,rev=0,expected=200){
  const res=await worker.fetch(new Request('https://test.local/api/providers/'+path,{method:body?'POST':'GET',headers:{Origin:'https://test.local',Authorization:'Basic '+btoa('tester:local-test-only-password-123'),'X-Logistics-Request':'1','If-Match':String(rev)},body:JSON.stringify(body)}),env);
  const data=await res.json();assert.equal(res.status,expected,JSON.stringify(data));return data;
 }
 const p=await call('company',{name:'Cargo',approved:true});
 const b={title:'Shop',outbound:id,deliveryRevision:1,truckIndexes:[1],selected:p.id,reason:'Availability',offers:[{id:p.id,days:'2',ref:'Q-1',currency:'AED',freight:220}]};
 return {call,b,change,shipment,get};
}
test('Outbound award and LPO stay with the selected delivery, without modifying issued records',async()=>{
 const {call,b,get}=await setup(),before=get();
 const q=await call('quote',b),path='quote/'+q.id;
 assert.equal(q.shipment,'770-M402453 · Delivery 2');assert.deepEqual(q.trucks,[{label:'Sample Truck 1',plate:'DX2'}]);
 await call(path+'/submit',{},1);
 assert.equal((await call('outbound/'+id)).quotes[0].provider,undefined);
 await call(path+'/approve',{},2);
 await call(path+'/cost',{lpo:'LPO22',actual:'201.55'},3);
 await call(path+'/apply',{shipmentRevision:1},4,409);
 const award=(await call('outbound/'+id)).quotes[0];
 assert.equal(award.provider,'Cargo');assert.equal(award.ref,'Q-1');assert.equal(award.lpo,'LPO22');assert.equal(award.actual,20155);
 assert.deepEqual((await call('outbound/'+other)).quotes,[]);
 assert.deepEqual(get(),before);
});
test('Multiple providers or scopes can link to the same delivery, including full delivery',async()=>{
 const {call,b}=await setup();
 for(const truckIndexes of [[],[0],[0,1]])await call('quote',{...b,truckIndexes});
 const {quotes}=await call('outbound/'+id);
 assert.deepEqual(quotes.map(q=>q.trucks.length).sort(),[0,1,2]);
});
test('Reject ambiguous links, stale revisions, duplicate or unknown trucks and recycled deliveries',async()=>{
 const {call,b,change,shipment}=await setup();
 for(const extra of [{inbound:other},{truckIndexes:[1,1]},{truckIndexes:[3]}])await call('quote',{...b,...extra},0,400);
 await call('quote',{...b,deliveryRevision:2},0,409);
 const q=await call('quote',b);await call('quote/'+q.id+'/submit',{},1);
 shipment.trucks[1].plate='NEW';change(shipment);
 assert.equal((await call('outbound/'+id)).quotes[0].current,false);
 await call('quote/'+q.id+'/approve',{},2,409);
 change({...shipment,deleted:{actor:'tester'}});
 await call('outbound/'+id,undefined,0,409);
 await call('quote',{...b,deliveryRevision:3},0,409);
});
