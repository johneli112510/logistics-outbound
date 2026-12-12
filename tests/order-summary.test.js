import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orderSummary} from '../public/order-summary.js';
import {remainingLines} from '../public/delivery.js';
const truck=(plate,...loads)=>({plate,dispatch:'2026-12-11',loads:loads.map(([line,qty,percent])=>({line,qty,percent}))});
const first={delivery:1,currency:'AED',lines:[
 {ref:'1',description:'Done',qty:1},{sample:true,description:'Sample',qty:1},
 {ref:'1',description:'Table',qty:10},{ref:'2.10',description:'Display',qty:1,partCount:3,price:100}],
 trucks:[truck('DXB-01',[0,1],[1,1],[2,2],[3,1,50])]};
const next=(s,...trucks)=>({delivery:s.delivery+1,parentId:String(s.delivery),currency:s.currency,lines:remainingLines(s),trucks});
const second=next(first,truck('DXB-02',[0,1],[1,1,25]));
const third=next(second,truck('DXB-03',[0,2],[1,1,25]),truck('DXB-04',[0,1],[0,1]));
const html=orderSummary(third,[first,second]);
const row=(str,name)=>str.split('<tr>').find(r=>r.includes('>'+name+'<')).split('</tr>')[0].replace(/<small>/g,' ').replace(/<\/td>/g,'|').replace(/<[^>]+>/g,'').split('|').slice(1,-1);
test('delivery number and truck number distinguish repeated truck labels',()=>{
 for(const label of ['D1 · Truck 1','D2 · Truck 1','D3 · Truck 1','D3 · Truck 2','DXB-04','2026-12-11'])assert.ok(html.includes(label));
});
test('completed lines remain, samples excluded and repeated references stay separate',()=>{
 assert.deepEqual(row(html,'Done'),['1','1','–','1','–','–','0','0']);
 assert.ok(!html.includes('Sample'));
 assert.deepEqual(row(html,'Table'),['10','2','1','3','2','2','4','3']);
});
test('staged deliveries retain percentage and amount',()=>{
 assert.deepEqual(row(html,'Display'),['1 unit 3 parts','1 part 50%','1 part 25%','2 parts 75%','1 part 25%','–','1 part 25%','0 parts 100% billed AED 0.00']);
});
test('missing history preserves carried amounts without inventing trucks',()=>{
 const fallback=orderSummary(third,[],'Loading');
 assert.deepEqual(row(fallback,'Table'),['10','3','2','2','4','3']);
 assert.ok(!fallback.includes('DXB-01'));
 assert.equal(row(fallback,'Display')[1],'2 parts 75%');
});
test('draft edits update totals and escape vehicle data',()=>{
 const edit=structuredClone(third);
 edit.trucks[0].plate='<new>';edit.trucks[0].loads[0].qty=3;
 const output=orderSummary(edit,[first,second]);
 assert.ok(output.includes('&lt;new&gt;'));
 assert.equal(row(output,'Table').at(-1),'2');
});
test('new draft without trucks still shows balance',()=>{
 assert.deepEqual(row(orderSummary({...first,trucks:[]}), 'Table'),['10','0','0','10']);
});
