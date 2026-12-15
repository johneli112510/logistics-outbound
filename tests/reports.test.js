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
import {makeReport,modules} from '../public/report-excel.js';
import {mapArchive} from '../public/map-xlsx.js';
import {notify} from '../src/notifications.js';
const directory={revision:0,rows:[{name:'A Smith',email:'a@example.test'}]};
test('admin directory validates, detects stale replacement and withholds addresses from staff',async()=>{
 const {call}=setup();
 await call('automation','POST',0,directory,'staff',403);
 await call('automation','POST',0,{revision:0,rows:[...directory.rows,{name:'a  smith',email:'x@example.test'}]},'admin',400);
 await call('automation','POST',0,directory,'admin');
 await call('automation','POST',0,directory,'admin',409);
 assert.deepEqual(await call('automation'),{admin:false,names:['A Smith']});
});
test('preview, transient retry, idempotency and text-only delivery',async()=>{
 const {env,call}=setup(),jobs=[],ctx={waitUntil:p=>jobs.push(p)},requests=[];
 const event={id:'inbound-1',people:['A SMITH','A Smith','Absent'],subject:'Update',text:'Test'};
 await call('automation','POST',0,directory,'admin');
 const original=globalThis.fetch;
 try{
 globalThis.fetch=async(url,init)=>{requests.push(init);return new Response(null,{status:requests.length===1?503:200})};
 Object.assign(env,{MAIL_RELAY_URL:'https://example.test',MAIL_RELAY_TOKEN:'mock',MAIL_FROM:'noreply@example.test'});
 notify(env,ctx,event);await Promise.all(jobs);assert.equal(requests.length,0);
 env.MAIL_AUTOMATION='enabled';
 for(let i=0;i<2;i++){notify(env,ctx,{...event,id:'inbound-2'});await Promise.all(jobs)}
 assert.equal(requests.length,2);
 for(const req of requests){
 assert.equal(req.headers['Idempotency-Key'],'inbound-2');
 assert.deepEqual(JSON.parse(req.body),{to:['a@example.test'],from:env.MAIL_FROM,subject:'Update',text:'Test'});
 }
 const {events}=await call('automation','GET',0,null,'admin');
 assert.equal(events[0].missing,'Absent');assert.equal(events[0].status,'Relay accepted');assert.equal(events[1].status,'Preview only');
 }finally{globalThis.fetch=original}
});
test('tracker route validates fields, detects stale edits and pages results',async()=>{
 const {call}=setup(),path='inbound/tracker';
 const rows=Array.from({length:21},(_,i)=>({id:'SMME-'+i,po:'P'+i,amount:'1',eta:'2026-12-15'}));
 for(const bad of [{eta:'2026-02-30'},{rate:'bad'}])await call(path,'POST',0,{rows:[{...rows[0],...bad}]},'staff',400);
 assert.equal((await call(path,'POST',0,{rows})).added,21);
 const edit={rows:[{...(await call(path))[0],po:'New'}]};
 await call(path,'POST',0,edit);await call(path,'POST',0,edit,'staff',409);
 const first=await call('reports/tracker');assert.equal(first.data.tracker.length,20);
 assert.equal((await call('reports/tracker?after='+first.next)).data.tracker.length,1);
});
test('combined Excel export matches saved shipments, receipts and active records',async()=>{
 const {call,create}=setup(),s=await create();
 const a=await call('inbound','POST',0,{...inbound,details:{amount:'1000',rate:'3.67',duty:'Yes'}},'staff',201);
 await call('inbound/'+a.id+'/receive','POST',1,{reference:'Note',date:'2026-12-15',quantities:[1]});
 const p=await call('providers/company','POST',0,{name:'Freight',approved:true},'admin');
 await call('providers/quote','POST',0,{title:'Test',offers:[{id:p.id,ref:'A',currency:'AED',days:2,freight:1}],selected:p.id,reason:'Speed'},'admin');
 await call('customs','POST',0,{ref:'LOCAL-01',kind:'Local',from:'AE',to:'AE',start:'Free zone',end:'Local warehouse provider',mode:'Road',purpose:'Collection',owner:'staff',date:'2026-12-15',warehouse:'Test provider'},'staff',201);
 const data={};
 for(const kind of [...Object.keys(modules),'tracker'])Object.assign(data,(await call('reports/'+kind)).data);
 assert.equal(data.items[0].at(-1),2);assert.equal(data.receipts[0][3],'15/12/2026');
 assert.equal(data.inbound[0][16],3670);assert.equal(data.inbound[0][17],183.5);
 assert.equal(data.trucks[0][7],'Main Truck 1');assert.equal(data.companies[0][0],'Freight');
 assert.equal(data.offers[0][7],1);assert.ok(data.tasks.length);
 const file=makeReport(Object.values(modules).flat(),data);
 const read=await mapArchive(Object.assign(file,{name:'combined.xlsx'}));
 assert.equal((await read('xl/workbook.xml')).match(/<sheet /g).length,13);
 assert.match(await read('xl/worksheets/sheet4.xml'),/183.5/);
 await call('shipments/'+s.id,'DELETE',1);
 assert.equal((await call('reports/outbound')).data.deliveries,undefined);
});
import real from '../src/worker.js';
test('Worker resolves three inbound roles and only one outbound manager after a save',async()=>{
 const {call,env,create}=setup(),origin='https://test.local',jobs=[];
 await call('automation','POST',0,{revision:0,rows:['Buyer','Lead','Manager'].map(name=>({name,email:name+'@example.test'}))},'admin');
 const headers={Origin:origin,'X-Logistics-Request':'1','Content-Type':'application/json','If-Match':'1'};
 const act=(path,method,data)=>real.fetch(new Request(origin+'/api/'+path,{method,headers,body:JSON.stringify(data)}),env,{waitUntil:p=>jobs.push(p)});
 const login=await act('login','POST',{username:'staff',password:'sample-staff'});
 headers.Cookie=login.headers.get('set-cookie').split(';')[0];
 const result=await act('inbound','POST',{...inbound,details:{orderedBy:'Buyer',manager:'Manager',leader:'Lead'}});
 assert.equal(result.status,201);await Promise.all(jobs);
 const s=await create();
 const edit=await act('shipments/'+s.id,'PUT',{...order,dispatch:'2026-12-15',manager:'Manager'});
 assert.equal(edit.status,200);await Promise.all(jobs);
 const {events}=await call('automation','GET',0,null,'admin');
 assert.deepEqual(events.map(e=>e.matched),[1,3]);
});
