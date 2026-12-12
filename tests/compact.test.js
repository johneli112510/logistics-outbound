import test from 'node:test';
import assert from 'node:assert/strict';
import {archive} from '../src/orders.js';
import {fixture} from './fixture.js';
import {readIssued,issuedSheet,archiveDownload} from '../public/issued-v1.js';
import {truckShipment,combinedShipment} from '../public/delivery.js';
import {companyForm,receipt} from '../public/forms.js';
import {shipmentResponse,operation} from '../public/response.js';
import worker from './signed-client.js';

function example(){
 const lines=Array.from({length:65},(_,i)=>({ref:'2.'+i,description:'D.01.01 CABINET OF VIRTUOSITY - DISPLAY WASH BASIN '+i,hs:'940360900001',origin:'UAE',qty:1,price:5600,uom:'pcs',sample:i===64}));
 const trucks=['A','B','Sample'].map((plate,i)=>({plate,loads:lines.flatMap((l,line)=>Math.floor(line/32)===i?[{line,qty:1,pallet:'ME-'+line,dimensions:'1200x850x1000H',netKg:'100',grossKg:'140'}]:[])}));
 return {id:'demo',orderNo:'TEST',currency:'AED',numberBase:'770-A',sampleNumberBase:'770-B',lines,trucks,stage:'Draft',createdBy:'private-user',events:[],choices:{shipper:['other project']}};
}

test('65 lines, two main trucks and one sample freeze once and reproduce all 30 sheets',async()=>{
 const s=example(),env=fixture();
 await archive(s,env,'now',[0,1]);
 const buffer=(await env.POD.get(s.snapshot)).body;
 assert.ok(buffer.byteLength<500000);
 const data=readIssued(buffer);
 assert.equal(data.assets.size,1);
 assert.equal(data.shipment.createdBy,undefined);
 assert.equal(data.shipment.choices,undefined);
 for(const indexes of [[0],[1],[2],[0,1,2],[0,1]]){
  const copy={...s,stage:'Issued'};
  const scope=indexes.length>1?combinedShipment(copy,indexes):truckShipment(copy,indexes[0]);
  const original=[companyForm(scope,false),companyForm(scope,true),companyForm(scope,false,'ar'),companyForm(scope,true,'ar'),receipt(scope,'ar'),receipt(scope)];
  for(let i=0;i<6;i++)assert.equal(issuedSheet(data,indexes,i,false),original[i]);
 }
 assert.throws(()=>issuedSheet(data,[1,2],0),/not archived/);
 const frozen=issuedSheet(data,[0],1,false);
 s.lines[0].description='changed';s.trucks[0].plate='changed';
 assert.equal(issuedSheet(data,[0],1,false),frozen);
});
test('streamed JSON and compact snapshots keep identical artwork and correct truck group',async()=>{
 const s=example(),env=fixture();
 s.trucks.forEach(t=>t.loads=t.loads.slice(0,1));
 const key='artwork/letterheadImage/'+crypto.randomUUID()+'.png';
 await env.POD.put(key,new Uint8Array([137,80,78,71,13,10,26,10,0]));
 s.letterheadImage=key;
 await archive(s,env,'now',[0,1]);
 env.POD.delete(key);
 const data=readIssued((await env.POD.get(s.snapshot)).body);
 const exported=await archiveDownload(data).json();
 assert.equal(exported.sheets.length,30);
 assert.equal(exported.sheets[exported.groups['0,1']],issuedSheet(data,[0,1],0));
 assert.ok(exported.sheets.every(sheet=>sheet.includes('data:image/png;base64,')&&!sheet.includes(key)));
});
test('older JSON archives still load through compact requests',async()=>{
 const env=fixture(),id=crypto.randomUUID(),snapshot='issued/'+id+'/old.json';
 const content={format:'truck-v1',sheets:['legacy'],groups:{}};
 await env.POD.put(snapshot,JSON.stringify(content));
 await env.DB.prepare('INSERT INTO shipments VALUES(?,?,1,?,?)').bind(id,'test','now',JSON.stringify({id,snapshot})).run();
 const r=await worker.fetch(new Request('https://test.local/api/shipments/'+id+'/documents?compact=1',{headers:{Authorization:'Basic '+btoa('tester:local-test-only-password-123')}}),env);
 assert.deepEqual(await r.json(),content);
});
test('HTML errors show operation, HTTP status and Ray ID, and 401 identifies session problems',async()=>{
 const r=new Response('<html>Server error</html>',{status:502,headers:{'cf-ray':'sample-id'}});
 await assert.rejects(shipmentResponse(r,operation('/id/issue','POST')),/Issue documents.*502.*sample-id/);
 await assert.rejects(shipmentResponse(new Response('',{status:401}),'Action'),/session has expired/);
 await assert.rejects(shipmentResponse(Response.json({error:'Driver missing'},{status:400}),operation('/id/dispatch','POST')),/Dispatch delivery.*Driver missing/);
});
