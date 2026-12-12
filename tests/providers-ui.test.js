// Minimal DOM adapter for the comparison editor. No browser layout assertions.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
test('Editor opens, calculates, saves and submits a provider offer via the Worker',async()=>{
 const env=fixture();env.STAFF_ADMIN='tester';
 const nodes=new Map();
 const get=k=>{if(!nodes.has(k))nodes.set(k,{value:'',dataset:{}});return nodes.get(k)};
 const root=get('#workspace');root.querySelector=get;
 globalThis.document={querySelector:get};
 globalThis.window={addEventListener(){},scrollTo(){}};
 globalThis.fetch=(url,opts={})=>worker.fetch(new Request('https://test.local'+url,{...opts,headers:{...opts.headers,'X-Logistics-Request':'1',Origin:'https://test.local',Authorization:'Basic '+btoa('tester:local-test-only-password-123')}}),env);
 const p=await (await fetch('/api/providers/company',{method:'POST',body:JSON.stringify({name:'Local <test>',approved:true})})).json();
 const wait=async()=>{for(let i=0;i<100&&root.inert;i++)await new Promise(r=>setTimeout(r,2));assert.equal(root.inert,false)};
 const click=async act=>{root.onclick({target:{dataset:{act}}});await wait()};
 function set(name,value){const t=get('[name="'+name+'"]');Object.assign(t,{name,value});root.oninput({target:t})}
 await import('../public/providers.js');
 await wait();await click('new');
 set('id0',p.id);set('title','Trial');set('ref0','Q-1');set('freight0','1,200');set('days0','3');set('selected',p.id);set('reason','Fastest');
 assert.match(get('#advice').textContent,/1,200.00/);
 get('form').onsubmit({preventDefault(){}});await wait();
 assert.match(root.innerHTML,/Submit for approval/);
 await click('submit');assert.match(root.innerHTML,/Approve selection/);
 assert.match(get('#matrix').innerHTML,/Local &lt;test&gt;/);
});
