// Editor interaction with the Worker and a minimal DOM. Layout needs a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
test('Customs dashboard, local case preview, creation, task save and reload',async()=>{
 const env=fixture(),nodes=new Map(),native=globalThis.FormData;
 const fields={kind:'Local',ref:'LOCAL-01',start:'Free zone',end:'Local warehouse provider',from:'AE',to:'AE',mode:'Road',transit:'',owner:'tester',purpose:'Collection',warehouse:'Test WH'};
 const get=k=>{if(!nodes.has(k))nodes.set(k,{value:'',dataset:{},querySelectorAll(){return []},scrollIntoView(){}});return nodes.get(k)};
 const root=get('#customs');root.querySelector=get;
 globalThis.location={search:''};
 globalThis.window={addEventListener(){},scrollTo(){}};
 globalThis.document={querySelector:get};
 globalThis.FormData=class extends native{constructor(form){super();for(const [k,v] of Object.entries(form.fields||fields))this.set(k,v)}};
 globalThis.fetch=async(url,opts={})=>worker.fetch(new Request('https://test.local'+url,{...opts,headers:{...opts.headers,Origin:'https://test.local',Authorization:'Basic '+btoa('tester:local-test-only-password-123')}}),env);
 const wait=async()=>{for(let i=0;i<150&&root.inert;i++)await new Promise(r=>setTimeout(r,2));assert.equal(root.inert,false)};
 const click=async action=>{root.onclick({target:{closest(){return {dataset:{action}}}}});await wait()};
 const submit=async(op,values)=>{root.onsubmit({preventDefault(){},target:{dataset:{op},fields:values,querySelectorAll(){return []}}});await wait()};
 try{
  await import('../public/customs.js');await wait();assert.match(root.innerHTML,/New case/);
  await click('new');
  get('[name="kind"]').value='Local';root.onchange({target:{name:'kind',value:'Local',form:{dataset:{op:'create'}}}});get('[name="kind"]').value='Local';
  await wait();
  await submit('create',fields);
  assert.match(root.innerHTML,/LOCAL-01/);
  assert.match(root.innerHTML,/gate pass and validity/);
  assert.match(root.innerHTML,/Download checklist CSV/);
  await submit('task/0',{status:'On hold',note:'Waiting for confirmation',owner:'tester'});
  assert.match(root.innerHTML,/Waiting for confirmation/);
  assert.match(root.innerHTML,/Optional attachment/);
  assert.doesNotMatch(root.innerHTML,/type="file" required/);
  assert.match(root.innerHTML,/value="Not Required"/);
  await submit('task/0',{status:'Not Required',owner:'tester',note:''});
  assert.match(root.innerHTML,/Task history · 2/);
  assert.match(root.innerHTML,/On hold → Not Required/);
  assert.match(root.innerHTML,/Waiting for confirmation → —/);
  await submit('task/0',{status:'Completed',completed:'2026-12-12',owner:'tester'});
  assert.match(root.innerHTML,/Not Required → Completed/);
  assert.match(root.innerHTML,/→ 12\/12\/2026/);
  assert.match(root.innerHTML,/Move to Recycle Bin/);
  const normal=globalThis.fetch;
  let savedUrl;
  globalThis.fetch=async(url,opts={})=>{
   if(!opts.method||opts.method==='GET'){savedUrl=url;throw Error('Interrupted reload')}
   return normal(url,opts);
  };
  await submit('task/0',{status:'Pending',owner:'tester'});
  assert.match(root.innerHTML,/Saved successfully/);
  assert.doesNotMatch(root.innerHTML,/Save task/);
  globalThis.fetch=normal;
  assert.equal((await (await fetch(savedUrl)).json()).tasks[0].status,'Pending');
  root.onclick({target:{closest:()=>({dataset:{action:'open',key:savedUrl.split('/').at(-1)}})}});await wait();
  globalThis.confirm=()=>false;await click('bin');assert.match(root.innerHTML,/LOCAL-01/);
  globalThis.confirm=()=>true;await click('bin');
  assert.match(get('#results').innerHTML,/No matching cases/);
  assert.equal((await (await fetch('/api/recycle/customs')).json()).items.length,1);
 }finally{globalThis.FormData=native}
});
