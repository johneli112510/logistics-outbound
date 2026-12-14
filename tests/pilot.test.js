import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {importLines} from '../public/csv.js';
import {fixture} from './fixture.js';
const base='https://local.test', path='/api/shipments',auth='Basic '+btoa('tester:local-test-only-password-123');
test('CSV accepts quoted commas, protects leading zeroes and rejects broken rows',()=>{
 const header='ref,description,hs,origin,uom,qty,price\r\n';
 assert.equal(importLines(header+'01,"a,b",002,AE,pcs,2,3')[0].hs,'002');
 assert.throws(()=>importLines(header+'a,b,c'));assert.throws(()=>importLines(header+'a,"open'))
});
test('authenticated order, conflicts, allocations, dispatch, proof and closure',async()=>{
 const env=fixture();
 async function call(url,method='GET',body,rev,overrides={}){const headers={Authorization:auth,Origin:base,'X-Logistics-Request':'1',...overrides};if(rev)headers['If-Match']=String(rev);return worker.fetch(new Request(base+url,{method,headers,body:body instanceof FormData?body:JSON.stringify(body)}),env)}
 assert.equal((await call('/', 'GET',undefined,0,{Authorization:''})).status,303);
 const order={orderNo:'T-1',project:'Pilot',customer:'Example',kind:'Export',currency:'AED',dispatch:'2026-12-09',destination:'Test',lines:[{ref:'01',description:'counter',uom:'pcs',qty:10,price:25}],trucks:[{plate:'A',driver:'First',loads:[{line:0,qty:6}]},{plate:'B',driver:'Second',loads:[{line:0,qty:3}]}]};
 assert.equal((await call(path,'POST',order,0,{Origin:'https://other.test'})).status,403);
 const created=await call(path,'POST',order);assert.equal(created.status,201);const s=await created.json(),url=path+'/'+s.id;
 assert.equal((await call(path,'POST',order)).status,409);
 assert.equal((await call(url+'/dispatch','POST',undefined,99)).status,409);
 order.trucks[1].loads[0].qty=5;assert.equal((await call(url,'PUT',order,1)).status,400);
 order.trucks[1].loads[0].qty=4;assert.equal((await call(url,'PUT',order,1)).status,200);
 assert.equal((await call(url,'PUT',order,1)).status,409);assert.equal((await call(url+'/dispatch','POST',undefined,2)).status,200);
 assert.equal((await call(url,'PUT',order,3)).status,409);
 const data=new FormData();data.set('status','Delivered');data.set('note','Received at site');
 assert.equal((await call(url+'/events/0','POST',data,3)).status,400);
 data.set('proof',new Blob(['%PDF-1.4 test']), 'proof.pdf');
 const first=await(await call(url+'/events/0','POST',data,3)).json();assert.equal(first.stage,'In transit');assert.equal(first.trucks[1].status,'Dispatched');
 assert.equal((await call(url+'/events/0','POST',data,4)).status,409);
 const done=await(await call(url+'/events/1','POST',data,4)).json();assert.equal(done.stage,'Delivered');assert.equal(done.events.length,3);assert.equal(done.events[2].actor,'tester');
 assert.equal((await call(url+'/pod/0','GET',undefined,0,{Authorization:''})).status,401);
 assert.equal(await(await call(url+'/pod/0')).text(),'%PDF-1.4 test');
 assert.equal((await(await call(path)).json())[0].stage,'Delivered')
});
import {documentHTML} from '../public/documents.js';
test('three document layouts use saved quantities, escaped text, stable references and rounded currency',()=>{
 const s={id:'1234',orderNo:'DEMO',currency:'AED',lines:[{ref:'A',description:'<Sample>',qty:10,price:125.5},{ref:'B',qty:4,price:200}],trucks:[{plate:'Truck-A',packingNo:'770-M402453.01',loads:[{line:0,qty:10,pallet:'P1'}]},{plate:'Truck-B',loads:[{line:1,qty:4,pallet:'P2'}]}]};
 const a=documentHTML(s,0,0),p=documentHTML(s,1),i=documentHTML(s,2);
 assert.match(a,/770-M402453\.01/);assert.doesNotMatch(a,/Truck-B/);assert.match(a,/&lt;Sample&gt;/);
 assert.match(p,/PL-DEMO/);assert.match(p,/2 Pallets/);assert.doesNotMatch(p,/125.50/);
 assert.match(i,/CI-DEMO/);assert.match(i,/2,055\.00/)
});
test('Store Makers forms preserve approved line rounding, pallet totals and page numbers',()=>{
 const l={ref:'1.4',hs:'940360900001',origin:'UAE',description:'Tower showcase',qty:2,uom:'Pcs',price:14087.49,netAmount:'28174.97'};
 const s={orderNo:'D-2',invoiceNo:'770-TEST',currency:'AED',lines:[l],vatRate:'0',trucks:[{plate:'A',loads:[
  {line:0,qty:1,pallet:'ME-01',drawing:'05A_F',netKg:'80',grossKg:'172'},
  {line:0,qty:1,pallet:'ME-01',drawing:'02B'}]}]};
 const bill=documentHTML(s,2),pack=documentHTML(s,1);assert.match(bill,/28,174.97/);assert.doesNotMatch(bill,/28,174.98/);
 assert.match(bill,/VAT 0%/);assert.match(bill,/Commercial Invoice No. 770-TEST/);assert.match(pack,/Gross weight: 172 kg/);assert.match(pack,/05A_F/);assert.equal(pack.split('>ME-01<').length,2);
 s.lines=Array.from({length:110},()=>l);s.trucks[0].loads=s.lines.map((_,line)=>({line,qty:2}));const long=documentHTML(s,2),pages=(long.match(/<svg /g)||[]).length;assert.ok(pages>1);assert.ok(long.includes('Page '+pages+'/'+pages));assert.equal((long.match(/COMPANY STAMP:/g)||[]).length,1)
});
import {draft,dispatch} from '../src/model.js';
test('multipart allocation survives draft round-trip and dispatch; two pallets share one packing quantity and invoice line',()=>{
 const input={orderNo:'EXAMPLE',project:'Shop',customer:'Client',destination:'Site',dispatch:'2026-12-09',kind:'Export',currency:'AED',vatRate:'0',lines:[{ref:'1.3',description:'Display Unit 3',hs:'940360900001',origin:'UAE',qty:1,uom:'Pcs',price:61976.52}],trucks:[{plate:'A',driver:'Driver',loads:[{line:0,qty:1,packUom:'set',drawing:'102_F',pallet:'ME-03',dimensions:'2550x1100x1500H',netKg:'259',grossKg:'348',parts:[{drawing:'102_F',pallet:'ME-04',dimensions:'1050x800x1400H',netKg:'138',grossKg:'219'}]}]}]};
 const s={...draft(JSON.parse(JSON.stringify(draft(input)))),stage:'Draft'};
 let p=documentHTML(s,1);assert.match(p,/DRAFT PREVIEW/);assert.equal(p.split('>1.3<').length-1,2);assert.equal(p.split('>set<').length-1,1);assert.match(p,/Gross weight: 567 kg/);assert.match(p,/Net weight: 397 kg/);
 dispatch(s);p=documentHTML(s,1);const i=documentHTML(s,2);
 assert.doesNotMatch(p,/DRAFT PREVIEW/);assert.equal(i.split('>1.3<').length-1,1);assert.match(i,/61,976.52/);assert.match(i,/>Pcs</);
 assert.match(p,/ME-03/);assert.match(p,/ME-04/);assert.match(documentHTML(s,0,0),/ME-04/);
});
