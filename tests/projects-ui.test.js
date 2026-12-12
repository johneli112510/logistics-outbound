// Exercise the outbound event handlers with a minimal DOM and the Worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
test('Project form opens a linked sample with separate controls and returns to a single project row',async()=>{
 const env=fixture(),events={};
 const app={querySelectorAll(){return []},querySelector(){return null},addEventListener(k,fn){events[k]=fn}};
 const other={addEventListener(){},querySelector(){return other}};
 globalThis.window=other;
 globalThis.document={querySelector(k){return k==='#app'?app:other}};
 globalThis.fetch=async(url,opts={})=>worker.fetch(new Request('https://test.local'+url,{...opts,headers:{...opts.headers,Origin:'https://test.local','X-Logistics-Request':'1',Authorization:'Basic '+btoa('tester:local-test-only-password-123')}}),env);
 const main=await (await fetch('/api/shipments',{method:'POST',body:JSON.stringify({orderNo:'ORDER',projectCode:'ME-123',kind:'Export',customer:'KSA Buyer',destination:'Riyadh',lines:[],trucks:[]})})).json();
 const wait=async()=>{for(let i=0;i<200&&app.inert;i++)await new Promise(r=>setTimeout(r,2));assert.equal(app.inert,false)};
 await import('../public/desk.js');await wait();
 const click=async(action,arg='')=>{events.click({target:{closest(){return {dataset:{action,arg}}}}});await wait()};
 await click('open',main.id);assert.match(app.innerHTML,/Project monitoring/);
 const Original=globalThis.FormData;
 globalThis.FormData=class extends Original{constructor(){super();this.set('type','Sample');this.set('ref','FR33')}};
 events.submit({preventDefault(){},target:{id:'project-branch',dataset:{root:main.id,version:1}}});
 await wait();globalThis.FormData=Original;
 assert.match(app.innerHTML,/Sample · FR33/);
 assert.doesNotMatch(app.innerHTML,/Add main truck|Add order line|data-path="destination" value="Riyadh"/);
 await click('sample');await click('sampleTruck');await click('load','0');
 assert.match(app.innerHTML,/FR33\.01/);assert.match(app.innerHTML,/Sample Truck 1/);
 globalThis.confirm=()=>true;await click('back');
 assert.equal(app.innerHTML.match(/data-action="open"/g).length,1);
});
