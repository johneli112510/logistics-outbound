// Develop by eligioardales.app
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
import {documentHTML,printableArchive} from '../public/documents.js';
import {companyForm} from '../public/forms.js';

function team(){
 const env=fixture(),origin='https://test.local';
 env.STAFF_USERS=JSON.stringify({alice:'test-only-alice',bob:'test-only-bob'});
 const call=async(user,path,body,revision=1,method=body?'POST':'GET')=>{
  const r=await worker.fetch(new Request(origin+'/api/'+path,{method,headers:{Origin:origin,
   Authorization:'Basic '+btoa(user+':test-only-'+user),'X-Logistics-Request':'1','If-Match':String(revision)},
   body:body?JSON.stringify(body):undefined}),env);
  const data=await r.json();
  assert.ok(r.ok,data.error||String(r.status));
  if(method==='GET'&&!path.includes('/'))assert.equal(r.headers.get('X-Logistics-User'),user);
  return data;
 };
 return {call,env};
}
const line={ref:'1',description:'Panel',qty:5,uom:'Pcs',price:15};
const order={createdBy:'spoofed',orderNo:'TEST1',project:'Office',customer:'Buyer',currency:'AED',kind:'Export',
 lines:[line],trucks:[{plate:'A1',loads:[{line:0,qty:1,pallet:'1'}]}]};
test('outbound creator comes from login and survives a different editor, issuer and reprint',async()=>{
 const {call}=team();
 const draft=await call('alice','shipments',order);
 assert.equal(draft.createdBy,'alice');
 const path='shipments/'+draft.id;
 const changed=await call('bob',path,{...draft,createdBy:'bob',customer:'Updated'},1,'PUT');
 assert.equal(changed.createdBy,'alice');
 assert.equal((await call('bob','shipments'))[0].createdBy,'alice');
 const issued=await call('bob',path+'/issue',{},2);
 assert.equal(issued.createdBy,'alice');
 assert.equal(issued.events.at(-1).actor,'bob');
 const sheets=await call('bob',path+'/documents');
 assert.equal(sheets.length,6);
 for(const sheet of sheets)assert.doesNotMatch(sheet.replace(/<[^>]+>/g,' '),/Created by:|أنشأه:|alice|bob/);
 assert.doesNotMatch(documentHTML(issued,0,0),/Created by:|alice/);
 assert.deepEqual(await call('alice',path+'/documents'),sheets);
 const next=await call('bob',path+'/next',{});
 assert.equal(next.createdBy,'bob');
 assert.equal((await call('alice',path+'/next',{})).createdBy,'bob');
});
test('inbound creator remains distinct from receiver',async()=>{
 const {call}=team();
 const draft=await call('bob','inbound',{createdBy:'spoofed',reference:'IN-01',po:'PO1',supplier:'Factory',warehouse:'Site',
  lines:[{item:'A',description:'Item A',uom:'Pcs',expected:1}]});
 const path='inbound/'+draft.id;
 assert.equal(draft.createdBy,'bob');
 await call('alice',path+'/details',{project:'Changed',createdBy:'alice'});
 const received=await call('alice',path+'/receive',{reference:'DN1',date:'2026-12-12',quantities:[1]},2);
 assert.equal(received.history[0].actor,'alice');
 assert.equal((await call('alice',path)).createdBy,'bob');
 assert.equal((await call('alice','inbound'))[0].createdBy,'bob');
});
test('legacy records stay unattributed after a new editor saves',async()=>{
 const {call,env}=team();
 const draft=await call('alice','shipments',order);
 await env.DB.prepare("UPDATE shipments SET body=json_remove(body,'$.createdBy') WHERE id=?").bind(draft.id).run();
 const edited=await call('bob','shipments/'+draft.id,draft,1,'PUT');
 assert.equal(edited.createdBy,undefined);
 assert.doesNotMatch(companyForm(edited,true),/Created by:/);
});
test('every invoice and packing page omits creator attribution',()=>{
 const lines=Array.from({length:60},(_,i)=>({...line,ref:String(i)}));
 const s={...order,createdBy:'A&B',lines,trucks:[{plate:'A1',loads:lines.map((l,line)=>({line,qty:1,pallet:String(line+1)}))}]};
 for(const invoice of [false,true]){
  const html=companyForm(s,invoice);
  const pages=html.split('<svg ').slice(1);
  assert.ok(pages.length>1);
  for(const page of pages)assert.doesNotMatch(page,/Created by:|A&amp;B/);
 }
});

test('0.3.26 reprint excludes creator on every page while retaining document content and originals',()=>{
 const content='<text x="71" y="110">Created by: customer note</text>';
 for(const [x,label,anchor] of [[71,'Created by: ','start'],[55,'Created by: ','start'],[524.28,'أنشأه: ','end'],[540.28,'أنشأه: ','end']]){
  const tag=`<text x="${x}" y="70" font-size="8" font-weight="normal" text-anchor="${anchor}">${label}alice</text>`;
  const original=('<svg>'+tag+content+'</svg>').repeat(2);
  assert.equal(printableArchive(original),('<svg>'+content+'</svg>').repeat(2));
  assert.match(original,/alice/);
 }
});
