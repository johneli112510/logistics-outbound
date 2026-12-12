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
 for(const label of ['D1 · Main Truck 1','D2 · Main Truck 1','D3 · Main Truck 1','D3 · Main Truck 2','DXB-04','11/12/2026'])assert.ok(html.includes(label));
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

test('interleaved sample trucks do not consume main numbers or order columns',async()=>{
 const {truckRoster}=await import('../public/delivery.js');
 const s={...first,trucks:[truck('S1',[1,1]),truck('M1',[2,2]),truck('S2',[1,1]),truck('M2',[2,3],[1,1])]};
 assert.deepEqual(truckRoster(s).map(r=>r.label),['Sample Truck 1','Main Truck 1','Sample Truck 2','Main Truck 2']);
 const html=orderSummary(s);
 assert.match(html,/D1 · Main Truck 2<small>M2/);
 assert.doesNotMatch(html,/Sample Truck|<small>S[12]|Main Truck 3/);
 assert.equal(row(html,'Table').at(-1),'5');
 const history=orderSummary(next(s,truck('M3',[1,2])),[s]);
 assert.match(history,/D1 · Main Truck 2<small>M2/);
 assert.match(history,/D2 · Main Truck 1<small>M3/);
 assert.doesNotMatch(history,/<small>S[12]/);
});
test('empty draft truck selection survives save and actual mixed load takes priority',async()=>{
 const {draft}=await import('../src/model.js');
 const {truckRoster}=await import('../public/delivery.js');
 const input={lines:[{ref:'A',qty:1},{ref:'B',sample:true,qty:1}],trucks:[
 {sampleTruck:true,loads:[]},{sampleTruck:false,loads:[]}]};
 const saved=draft(input,null,true);
 const reopened=draft(saved,saved,true);
 assert.deepEqual(truckRoster(reopened).map(r=>r.label),['Sample Truck 1','Main Truck 1']);
 reopened.trucks[0].loads=[{line:1,qty:1},{line:0,qty:1}];
 assert.deepEqual(truckRoster(reopened).map(r=>r.label),['Main Truck 1','Main Truck 2']);
});
test('main-first display retains original proof and print indexes',async()=>{
 const {truckRoster,truckShipment}=await import('../public/delivery.js');
 const {updateTruck}=await import('../src/model.js');
 const s={...first,lines:first.lines.map(l=>({price:20,...l})),stage:'In transit',events:[],trucks:[truck('S1',[1,1]),truck('M1',[2,1]),truck('S2',[1,1]),truck('M2',[2,1])]};
 const main=truckRoster(s).filter(r=>!r.isSample);
 assert.deepEqual(main.map(r=>r.index),[1,3]);
 assert.equal(truckShipment(s,main[1].index).trucks[0].plate,'M2');
 updateTruck(s,main[1].index,'Delivered','',{key:'M2-proof'},'tester');
 assert.equal(s.trucks[3].pod.key,'M2-proof');
 assert.equal(s.trucks[1].pod,undefined);
 assert.equal(s.events[0].plate,'M2');
});
