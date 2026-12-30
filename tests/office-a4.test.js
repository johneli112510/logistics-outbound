import test from 'node:test';
import assert from 'node:assert/strict';
import {packageA4,renderA4} from '../public/office-a4.js';
const png=Uint8Array.from([137,80,78,71,13,10,26,10,255,254,253]);
for(const word of [true,false])test('A4 '+(word?'Word':'Excel')+' embeds two binary pages and safely escapes editable content',async()=>{
 const pages=[{png,boxes:[{x:100,y:50,w:150,h:24,size:10,value:'A & <B> دبي'}]},{png,boxes:[]}];
 const data=Buffer.from(await packageA4(pages,word).arrayBuffer());
 assert.ok(data.includes(png));assert.ok(data.includes('page2.png'));
 assert.ok(data.includes('A &amp; &lt;B&gt; دبي'));
 assert.ok(data.includes(word?'w:pageBreakBefore':'sheet2.xml'));
 assert.ok(data.includes(word?'w:txbxContent':'xdr:txBody'));
 assert.ok(!data.includes('TargetMode="External"'));
});
test('A4 fixed Excel page has an image and no editable text boxes',async()=>{
 const data=await packageA4([{png,boxes:[]}],false).text();
 assert.ok(data.includes('xdr:pic'));assert.ok(!data.includes('xdr:txBody'));
 assert.ok(data.includes('paperSize="9"'));
});
test('Unsupported archives do not silently download blank pages',async()=>{
 await assert.rejects(renderA4([{querySelectorAll:()=>[]}],true),/editable tables/);
});
