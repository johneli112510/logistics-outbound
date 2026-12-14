import test from 'node:test';
import assert from 'node:assert/strict';
import {draft} from '../src/model.js';
import {documentHTML,loadingNumbers} from '../public/documents.js';
function delivery(){
 return {orderNo:'ORD',numberBase:'770-M402454',lines:[{ref:'2.10',description:'Cabinet',qty:1,uom:'set',price:8765},{ref:'2.17',description:'Chair',qty:1},{ref:'S',sample:true,qty:1}],
 trucks:[{plate:'ABC',dispatch:'2026-12-14',opening:'Rear + left',openingNote:'<Gate>',packingNo:'770-M402454.01',loads:[
 {line:0,qty:1,pallet:'ME-37',mapPosition:'01 Left',stackable:'No',parts:[{pallet:'ME-36',stackable:'Yes',mapPosition:'02 Right',netKg:'50'}]},
 {line:1,qty:1,pallet:'ME-36'}]},
 {plate:'DEF',packingNo:'FR.01',loads:[{line:2,qty:1,packageType:'Box',stackable:'Check'}]}]};
}
test('Draft mapping survives save and covers shared packages once without prices',()=>{
 const s=draft(delivery(),null,true);
 const html=documentHTML(s,0,0);
 for(const value of ['Rear + left','&lt;Gate&gt;','14/12/2026','01 Left','02 Right','No','Yes','2.17','2.10','770-M402454.01','Part 2'])assert.ok(html.includes(value),value);
 assert.doesNotMatch(html,/DEF|8765|<Gate>|LL-ORD/);
 assert.equal(html.match(/class="load-box"/g).length,2);
 assert.equal(html.match(/ME-36/g).length,1);
 assert.match(documentHTML(s,0,1),/Sample Truck 1.*Box/);
});
test('Loading numbers follow the exact registered selection or current truck number',()=>{
 const s=delivery(),h=[{kind:1,scope:'0',number:'old'},{kind:1,scope:'0',number:'new'},{kind:2,scope:'0',number:'invoice'},{kind:1,scope:'0,1',number:'group'}];
 assert.deepEqual(loadingNumbers(s,[0,1],false,h),['new','FR.01']);
 assert.deepEqual(loadingNumbers(s,[0,1],true,h),['group','group']);
 assert.deepEqual(loadingNumbers(s,[0,1],true,[],'suggested'),['suggested','suggested']);
 assert.deepEqual(loadingNumbers(s,[0],true),['770-M402454.01']);
 assert.match(documentHTML(s,0,1,'group'),/Loading list No. group/);
});
test('Reject invalid inputs and conflicting instructions on a shared pallet',()=>{
 const s=delivery();s.trucks[0].opening='Maybe';
 assert.throws(()=>draft(s,null,true),/opening/);
 s.trucks[0].opening='';s.trucks[0].loads[0].parts[0].stackable='invalid';
 assert.throws(()=>draft(s,null,true),/stackable/);
 const other=delivery();other.trucks[0].loads[1].stackable='No';
 assert.throws(()=>documentHTML(other,0,0),/conflicting stackable/);
});
