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
const shipping=(orderNo,fields={})=>({...order,orderNo,trucks:[{...order.trucks[0],...fields}]});
const two={...order,trucks:[order.trucks[0],{plate:'Second',loads:[]}]};
const print=(s)=>'shipments/'+s.id+'/print-register';
const req=(number,scope='0',kind=1)=>({kind,entries:[{scope,number}]});
test('Atomic cross-delivery saves protect all three truck numbers, independently by kind',async()=>{
 const {call}=setup();
 await call('shipments','POST',0,shipping('A',{packingNo:'PL-X',invoiceNo:'CI-X',receiptNo:'DR-X'}),'staff',201);
 for(const [key,n] of Object.entries({packingNo:'pl-x',invoiceNo:'Ci-X',receiptNo:' dr-x '})){
  await call('shipments','POST',0,shipping('B',{[key]:n}),'staff',409);
 }
 await call('shipments','POST',0,shipping('B',{packingNo:'CI-X',invoiceNo:'DR-X',receiptNo:'PL-X'}),'staff',201);
});
test('Checks headers against truck numbers and registered manual numbers in both directions',async()=>{
 const {call}=setup(),a=await call('shipments','POST',0,shipping('A',{packingNo:'custom'}),'staff',201);
 const b=await call('shipments','POST',0,shipping('B'),'staff',201);
 await call(print(a),'POST',1,req('custom'));
 await call(print(a),'POST',1,req('MANUAL'));
 for(const k of ['manual','custom','pl-a']){
  await call(print(b),'POST',1,req(k),'staff',409);
  await call('shipments/'+b.id,'PUT',1,{...b,packingNo:k},'staff',409);
  await call('shipments/'+b.id,'PUT',1,shipping('B',{packingNo:k}),'staff',409);
 }
 assert.equal((await call('shipments/'+b.id)).revision,1);
});
test('Combined scope gets its own suggestion, accepts reprints and blocks movement of either truck',async()=>{
 const {call}=setup(),s=await call('shipments','POST',0,{...two,numberBase:'REF',trucks:two.trucks.map((t,i)=>({...t,packingNo:'REF.0'+(i+1)}))},'staff',201);
 assert.equal((await call(print(s)+'?sequence=1&scope=0,1')).next,3);
 await call(print(s),'POST',1,req('REF.01','0,1'),'staff',409);
 for(const n of ['REF.03','ref.03'])await call(print(s),'POST',1,req(n,'0,1'));
 await call(print(s),'POST',1,req('REF.03'),'staff',409);
 await call('shipments/'+s.id,'PUT',1,{...s,trucks:[...s.trucks].reverse()},'staff',409);
 await call('shipments/'+s.id,'PUT',1,{...s,trucks:[s.trucks[0]]},'staff',409);
 await call('shipments/'+s.id,'PUT',1,{...s,customer:'Revised'});
});
test('Invalid, overlapping and partly conflicting selections never commit a partial batch',async()=>{
 const {call}=setup(),s=await call('shipments','POST',0,two,'staff',201);
 const a=await call('shipments','POST',0,shipping('B',{packingNo:'used'}),'staff',201);
 for(const scope of ['00','1,0','2','0,0'])await call(print(s),'POST',1,req('N',scope),'staff',400);
 for(const [scope,status] of [['0,1',400],['1',409]]){
  await call(print(s),'POST',1,{kind:1,entries:[{scope:'0',number:'ok'},{scope,number:'USED'}]},'staff',status);
  assert.deepEqual(await call(print(s)),[]);
 }
});
test('Restore cannot reclaim a live number and purge keeps printed reservations',async()=>{
 const {call}=setup(),a=await call('shipments','POST',0,shipping('A',{packingNo:'Booked'}),'staff',201);
 await call(print(a),'POST',1,req('printed'));
 await call('shipments/'+a.id,'DELETE',1);
 await call('shipments','POST',0,shipping('B',{packingNo:'booked'}),'staff',201);
 await call('recycle/outbound/'+a.id,'POST',2,null,'admin',409);
 await call('recycle/outbound/'+a.id,'DELETE',2,null,'admin');
 await call('shipments','POST',0,shipping('C',{packingNo:'PRINTED'}),'staff',409);
});
test('Concurrent creates result in one saved delivery',async()=>{
 const {env}=setup();
 const send=async n=>worker.fetch(new Request('https://test.local/api/shipments',{method:'POST',headers:{Authorization:'Basic '+btoa('staff:sample-staff'),Origin:'https://test.local','X-Logistics-Request':'1'},body:JSON.stringify(shipping(n,{invoiceNo:'SAME'}))}),env);
 assert.deepEqual((await Promise.all(['A','B'].map(send))).map(r=>r.status).sort(),[201,409]);
});
test('Outbound customs blocks deletion. Restore parent first and purge dependants first.',async()=>{
 const {call,create}=setup(),s=await create(),p='shipments/'+s.id;
 const c=await call('customs','POST',0,{ref:'OUT-1',kind:'Outbound',link:s.id,from:'AE',to:'SA',start:'Mainland',end:'Overseas',mode:'Road',purpose:'Commercial',owner:'staff',date:'2026-12-12'},'staff',201);
 await call(p,'DELETE',1,null,'staff',409);
 await call('customs/'+c.id,'DELETE',1);
 await call(p,'DELETE',1);
 await call('recycle/customs/'+c.id,'POST',2,null,'staff',409);
 await call('recycle/outbound/'+s.id,'DELETE',2,null,'admin',409);
 await call('recycle/outbound/'+s.id,'POST',2);
 await call('recycle/customs/'+c.id,'POST',2);
});
for(const dir of ['inbound','outbound'])test(dir+' quote blocks deletion and cannot restore without the shipment',async()=>{
 const {call,create}=setup(),isIn=dir==='inbound';
 const s=isIn?await call('inbound','POST',0,inbound,'staff',201):await create();
 const q=await call('providers/quote','POST',0,{title:'Transit',offers:[],[dir]:s.id,deliveryRevision:1,truckIndexes:[]});
 const path=(isIn?'inbound/':'shipments/')+s.id;
 await call(path,'DELETE',1,null,'staff',409);
 await call('providers/quote/'+q.id,'DELETE',1);
 await call(path,'DELETE',1);
 await call('recycle/quote/'+q.id,'POST',2,null,'staff',409);
 await call('recycle/'+dir+'/'+s.id,'POST',2);
 await call('recycle/quote/'+q.id,'POST',2);
});
import {readFileSync} from 'node:fs';
test('Read-only audit reports legacy collisions once and ignores same-owner copies',async()=>{
 const {env,call}=setup(),s=await call('shipments','POST',0,shipping('A',{invoiceNo:'Test-X'}),'staff',201);
 const audit=()=>env.DB.prepare(readFileSync(new URL('../audit-documents.sql',import.meta.url),'utf8')).all().results;
 await call(print(s),'POST',1,req('Test-X','0',2));
 assert.equal(audit().length,0);
 env.DB.prepare('INSERT INTO print_register VALUES(?,?,?,?)').bind(1,'pl-a','legacy','0').run();
 assert.equal(audit()[0].ref,'PL-A');
 assert.equal(audit()[0].owners,2);
});
// Simulate another writer immediately before the guarded mutation.
function intercept(db,prefix,mutate){
 const original=db.prepare.bind(db);
 let hit=false;
 db.prepare=sql=>{
  if(!hit&&sql.startsWith(prefix)){hit=true;mutate(original)}
  return original(sql);
 };
 return ()=>assert.ok(hit);
}
for(const op of ['submit','approve'])for(const change of ['renamed','unapproved','deleted inbound']){
 test(op+' rejects concurrent change · '+change,async()=>{
  const {env,call}=setup();
  const s=await call('inbound','POST',0,inbound,'staff',201);
  const p=await call('providers/company','POST',0,{name:'Freight',approved:true},'admin');
  const q=await call('providers/quote','POST',0,{title:'Book',inbound:s.id,selected:p.id,reason:'Cost',offers:[{id:p.id,ref:'Q1',currency:'AED',freight:'100',days:1}]});
  const path='providers/quote/'+q.id;
  if(op==='approve')await call(path+'/submit','POST',1,{});
  const rev=op==='submit'?1:2;
  const hit=intercept(env.DB,'UPDATE logistics_quotes SET body=',prepare=>{
   if(change==='deleted inbound')prepare("UPDATE inbound_shipments SET body=json_set(body,'$.deleted',1) WHERE id=?").bind(s.id).run();
   else prepare("UPDATE logistics_quotes SET body=json_set(body,?,?) WHERE id=?").bind(change==='renamed'?'$.name':'$.approved',change==='renamed'?'New':0,p.id).run();
  });
  await call(path+'/'+op,'POST',rev,{},'admin',409);
  hit();assert.equal((await call(path)).revision,rev);
 });
}
test('Lost revision between print validation and insert leaves no registration',async()=>{
 const {env,call,create}=setup(),s=await create();
 const hit=intercept(env.DB,'WITH requested AS',prepare=>prepare('UPDATE shipments SET revision=revision+1 WHERE id=?').bind(s.id).run());
 await call(print(s),'POST',1,req('old'),'staff',409);
 hit();assert.deepEqual(await call(print(s)),[]);
});
test('Concurrent printing blocks a late draft claim and preserves prior draft',async()=>{
 const {env,call,create}=setup(),s=await create();
 const hit=intercept(env.DB,'UPDATE shipments SET order_no=',prepare=>prepare("INSERT INTO print_register VALUES(1,'LATE','other','0')").run());
 await call('shipments/'+s.id,'PUT',1,{...s,trucks:[{...s.trucks[0],packingNo:'late'}]},'staff',409);
 hit();assert.equal((await call('shipments/'+s.id)).revision,1);
});
test('A legacy conflict can return to draft for correction but cannot be issued again unchanged',async()=>{
 const {env,call,create}=setup(),s=await create(),path='shipments/'+s.id;
 await call(path+'/issue','POST',1);
 env.DB.prepare("INSERT INTO print_register VALUES(1,?,'legacy','0')").bind(s.packingNo).run();
 const d=await call(path+'/return-to-draft','POST',2);
 assert.equal(d.stage,'Draft');
 await call(path+'/issue','POST',3,null,'staff',409);
 assert.equal((await call(path)).stage,'Draft');
});
test('A customs creation cannot race a shipment deletion',async()=>{
 const {env,call,create}=setup(),s=await create();
 const hit=intercept(env.DB,'INSERT INTO customs_cases',prepare=>prepare("UPDATE shipments SET body=json_set(body,'$.deleted',1) WHERE id=?").bind(s.id).run());
 await call('customs','POST',0,{ref:'OUT-2',kind:'Outbound',link:s.id,from:'AE',to:'SA',start:'Mainland',end:'Overseas',mode:'Road',purpose:'Commercial',owner:'staff',date:'2026-12-12'},'staff',409);
 hit();assert.equal(env.DB.prepare('SELECT count(*) n FROM customs_cases').first().n,0);
});
