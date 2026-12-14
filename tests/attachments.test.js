import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
const order={orderNo:'770-TEST',customer:'Shop',project:'Project',kind:'Export',currency:'AED',lines:[{qty:2,ref:'2.1',description:'Display',price:10,uom:'set'}],trucks:[{plate:'A1',loads:[{line:0,qty:1,pallet:'ME-01'}]}]};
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
import {documentPanels,fileList,connectFiles} from '../public/attachments.js';
function files(env){
 return async(path,body,name='نسخة.pdf',expected=body?201:200,admin=false)=>{
  const origin='https://test.local',user=admin?'admin':'staff';
  const headers={Origin:origin,'X-Logistics-Request':'1',Authorization:'Basic '+btoa(user+':sample-'+user),'X-File-Info':encodeURIComponent(JSON.stringify({name,category:'Attested invoice',ref:'ATT-01'}))};
  const r=await worker.fetch(new Request(origin+'/api/'+path,{method:body?'POST':'GET',headers,body}),env);
  assert.equal(r.status,expected,r.status===expected?'':await r.text());
  return r.headers.get('Content-Disposition')?r.text():r.json();
 };
}
test('Project files follow actual project through partial deliveries and samples, delivery files stay separate',async()=>{
 const {env,call,create}=setup(),f=files(env),a=await create(),p='shipments/'+a.id;
 const path=p+'/files/',one=await f(path+'project','%PDF-one'),two=await f(path+'delivery','%PDF-two');
 const issued=await call(p+'/issue','POST',1);
 const next=await call(p+'/next','POST',2),sample=await call(p+'/branch','POST',2,{type:'Sample',ref:'Paris'},'staff',201);
 for(const row of [next,sample]){
  const other='shipments/'+row.id+'/files/';
  assert.equal(await f(other+'project/'+one.id),'%PDF-one');
  assert.deepEqual(await f(other+'delivery'),[]);
  await f(other+'delivery/'+two.id,undefined,undefined,404);
 }
 const unrelated=await call('shipments','POST',0,{...order,orderNo:'Other'},'staff',201);
 await f('shipments/'+unrelated.id+'/files/project/'+one.id,undefined,undefined,404);
 await f('shipments/'+next.id+'/files/project','%PDF-another');
 const rows=await f(path+'project');
 assert.equal(rows.length,2);assert.equal(rows[0].actor,'staff');assert.equal(rows[0].name,'نسخة.pdf');
 assert.deepEqual(await call(p),issued);
});
test('Attested files survive return, reissue, dispatch and recycling without changing official copies',async()=>{
 const {env,call}=setup(),f=files(env);
 const a=await call('shipments','POST',0,{...order,destination:'Dubai',dispatch:'2026-12-14',trucks:[{...order.trucks[0],driver:'Test'}]},'staff',201);
 const p='shipments/'+a.id,d=p+'/files/delivery',bin='recycle/outbound/'+a.id;
 await call(p+'/issue','POST',1);
 const copy=await call(p+'/documents');
 const file=await f(d,'%PDF-attested');assert.deepEqual(await call(p+'/documents'),copy);
 await call(p+'/return-to-draft','POST',2);
 await call(p+'/issue','POST',3);await call(p+'/dispatch','POST',4);
 await f(d,'%PDF-customs');await call(p+'/return-to-draft','POST',5,null,'staff',409);
 await call(d+'/'+file.id+'/archive','POST');assert.equal((await f(d)).find(x=>x.id===file.id).archived,1);
 await call(d+'/'+file.id+'/restore','POST');assert.equal(await f(d+'/'+file.id),'%PDF-attested');
 await call(p,'DELETE',5);await f(d,undefined,undefined,404);
 await call(bin,'POST',6);assert.equal((await f(d)).length,2);
 await call(p,'DELETE',7);await call(bin,'DELETE',8,null,'staff',403);
 await call(bin,'DELETE',8,null,'admin');
 assert.equal(env.POD.list({prefix:'outbound-files/'}).objects.length,0);
});
test('Authentication, extension, signature and size checks',async()=>{
 const {env,create}=setup(),a=await create(),f=files(env),d='shipments/'+a.id+'/files/project';
 assert.equal((await worker.fetch(new Request('https://test.local/api/'+d),env)).status,401);
 await f(d,'wrong content','file.pdf',400);await f(d,'%PDF-test','file.exe',400);
 await f(d,new Uint8Array(15*1024*1024+1),'file.pdf',413);
 assert.deepEqual(await f(d),[]);
 await f(d,new Uint8Array([255,216,255,1]),'image.jpg');
 await f(d,new Uint8Array([137,80,78,71,13,10,26,10]),'scan.png');
});
test('Saved deliveries show two file panels and escaped labels',()=>{
 assert.doesNotMatch(documentPanels({}),/type="file"/);
 const html=documentPanels({id:'123',branchRef:'<test>',delivery:2});
 assert.match(html,/Project documents/);assert.match(html,/Delivery documents/);assert.doesNotMatch(html,/<test>/);
 assert.match(fileList([{name:'<img>.pdf',id:'1',actor:'test',category:'test',created:'2026-12-14T01:00Z'}],'/'),/&lt;img&gt;/);
});
test('Panel sends multiple files to the selected scope and refreshes its list',async()=>{
 const {env,create}=setup(),a=await create(),orig=globalThis.fetch;
 globalThis.fetch=(url,opts={})=>worker.fetch(new Request('https://test.local'+url,{...opts,headers:{...opts.headers,Origin:'https://test.local',Authorization:'Basic '+btoa('staff:sample-staff')}}),env);
 try{
 const form={elements:{files:{files:[new File(['%PDF-a'],'a.pdf'),new File(['%PDF-b'],'b.pdf')]},category:{value:'Attested invoice'},ref:{value:'INV'}},reset(){}};
 const list={},status={},elements={form,'[role=status]':status,'[data-file-list]':list,'[data-refresh-files]':{}};
 const box={dataset:{files:'delivery'},querySelector:k=>elements[k],addEventListener(){}};
 let result;
 connectFiles({querySelectorAll:()=>[box]},a.id,fn=>{result=fn()});
 form.onsubmit({preventDefault(){},stopPropagation(){}});await result;
 assert.match(status.textContent,/2 file/);assert.match(list.innerHTML,/a.pdf/);assert.match(list.innerHTML,/b.pdf/);
 assert.deepEqual(await files(env)('shipments/'+a.id+'/files/project'),[]);
 }finally{globalThis.fetch=orig}
});
