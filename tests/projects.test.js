import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
const base='https://test.local', prefix='/api/shipments';
function client(env){
 return async(path='',method='GET',data,revision)=>{
  const headers={Authorization:'Basic '+btoa('tester:local-test-only-password-123'),Origin:base,'X-Logistics-Request':'1'};
  if(revision)headers['If-Match']=String(revision);
  const r=await worker.fetch(new Request(base+prefix+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data)}),env);
  return {status:r.status,data:await r.json()}
 }
}
const line={ref:'1.3',description:'Cabinet',hs:'009403',origin:'UAE',uom:'Pcs',qty:10,price:100,netAmount:'999.99'};
const sample={ref:'S1',description:'Finish swatch',hs:'WOOD',origin:'Italy',uom:'Swatch',qty:1,price:35,sample:true,foc:true,declared:'35'};
const order={orderNo:'TEST42',kind:'Export',customer:'Buyer',destination:'Site',shipper:'Store Makers\nOffice 1',project:'Project',dispatch:'2026-12-09',currency:'AED',vatRate:'5',lines:[line,sample],trucks:[{plate:'Truck',driver:'',loads:[{line:0,qty:6,packUom:'set',pallet:'P1',parts:[{pallet:'P2'}]},{line:1,qty:1,pallet:'P3'}]}]};
import {projects,projectPanel,projectHome} from '../public/projects.js';
const main={...order,projectCode:'ME-123',consignee:'KSA recipient',customer:'KSA invoice',destination:'Jeddah',consigneeAr:'KSA Arabic',clientNo:'KSA client',lines:[line],trucks:[{plate:'TRK',loads:[{line:0,qty:6}]}]};
test('Unique main order and project on insert and edit, incomplete drafts remain available',async()=>{
 const api=client(fixture());
 const r=await api('','POST',main);assert.equal(r.status,201);
 assert.equal((await api('','POST',{...main,orderNo:'Different',projectCode:' me-123 '})).status,409);
 assert.equal((await api('','POST',{...main,orderNo:'test42',projectCode:'Other'})).status,409);
 const blank={lines:[],trucks:[]};
 const d=await api('','POST',blank);assert.equal(d.status,201);
 assert.equal((await api('/'+d.data.id,'PUT',{...blank,projectCode:'ME-123'},1)).status,409);
 assert.equal((await api('','POST',blank)).status,201);
});
test('France sample has independent recipient, numbering, printout and no impact on issued KSA order',async()=>{
 const api=client(fixture()),root=(await api('','POST',main)).data,path='/'+root.id;
 assert.equal((await api(path+'/issue','POST',{},1)).status,200);
 const copy=(await api(path+'/documents')).data;
 const result=await api(path+'/branch','POST',{type:'Sample',ref:'770-FR'},2);
 assert.equal(result.status,201,JSON.stringify(result.data));
 const d=result.data,p='/'+d.id;
 for(const key of ['consignee','customer','consigneeAr','destination','clientNo','terms','vatRate'])assert.equal(d[key],'');
 assert.equal(d.sampleNumberBase,'770-FR');assert.equal(d.lines.length,0);
 const france={...d,customer:'Paris office',consignee:'French buyer',destination:'Paris France',dispatch:'2026-12-21',lines:[sample],trucks:[{plate:'Van',sampleTruck:true,invoiceNo:'770-FR.01',packingNo:'770-FR.01',loads:[{line:0,qty:1}]}]};
 assert.equal((await api(p,'PUT',{...france,lines:[line]},1)).status,400);
 assert.equal((await api(p,'PUT',france,1)).status,200);
 assert.equal((await api(p+'/issue','POST',{},2)).status,200);
 const sheets=(await api(p+'/documents')).data.join(' ');
 assert.match(sheets,/French buyer/);assert.match(sheets,/Paris France/);assert.doesNotMatch(sheets,/KSA recipient|Jeddah|KSA invoice/);
 const next=(await api(path+'/next','POST')).data;
 assert.equal(next.lines[0].qty,4);assert.equal(next.destination,'Jeddah');
 assert.deepEqual((await api(path+'/documents')).data,copy);
 const rows=(await api()).data;
 assert.equal(projects(rows).length,1);assert.equal(projects(rows)[0].items.length,3);
 const btn=(a,t)=>t;
 assert.match(projectHome(rows,btn),/ME-123/);
 assert.match(projectPanel(rows,root,btn),/Sample · 770-FR/);
 assert.equal((await api(path,'DELETE',null,2)).status,409);
});
test('Variation, snagging and sub-projects keep independent order lines and balances',async()=>{
 const api=client(fixture()),root=(await api('','POST',main)).data,path='/'+root.id;
 for(const type of ['Variation','Snagging','Sub-project']){
  const r=await api(path+'/branch','POST',{type,ref:type+'-01'},1);
  assert.equal(r.status,201);assert.equal(r.data.lines.length,0);assert.equal(r.data.orderNo,root.orderNo);
  assert.equal((await api(path+'/branch','POST',{type,ref:type.toLowerCase()+'-01'},1)).status,409);
  const p='/'+r.data.id;
  assert.equal((await api(p,'PUT',{...r.data,lines:[line],trucks:main.trucks},1)).status,200);
  assert.equal((await api(p+'/issue','POST',{},2)).status,200);
  const n=(await api(p+'/next','POST')).data;
  assert.equal(n.branchOf,root.id);assert.equal(n.lines[0].qty,4);
 }
 assert.equal((await api(path,'PUT',{...main,projectCode:'CHANGED'},1)).status,409);
 assert.equal((await api(path,'DELETE',null,1)).status,409);
 assert.equal(projects((await api()).data)[0].items.length,7);
});
