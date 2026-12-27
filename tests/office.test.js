import test from 'node:test';
import assert from 'node:assert/strict';
import {word,workbook,collect} from '../public/office.js';
const pages=[[[{start:0,end:50,value:'2.10'},{start:50,end:100,value:'=1+2 & كرسي'}]]];
for(const fn of [word,workbook])test(fn.name+' exports editable escaped text without formulas',async()=>{
 const blob=fn(pages),data=await blob.text();
 assert.ok(data.startsWith('PK'));assert.match(data,/2\.10/);assert.match(data,/=1\+2 &amp; كرسي/);assert.doesNotMatch(data,/<f>/);
});
test('Missing forms are rejected',()=>assert.throws(()=>collect([])));
