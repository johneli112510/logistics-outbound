import test from 'node:test';
import assert from 'node:assert/strict';
import {remainingLines} from '../public/delivery.js';
import {matrix,fullTable,readSeries} from '../public/order-summary.js';
import {workbook} from '../public/summary-excel.js';
const truck=(plate,...loads)=>({plate,dispatch:'2026-12-14',loads:loads.map(([line,qty,percent])=>({line,qty,percent}))});
const a={id:'a',orderNo:'TRAINING',project:'Sample fit-out',projectCode:'DEMO',stage:'Delivered',delivery:1,revision:1,currency:'AED',lines:[
 {ref:'1.1',description:'Cabinet',qty:1},{ref:'1.1',description:'Display',qty:10},{ref:'2.10',description:'Counter',qty:1,price:100,partCount:3},{sample:true,qty:1}],
 trucks:[truck('86746',[0,1],[1,3],[2,1,50]),truck('SAMPLE',[3,1])]};
const b={...a,id:'b',parentId:'a',stage:'Issued',delivery:2,lines:remainingLines(a),trucks:[truck('12345',[0,2],[1,1,25])]};
const c={...b,id:'c',parentId:'b',stage:'Draft',delivery:3,lines:remainingLines(b),trucks:[truck('00012',[0,1],[1,1,25]),truck('V2',[0,2])]};
const branch={...a,id:'var',branchOf:'a',branchType:'Variation'};
const api=rows=>async path=>path===''?rows:rows.find(r=>r.id===path.slice(1));
test('D1, D2 and D3 show the same totals and repeated BOQ refs are independent',async()=>{
 for(const view of [a,b,c]){
  const model=matrix(await readSeries(view,api([branch,c,a,b])),view);
  assert.equal(model.groups.length,3);
  assert.deepEqual(model.rows.map(r=>r.left),[0,2,'0 parts']);
  assert.deepEqual(model.rows[1].cells,[3,3,2,2,1,2,3]);
  assert.match(model.rows[2].detail,/100% allocated · AED 0.00/);
  assert.doesNotMatch(fullTable(model),/SAMPLE/);
  assert.match(fullTable(model),/D3 · Draft/);
 }
 assert.deepEqual(await readSeries(branch,api([branch,c,a,b])),[branch]);
});
test('A refresh picks up new, changed and recycled successors without overwriting local data',async()=>{
 const prior=await readSeries(a,api([a,b]));
 const later=await readSeries(a,api([a,b,c]),prior);
 assert.equal(later.length,3);
 const changed={...c,revision:2,trucks:[]};
 const fresh=await readSeries(a,api([a,b,changed]),later);
 assert.equal(matrix(fresh,a).rows[1].left,5);
 assert.match(fullTable(matrix(fresh,a)),/No main trucks/);
 assert.equal((await readSeries(a,api([a,b]),fresh)).length,2);
 await assert.rejects(readSeries(a,api([{...a,revision:2}])),/changed/);
 await assert.rejects(readSeries(c,api([a,c])),/Incomplete/);
});
test('Excel uses text cells for references and user content, separate worksheets and truck totals',async()=>{
 const model=matrix([a,b,c],a);
 model.rows[1].description='=1+2 & <text>';
 const file=workbook(model,true);
 const data=await file.text();
 assert.match(data,/sheet name="Deliveries"/);assert.match(data,/sheet name="Order summary"/);
 assert.match(data,/2\.10/);assert.match(data,/V2/);assert.match(data,/14\/12\/2026/);
 assert.match(data,/=1\+2 &amp; &lt;text&gt;/);assert.doesNotMatch(data,/<f>/);assert.match(data,/unsaved/);
});
test('Outbound screen opens D1 with D2 present, refreshes after D3 and downloads Excel',async()=>{
 const events={},panel={querySelector(){return null}},rows=[a,b];
 const app={querySelectorAll(){return []},querySelector(k){return k==='#draft-balance'?panel:null},addEventListener(k,fn){events[k]=fn}};
 const other={addEventListener(){},querySelector(){return other}};
 let file;
 globalThis.window=other;
 globalThis.document={querySelector(k){return k==='#app'?app:other},createElement(){return {click(){file=this.download}}}};
 globalThis.fetch=async url=>Response.json(url==='/api/shipments'?rows:rows.find(r=>url.endsWith('/'+r.id))||[]);
 const wait=async()=>{for(let i=0;i<100&&app.inert;i++)await new Promise(r=>setTimeout(r,3));assert.equal(app.inert,false)};
 await import('../public/desk.js');await wait();
 const click=async(action,arg='')=>{events.click({target:{closest(){return {dataset:{action,arg}}}}});await wait()};
 await click('open','a');
 await new Promise(r=>setTimeout(r,5));
 assert.match(panel.innerHTML||'',/D2 · Issued/);
 rows.push(c);
 await click('summary-refresh');assert.match(panel.innerHTML,/D3 · Draft/);
 const original=globalThis.setTimeout;
 globalThis.setTimeout=(fn,ms)=>original(fn,ms===30000?1:ms);
 try{await click('summary-excel');assert.equal(file,'Order-summary-DEMO.xlsx')}finally{globalThis.setTimeout=original}
});
