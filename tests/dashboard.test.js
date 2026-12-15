import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixture.js';
import worker from './signed-client.js';
import {brief} from '../src/dashboard.js';
import {buildViews,link,cells,schedule} from '../public/board-model.js';
import {schema} from '../src/schema.js';
const day='2026-12-15';
const order={id:'a',projectCode:'P01',project:'Dubai',orderNo:'ME01',dispatch:day,lines:[{}, {sample:true}],stage:'Issued',trucks:[
 {plate:'MAIN-1',loads:[{line:0}]},{plate:'SAMPLE-1',loads:[{line:1}]},{plate:'MIXED-1',loads:[{line:0},{line:1}]}]};
const out=s=>brief('outbound',{...order,...s},day);
test('main, sample and mixed assignments use independent truck numbering',()=>{
 const a=out({}),v=buildViews([a],day);
 assert.deepEqual(v.main.map(r=>r.detail.split(' · ')[0]),['Main Truck 1','Main Truck 2']);
 assert.equal(v.sample.length,1);assert.equal(v.openOut.length,1);
 assert.equal(buildViews([a],day,'sample-1').main.length,0);
 assert.equal(buildViews([a],day,'MAIN-1').outbound.length,1);
 assert.equal(link(v.main[0]),'/?record=a');
});
test('closed records are available in lists and excluded from active counts',()=>{
 const v=buildViews([out({stage:'Delivered'}),brief('inbound',{stage:'Received',eta:'2026-12-10'},day)],day);
 assert.equal(v.outbound.length,1);assert.equal(v.inbound.length,1);
 for(const k of ['focus','openOut','openIn','main','sample'])assert.equal(v[k].length,0);
});
test('sub-projects keep root identity and completed trucks leave the monitoring list',()=>{
 const r=out({id:'b',branchOf:'a',projectCode:'VAR',stage:'In transit',eta:'2026-12-20',trucks:[{status:'Delivered',loads:[{line:0}]},{status:'Detained',loads:[{line:0}]}]});
 const v=buildViews([out({stage:'Delivered'}),r],day,'P01');
 assert.equal(v.main.length,1);assert.equal(v.main[0].root,'a');assert.equal(v.focus[0].flag,'Detained');
});
test('customs alerts exclude archived cases and Not Required tasks',()=>{
 const c={tasks:[{title:'Pending item',due:day,status:'Pending'},{title:'Skip',due:day,status:'Not Required'}]};
 const v=buildViews([brief('customs',c,day),brief('customs',{...c,archived:true},day)],day);
 assert.equal(v.customs.length,1);assert.equal(v.alerts.length,1);assert.equal(v.alerts[0].flag,'Due today');
});
test('submitted quotes and Dubai dates are distinct from deadlines',()=>{
 const v=buildViews(['Draft','Submitted','Approved'].map(stage=>brief('providers',{stage,updated:'2026-12-14T21:05:00Z'},day)),day);
 assert.equal(v.review.length,1);assert.equal(v.focus.length,1);assert.equal(cells(v.review[0])[6],'15/12/2026');
 assert.deepEqual(['','2026-12-14',day,'2026-12-22','2026-12-23'].map(d=>schedule(d,day)),['Date needed','Overdue','Today','Next 7 days','Later']);
});
test('dashboard endpoint enforces staff login, pagination and soft deletes without returning document payloads',async()=>{
 const env=fixture();
 const get=(module,auth=true)=>worker.fetch(new Request('https://test.local/api/dashboard?module='+module,{headers:auth?{Authorization:'Basic '+btoa('tester:local-test-only-password-123')}:{}}),env);
 assert.equal((await get('outbound',false)).status,401);
 assert.equal((await get('staff_accounts')).status,400);
 assert.deepEqual((await (await get('inbound')).json()).rows,[]);
 for(let i=0;i<10;i++)env.DB.prepare("INSERT INTO shipments VALUES(?,?,1,'now',?)").bind('id'+i,'P'+i,JSON.stringify({...order,secret:'private',deleted:i===9?{}:null})).run();
 const a=await (await get('outbound')).json();assert.equal(a.rows.length,8);
 assert.ok(!JSON.stringify(a).includes('private'));
 assert.equal((await (await get('outbound&after='+a.next)).json()).rows.length,1);
 env.DB.prepare(schema.logistics_quotes).run();
 for(const k of ['company','quote'])env.DB.prepare("INSERT INTO logistics_quotes VALUES(?,?,1,'now','{}')").bind(k,k).run();
 assert.equal((await (await get('providers')).json()).rows.length,1);
});
