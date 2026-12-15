import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import real from '../src/worker.js';
import {fixture} from './fixture.js';
import {checklist,summary,today,alertFor,offset} from '../public/customs-rules.js';
const host='https://test.local';
const local={ref:'LOCAL-01',kind:'Local',from:'AE',to:'AE',start:'Free zone',end:'Local warehouse provider',mode:'Road',purpose:'Collection',owner:'buyer',date:'2026-12-12',warehouse:'Test provider'};
const out={...local,kind:'Outbound',start:'Mainland',end:'Overseas',to:'SA',purpose:'Commercial'};
function setup(){
 const env=fixture(),users={admin:'test-password1',buyer:'test-password2'};
 env.STAFF_ADMIN='admin';env.STAFF_USERS=JSON.stringify(users);
 async function call(path='',data,rev=0,status=200,user='buyer'){
  const url=host+(path.startsWith('/api/')?path:'/api/customs'+path);
  const headers={Authorization:'Basic '+btoa(user+':'+users[user]),Origin:host,'X-Logistics-Request':'1','If-Match':String(rev)};
  const r=await worker.fetch(new Request(url,{method:data===undefined?'GET':'POST',headers,body:data instanceof Uint8Array?data:JSON.stringify(data)}),env);
  if(r.status!==status)assert.fail(url+' expected '+status+' got '+r.status+' '+await r.text());
  return r.headers.get('content-type')?.includes('application/json')?r.json():r.text();
 }
 return {call,env};
}
test('GCC, Egypt, transit, EU and UK profiles suggest different broker checks',()=>{
 const has=(to,k)=>checklist({...out,to}).some(t=>t.source===k);
 for(const [country,key] of Object.entries({SA:'SABER',QA:'Qatar',OM:'Bayan',KW:'Kuwait',BH:'Bahrain',EG:'Egypt',FR:'EU',DE:'Access2Markets',GB:'UK'}))assert.ok(has(country,key));
 assert.ok(!has('FR','SABER'));
 assert.equal(checklist(out).find(t=>t.source==='ZATCA').due,'2026-12-09');
 assert.ok(checklist({...out,transit:'IT, FR'}).some(t=>t.source==='EU'));
 assert.ok(checklist({...out,to:'JO'}).some(t=>t.title.includes('written requirements')));
 assert.ok(!checklist({...local,start:'Mainland'}).some(t=>t.title.includes('declaration')));
});
test('Dubai dates, deadlines and archival suppress resolved alerts',()=>{
 assert.equal(today(Date.parse('2026-12-11T20:01:00Z')),'2026-12-12');
 const day='2026-12-12';
 for(const [n,expected] of [[-1,'Overdue'],[0,'Due today'],[1,'Due tomorrow'],[3,'Due in 3 days'],[7,'Due in 7 days'],[8,'']])assert.equal(alertFor({due:offset(day,n)},day),expected);
 assert.equal(alertFor({status:'Completed',due:'2020-01-01'},day),'');
 const r={tasks:[{status:'On hold'}],deposit:'5',recovered:'2',refundDue:day,gateExpiry:day,owner:'a'};
 assert.equal(summary(r,day).alerts.length,3);
 assert.equal(summary({...r,archived:true},day).alerts.length,0);
});
test('Free-zone case, ownership, role checks, stale writes, custom tasks, refund and archival',async()=>{
 const {call,env}=setup();
 assert.equal((await real.fetch(new Request(host+'/api/customs'),env)).status,401);
 const {id}=await call('',local,0,201),p='/'+id;
 const r=await call(p);assert.equal(r.createdBy,'buyer');assert.equal(r.warehouse,'Test provider');
 assert.ok(r.tasks.some(t=>t.title.includes('gate pass')));
 await call('',{...local,ref:'local-01'},0,409);
 await call('',{...local,ref:'NEW',date:'2026-02-31'},0,400);
 await call(p+'/task/0',{status:'Not applicable',note:'Verified',owner:'buyer'},1,403);
 await call(p+'/task/1',{status:'Completed',owner:'buyer'},1,400);
 await call(p+'/task/0',{status:'Not applicable',owner:'buyer',note:'Broker confirmed'},1,200,'admin');
 await call(p+'/add',{title:'Test',owner:'buyer',phase:'Clearance'},1,409);
 await call(p+'/add',{title:'Test',owner:'buyer',phase:'Clearance'},2);
 await call(p+'/details',{...local,deposit:'100',recovered:'150'},3,400);
 await call(p+'/details',{...local,deposit:'1,000.00',recovered:'150',refundDue:'2020-01-01'},3);
 assert.ok((await call()).items[0].alerts.some(t=>t.title.includes('refund')));
 await call(p+'/archive',{reason:'Testing'},4,403);
 await call(p+'/archive',{reason:'Testing'},4,200,'admin');
 assert.equal((await call()).items[0].stage,'Archived');
 await call(p+'/details',local,5,409);
 await call(p+'/archive',{},5,200,'admin');
 assert.equal((await call(p)).history.length,6);
});
test('Evidence accepts a valid file signature and cannot be replaced after completion',async()=>{
 const {call}=setup(),{id}=await call('',local,0,201),p='/'+id;
 const file=new TextEncoder().encode('%PDF-1.7');
 await call(p+'/file/0',new Uint8Array([1]),1,400);
 await call(p+'/file/0',file,1);
 assert.equal(await call(p+'/file/0'),'%PDF-1.7');
 await call(p+'/task/0',{owner:'buyer',completed:local.date,status:'Completed'},2);
 await call(p+'/file/0',file,3,409);
 assert.equal((await call(p)).tasks[0].by,'buyer');
});
test('Outbound France sample and Saudi shipment keep independent checklists and frozen documents',async()=>{
 const {call}=setup();
 const s=await call('/api/shipments',{orderNo:'P-1',project:'Retail',customer:'ACME',manager:'PM',currency:'AED',kind:'Export',lines:[{ref:'1',description:'Chair',uom:'pc',qty:1,price:10}],trucks:[{plate:'DX',loads:[{line:0,qty:1}]}]},0,201);
 const path='/api/shipments/'+s.id;
 await call(path+'/issue',{},1);const original=await call(path+'/documents');
 const child=await call(path+'/branch',{type:'Sample',ref:'S-01'},2,201);
 const sa=await call('',{...out,link:s.id},0,201);
 const fr=await call('',{...out,link:child.id,ref:'FR-01',purpose:'Sample',to:'FR'},0,201);
 assert.ok((await call('/'+sa.id)).tasks.some(t=>t.source==='SABER'));
 const sample=await call('/'+fr.id);assert.match(sample.source.label,/Sample/);
 assert.ok(sample.tasks.some(t=>t.source==='EU'));
 assert.deepEqual(await call(path+'/documents'),original);
 assert.equal((await call(path)).revision,2);
});
test('Inbound link uses actual staff from the PO, flags changed records, and never touches receipts',async()=>{
 const {call}=setup();
 const s=await call('/api/inbound',{reference:'IN-1',supplier:'S',po:'LPO',warehouse:'WH',details:{orderedBy:'Purchaser',manager:'PM',leader:'Leader'},lines:[{item:'1',description:'Lamp',uom:'pc',expected:2}]},0,201);
 const {id}=await call('',{...local,link:s.id,kind:'Inbound',start:'Overseas',from:'IT',end:'Mainland'},0,201);
 const r=await call('/'+id);assert.deepEqual(r.source.people,['Purchaser','PM','Leader']);
 assert.ok(r.tasks.some(t=>t.source==='MOFA'));
 await call('/api/inbound/'+s.id+'/details',{...s.details,project:'Changed'},1);
 assert.ok((await call('/'+id)).changed);
 assert.equal((await call('/api/inbound/'+s.id)).lines[0].received,0);
});
test('Scheduled email disabled by default and sends only summary notifications through mocked relay',async()=>{
 const {call,env}=setup();
 await call('',{...local,date:today()},0,201);
 const jobs=[],sent=[],original=globalThis.fetch,ctx={waitUntil(p){jobs.push(p)}};
 globalThis.fetch=async(url,o)=>{sent.push(JSON.parse(o.body));return new Response('OK')};
 try{
  Object.assign(env,{MAIL_FROM:'sender@example.test',MAIL_RELAY_URL:'https://example.test',MAIL_RELAY_TOKEN:'fixture',MAIL_PERSONNEL:JSON.stringify({buyer:'buyer@example.test'})});
  await real.scheduled({},env,ctx);assert.equal(sent.length,0);
  env.CUSTOMS_EMAIL='enabled';await real.scheduled({},env,ctx);await Promise.all(jobs);
  assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['buyer@example.test']);assert.ok(!sent[0].attachments);
 }finally{globalThis.fetch=original}
});
test('Staff can complete without a file, reference or note and attach evidence later',async()=>{
 const {call,env}=setup(),{id}=await call('',local,0,201),p='/'+id;
 const bucket=env.POD;delete env.POD;
 await call(p+'/task/0',{status:'Completed',completed:local.date,actor:'admin',history:[]},1);
 const r=await call(p);
 assert.equal(r.tasks[0].by,'buyer');assert.equal(r.tasks[0].file,undefined);
 assert.equal(r.history[1].actor,'buyer');assert.equal(r.history[1].task,0);
 assert.deepEqual(r.history[1].changes,[['status','Pending','Completed'],['completed','',local.date]]);
 env.POD=bucket;
 await call(p+'/file/0',new TextEncoder().encode('%PDF-1.7'),2);
 assert.equal(await call(p+'/file/0'),'%PDF-1.7');
 assert.equal((await call(p)).history.at(-1).task,0);
});
test('Not Required stops task alerts, can be edited and reversed, and logs staff and values',async()=>{
 const {call}=setup(),{id}=await call('',{...local,date:'2020-01-01'},0,201),p='/'+id;
 const original=await call(p),title=original.tasks[0].title;
 const list=async()=> (await call()).items[0];
 const before=await list();
 await call(p+'/task/0',{status:'Not Required'},1);
 assert.equal((await list()).remaining,before.remaining-1);
 assert.ok(!(await list()).alerts.some(x=>x.title===title));
 await call(p+'/task/0',{status:'Pending'},1,409);
 await call(p+'/task/0',{owner:'coordinator',reference:'Q100',note:'New scope'},2,200,'admin');
 await call(p+'/task/0',{status:'Pending',reference:'Q101',note:''},3);
 const r=await call(p);
 assert.equal(r.history.length,4);
 assert.equal(r.tasks[0].owner,'coordinator');
 assert.equal(r.history[2].actor,'admin');
 assert.ok(r.history[2].changes.some(([k,a,b])=>k==='owner'&&a==='buyer'&&b==='coordinator'));
 assert.deepEqual(r.history[3].changes,[['status','Not Required','Pending'],['reference','Q100','Q101'],['note','New scope','']]);
 assert.ok((await list()).alerts.some(x=>x.title===title));
 assert.equal((await list()).remaining,before.remaining);
});
test('Legacy case history survives and saved Not applicable tasks can be changed by staff',async()=>{
 const {call,env}=setup(),{id}=await call('',local,0,201),p='/'+id;
 const legacy={actor:'admin',action:'Previous saved task',at:'2026-12-01T12:00:00Z'};
 env.DB.prepare("UPDATE customs_cases SET body=json_set(body,'$.tasks[0].status','Not applicable','$.history[1]',json(?)) WHERE id=?").bind(JSON.stringify(legacy),id).run();
 await call(p+'/task/0',{status:'Not Required'},1);
 const r=await call(p);assert.deepEqual(r.history[1],legacy);
 assert.deepEqual(r.history[2].changes,[['status','Not applicable','Not Required']]);
});
test('repeated task save preserves history, actor and revision',async()=>{
 const {call}=setup();
 const {id}=await call('',local,0,201),p='/'+id;
 await call(p+'/task/0',{status:'Not Required'},1);
 const old=await call(p);
 const result=await call(p+'/task/0',{status:'Not Required'},2,200,'admin');
 assert.equal(result.unchanged,true);
 assert.deepEqual(await call(p),old);
});
