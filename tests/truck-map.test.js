import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mapArchive} from '../public/map-xlsx.js';
import {previewMap} from '../public/truck-map.js';
import {zip} from '../public/summary-excel.js';
import {draft} from '../src/model.js';
import {documentHTML} from '../public/documents.js';
const truck={plate:'T1',packingNo:'770.01',opening:'Rear',loads:[{line:0,pallet:'ME-01',qty:1,parts:[{pallet:'ME-02'}]},{line:1,pallet:'ME-01',qty:1},{line:2,pallet:'ME-03',qty:1,mapPosition:'12 Left lower'}]};
const cells={B9:'Bay',C9:'Lower ID',F9:'Lower ID',I9:'Lower ID',K9:'Upper ID',I4:'t1',D5:'770.01',D6:'Left side',I6:'Bay 02',C10:'ME-01',D10:'Yes',E10:'ME-02'};
for(let i=0;i<12;i++)cells['B'+(i+10)]=String(i+1).padStart(2,'0');
test('read the actual deflated Excel template and a stored workbook',async()=>{
 const blob=new Blob([await readFile(new URL('../public/Truck-Mapping-Template.xlsx',import.meta.url))]);
 const read=await mapArchive(Object.assign(blob,{name:'test.xlsx'}));
 assert.match(await read('xl/worksheets/sheet1.xml'),/Lower ID/);
 const raw=zip({'test.xml':'résumé'});
 assert.equal(await (await mapArchive(Object.assign(raw,{name:'test.xlsx'})))('test.xml'),'résumé');
});
test('wrong formats, corrupt and oversized files stop before import',async()=>{
 await assert.rejects(mapArchive({name:'test.xls'}),/XLSX/);
 await assert.rejects(mapArchive({name:'test.xlsx',size:5000000}),/3 MiB/);
 await assert.rejects(mapArchive(Object.assign(new Blob(['bad']),{name:'bad.xlsx'})),/Invalid Excel/);
});
test('preview leaves original intact, maps shared IDs, preserves omissions and survives draft validation',()=>{
 const original=structuredClone(truck);
 const {copy,rows,omitted}=previewMap(truck,cells);
 assert.deepEqual(original,truck);
 assert.equal(rows.length,2);
 assert.deepEqual(omitted,['ME-03']);
 assert.equal(copy.loads[2].mapPosition,'12 Left lower');
 assert.equal(copy.loads[1].mapPosition,'01 Left lower');
 assert.equal(copy.loads[0].stackable,'Yes');
 assert.equal(copy.loads[0].parts[0].stackable,'Check');
 const s=draft({lines:[{qty:1},{qty:1},{qty:1}],trucks:[copy]},null,true);
 const html=documentHTML(s,0,0);
 for(const word of ['01 Left upper','01 Left lower','Left side','Bay 02'])assert.ok(html.includes(word));
});
test('all lanes and last bay, blank stackability and retained notes',()=>{
 const {copy}=previewMap({...truck,openingNote:'Keep'},{...cells,I6:'',F21:'ME-03',I10:'ME-02',E10:''});
 assert.equal(copy.loads[2].mapPosition,'12 Centre lower');
 assert.equal(copy.loads[0].parts[0].mapPosition,'01 Right lower');
 assert.equal(copy.loads[2].stackable,'Check');
 assert.equal(copy.openingNote,'Keep');
});
for(const [msg,patch,expected] of [
 ['wrong truck',{I4:'T2'},/Vehicle/],['wrong number',{D5:'123'},/Packing list/],
 ['unassigned',{C10:'Unknown'},/not assigned/],['duplicate',{F10:'ME-01'},/twice/],
 ['missing lower',{C10:''},/lower package/],['no stacking',{D10:'No'},/requires Yes/],
 ['uncertain stacking',{D10:'Check'},/requires Yes/],['bad opening',{D6:'XYZ'},/opening/],
 ['shifted rows',{B12:'8'},/bay number/],['omitted collision',{C21:'ME-02',E10:''},/occupies/]
])test('Reject '+msg,()=>assert.throws(()=>previewMap(truck,{...cells,...patch}),expected));
