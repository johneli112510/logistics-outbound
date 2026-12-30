import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeFile} from '../public/office-native.js';
import {readFileSync} from 'node:fs';
const art=()=>Object.assign([],{art:{h:75,png:new Uint8Array([137,80,78,71,255])}});
const page=()=>[art(),[{start:0,end:25,value:'2.10',border:true},{start:25,end:100,value:'=Desk & كرسي',border:true}],art(),art()];
for(const doc of [true,false])test((doc?'Word':'Excel')+' stores native editable fields and independent artwork',async()=>{
 const blob=nativeFile([page(),page()],doc);
 const data=await blob.text();
 assert.ok(data.includes('art6.png'));
 assert.ok(data.includes(doc?'<w:tbl>':'<sheetData>'));
 assert.ok(data.includes(doc?'<w:t xml:space="preserve">=Desk &amp; كرسي':'<c r="B2" s="3" t="inlineStr"><is><t xml:space="preserve">=Desk &amp; كرسي'));
 assert.ok(data.includes(doc?'<w:drawing>':'<xdr:oneCellAnchor>'));
 assert.doesNotMatch(data,/<f>|txbxContent|xdr:txBody|TargetMode="External"/);
});
test('Native editing is the default, fixed pages explicitly labelled',()=>{
 const js=readFileSync(new URL('../public/desk.js',import.meta.url),'utf8');
 assert.match(js,/id="office-layout"><option value="native">/);
 assert.match(js,/fixed page image \(not editable\)/);
});
