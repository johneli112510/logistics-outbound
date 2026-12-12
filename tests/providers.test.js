import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
import {total,recommend,units} from '../public/quote-math.js';
const origin='https://test.local',base='/api/providers';
function setup(){
 const env=fixture(),users={tester:'local-test-only-password-123',buyer:'test-buyer'};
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
 assert.equal(recommend(rows,4),b);assert.equal(recommend(rows),c);assert.equal(recommend(rows,1),undefined);
});
test('Staff cannot grant approval, change approved master or submit pending winner',async()=>{
 const call=setup(),p=await call('/company',{name:'Freight',approved:true},0,'buyer');
 assert.equal(p.approved,false);
 const q=await call('/quote',{title:'Test',offers:[{id:p.id,ref:'A',currency:'AED',days:2,freight:1}],selected:p.id,reason:'Speed'});
 await call('/quote/'+q.id+'/submit',{},1,'buyer',400);
 await call('/company/'+p.id,{...p,approved:true},1);
 await call('/company/'+p.id,p,2,'buyer',403);
 await call('/company/'+p.id,p,1,'tester',409);
 assert.equal((await call('')).records.length,2);
});
test('Draft, return, resubmit, lock award, costs and apply to inbound safely',async()=>{
 const call=setup();
 const s=await call('/api/inbound',{reference:'IB-55',warehouse:'W',po:'PO',supplier:'S',lines:[{item:'1',description:'Desk',uom:'pc',expected:1}],details:{project:'Keep',providerLpoRef:'Old'}},0,'buyer',201);
 const p=await call('/company',{name:'Transport',approved:true});
 const q=await call('/quote',{title:'Delivery',inbound:s.id,selected:p.id,reason:'Fastest',offers:[{id:p.id,ref:'Q1',days:2,currency:'AED',freight:'1,250',clearance:'50',fils:1}]},0,'buyer');
 const path='/quote/'+q.id;
 assert.equal(q.offers[0].fils,130000);
 await call(path+'/apply',{shipmentRevision:1},1,'buyer',409);
 await call(path+'/submit',{},1,'buyer');
 await call(path+'/approve',{},2,'buyer',403);
 await call(path+'/return',{note:'Review'},2);
 await call(path,q,3,'buyer');
 await call(path+'/submit',{},4,'buyer');
 const a=await call(path+'/approve',{},5);
 assert.equal(a.history[2].note,'Review');assert.equal(a.createdBy,'buyer');
 await call(path,q,6,'buyer',409);
 const c=await call(path+'/cost',{actual:'1,275.25',lpo:'L22'},6,'buyer');
 assert.equal(c.actual-c.estimate,-2475);
 await call(path+'/apply',{shipmentRevision:1},7,'buyer');
 await call(path+'/apply',{shipmentRevision:1},7,'buyer',409);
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
 await call(path+'/submit',{},2);await call(file,bytes,3,'buyer',409);
});
