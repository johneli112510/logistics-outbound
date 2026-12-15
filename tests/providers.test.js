import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
import {total,recommend,units} from '../public/quote-math.js';
const origin='https://test.local',base='/api/providers';
function setup(env=fixture()){
 const users={tester:'local-test-only-password-123',buyer:'test-buyer'};
 env.STAFF_ADMIN='tester';env.STAFF_USERS=JSON.stringify(users);
 return async(path='',body,rev=0,user='tester',status=200)=>{
  const binary=body instanceof Uint8Array;
  const request=new Request(origin+(path.startsWith('/api/')?path:base+path),{
   method:body===undefined?'GET':'POST',headers:{Origin:origin,Authorization:'Basic '+btoa(user+':'+users[user]),'X-Logistics-Request':'1','If-Match':String(rev),'Content-Type':binary?'application/pdf':'application/json'},body:binary?body:JSON.stringify(body)});
  const res=await worker.fetch(request,env);
  if(res.status!==status)assert.fail(path+' expected '+status+' got '+res.status+' '+await res.text());
  return res.headers.get('content-type')?.includes('json')?res.json():res.text();
 };
}
test('Currency rounding, grouped numbers, eligibility, time target and tie break',()=>{
 assert.equal(total({currency:'KWD',rate:'12.5',freight:'1,000.001',other:'0.003'}),1250005);
 assert.equal(total({currency:'USD',rate:'3.675',freight:'1'}),368);
 assert.throws(()=>units('12,34'));assert.throws(()=>units('-90'));
 const a={approved:true,fils:100,days:3},b={...a,days:2},c={...a,fils:80,days:6};
 const rows=[a,b,c,{...a,fils:1,approved:false}];
 assert.equal(recommend(rows,4),rows[3]);assert.equal(recommend([a,b,c]),c);assert.equal(recommend(rows,1),undefined);
});
test('Staff can award standard providers but cannot change directory protection',async()=>{
 const call=setup(),p=await call('/company',{name:'Freight',approved:true},0,'buyer');
 assert.equal(p.approved,false);
 const q=await call('/quote',{title:'Test',offers:[{id:p.id,ref:'A',currency:'AED',days:2,freight:1}],selected:p.id,reason:'Speed'});
 await call('/quote/'+q.id+'/award',{},1,'buyer');
 await call('/company/'+p.id,{...p,approved:true},1);
 await call('/company/'+p.id,p,2,'buyer',403);
 await call('/company/'+p.id,p,1,'tester',409);
 assert.equal((await call('')).records.length,2);
});
test('Draft, lock award, costs and apply to inbound safely',async()=>{
 const call=setup();
 const s=await call('/api/inbound',{reference:'IB-55',warehouse:'W',po:'PO',supplier:'S',lines:[{item:'1',description:'Desk',uom:'pc',expected:1}],details:{project:'Keep',providerLpoRef:'Old'}},0,'buyer',201);
 const p=await call('/company',{name:'Transport',approved:true});
 const q=await call('/quote',{title:'Delivery',inbound:s.id,selected:p.id,reason:'Fastest',offers:[{id:p.id,ref:'Q1',days:2,currency:'AED',freight:'1,250',clearance:'50',fils:1}]},0,'buyer');
 const path='/quote/'+q.id;
 assert.equal(q.offers[0].fils,130000);
 await call(path+'/apply',{shipmentRevision:1},1,'buyer',409);
 for(const op of ['submit','approve','return'])await call(path+'/'+op,{},1,'tester',404);
 const a=await call(path+'/award',{},1,'buyer');
 assert.equal(a.history[1].action,'award');assert.equal(a.createdBy,'buyer');




 await call(path,q,2,'buyer',409);
 const c=await call(path+'/cost',{actual:'1,275.25',lpo:'L22'},2,'buyer');
 assert.equal(c.actual-c.estimate,-2475);
 await call(path+'/apply',{shipmentRevision:1},3,'buyer');
 await call(path+'/apply',{shipmentRevision:1},3,'buyer',409);
 const updated=await call('/api/inbound/'+s.id);
 assert.equal(updated.details.project,'Keep');assert.equal(updated.details.providerLpoRef,'L22');
 assert.equal(updated.details.providerQuotationRef,'Q1');assert.equal(updated.details.provider,'Transport');
 assert.equal(updated.lines[0].expected,1);
});
test('Draft evidence is private, validated and locked at submission',async()=>{
 const call=setup(),p=await call('/company',{name:'Freight',approved:true});
 const q=await call('/quote',{title:'Test',offers:[{id:p.id,ref:'A',currency:'AED',days:2,freight:1}],selected:p.id,reason:'Speed'});
 const path='/quote/'+q.id,file=path+'/file/'+p.id,bytes=new TextEncoder().encode('%PDF-1.7');
 await call(file,new Uint8Array([1]),1,'buyer',400);
 await call(file,bytes,1,'buyer');assert.equal(await call(file),'%PDF-1.7');
 await call(base+file,undefined,0,'stranger',401);
 await call(path+'/award',{},2);await call(file,bytes,3,'buyer',409);
});
test('Staff record a higher quote without justification, approval or an LPO',async()=>{
 const call=setup(),a=await call('/company',{name:'A'}),b=await call('/company',{name:'B'});
 const q=await call('/quote',{title:'Job',offers:[a,b].map((p,i)=>({id:p.id,currency:'AED',freight:100+i*20})),selected:b.id});
 const path='/quote/'+q.id;
 const award=await call(path+'/award',{},1,'buyer');
 assert.equal(award.estimate,12000);assert.equal(award.stage,'Awarded');assert.ok(!award.lpo);
 assert.equal(award.history.at(-1).actor,'buyer');
 await call(path+'/award',{},2,'buyer',409);
 const c=await call(path+'/cost',{lpo:'ERP-0007'},2,'buyer');
 assert.equal(c.lpo,'ERP-0007');assert.equal(c.actual,null);
});
test('Legacy submitted records are editable and previous awards retain their history',async()=>{
 const env=fixture(),call=setup(env),p=await call('/company',{name:'Old'});
 const q=await call('/quote',{title:'Legacy',offers:[{id:p.id,currency:'AED'}],selected:p.id});
 const path='/quote/'+q.id;
 for(const [stage,next] of [['Submitted','Draft'],['Approved','Awarded']]){
  env.DB.prepare("UPDATE logistics_quotes SET body=json_set(body,'$.stage',?) WHERE id=?").bind(stage,q.id).run();
  assert.equal((await call(path)).stage,next);
  assert.equal((await call('')).records.find(r=>r.id===q.id).stage,next);
 }
 const changed=await call(path+'/cost',{lpo:'X'},1,'buyer');
 assert.deepEqual(changed.history[0],q.history[0]);
});
test('Award requires a saved selection',async()=>{
 const call=setup(),q=await call('/quote',{title:'No selection',offers:[]});
 await call('/quote/'+q.id+'/award',{},1,'buyer',400);
});
