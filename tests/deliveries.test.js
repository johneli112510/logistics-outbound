import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './signed-client.js';
import {fixture} from './fixture.js';
import {amountWords} from '../public/delivery.js';
import {companyForm} from '../public/forms.js';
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
test('save custom choices across sessions and edits, including multiline shippers',async()=>{
 const env=fixture(),api=client(env),r=await api('','POST',order);assert.equal(r.status,201);
 const a=r.data;const changed={...a,shipper:'Branch B',lines:[{...line,origin:'France'},sample]};
 assert.equal((await api('/'+a.id,'PUT',changed,1)).status,200);
 const values=(await client(env)('/choices')).data;
 assert.deepEqual(new Set(values.shipper),new Set([order.shipper,'Branch B']));
 for(const v of ['France','UAE','Italy'])assert.ok(values.origin.includes(v));
 for(const v of ['Swatch','Pcs','set'])assert.ok(values.uom.includes(v));
 assert.ok(values.hs.includes('009403'))
});
test('two dated deliveries, partial value, FOC, snapshots, duplicates, retry, balances, dispatch',async()=>{
 const api=client(fixture());const {data:a}=await api('','POST',order);const url='/'+a.id;
 const html=companyForm(a,true);assert.match(html,/599.99/);assert.match(html,/629.99/);assert.match(html.replace(/<[^>]+>/g,' ').replace(/ +/g,' '),/FOC sample/);assert.match(html,/Declared unit/);
 assert.match(html,/Six hundred twenty-nine UAE dirhams and ninety-nine fils only/);
 assert.match(html,/DRAFT PREVIEW/);assert.doesNotMatch(companyForm({...a,stage:'Print'},true),/DRAFT PREVIEW/);
 assert.equal((await api(url+'/issue','POST',undefined,1)).status,200);
 const original=(await api(url+'/documents')).data;assert.equal(original.length,6);assert.doesNotMatch(original[1],/DRAFT PREVIEW/);
 assert.match(original[1],/data:image\/png;base64,/);assert.equal((await api(url,'PUT',a,2)).status,409);
 const {data:b}=await api(url+'/next','POST');assert.equal(b.lines.length,1);assert.equal(b.lines[0].qty,4);assert.equal(b.lines[0].orderedQty,10);assert.equal(b.lines[0].netAmount,'400.00');
 assert.equal(b.orderNo,a.orderNo);assert.notEqual(b.invoiceNo,a.invoiceNo);assert.notEqual(b.packingNo,a.packingNo);
 assert.equal((await api(url+'/next','POST')).data.id,b.id);
 const child='/'+b.id;
 b.dispatch='2026-12-17';b.trucks=[{plate:'B',driver:'Second',loads:[{line:0,qty:4}]}];
 assert.equal((await api(child,'PUT',{...b,invoiceNo:a.invoiceNo.toLowerCase()},1)).status,409);
 assert.equal((await api(child,'PUT',{...b,packingNo:a.packingNo},1)).status,409);
 assert.equal((await api(child,'PUT',{...b,trucks:[{plate:'B',loads:[{line:0,qty:5}]}]},1)).status,400);
 b.invoiceNo='INV-CUSTOM';assert.equal((await api(child,'PUT',b,1)).status,200);
 assert.equal((await api(child+'/dispatch','POST',undefined,2)).status,200);
 assert.deepEqual((await api(url+'/documents')).data,original);
 assert.equal((await api(url+'/dispatch','POST',{dispatch:'2026-12-10',trucks:[{driver:'First',type:'',phone:''}]},2)).status,200);
 assert.deepEqual((await api(url+'/documents')).data,original);
 assert.equal((await api(child+'/next','POST')).status,409);
 const complete=(await api(url+'/branch','POST',{type:'Sample',ref:'S-TEST'},3)).data;
 assert.equal(complete.branchType,'Sample');assert.equal(complete.lines.length,0);
 const sampleOnly={...complete,customer:'Buyer',consignee:'Office',destination:'Site',lines:[sample],trucks:[{plate:'Courier',driver:'Driver',loads:[{line:0,qty:1}]}]};
 assert.equal((await api('/'+complete.id,'PUT',sampleOnly,1)).status,200);
 const bill=companyForm(sampleOnly,true);assert.match(bill,/Zero UAE dirhams only/);assert.doesNotMatch(bill,/Cabinet/);
});
test('amount in words uses printed cents and currency',()=>{
 assert.equal(amountWords(6310612,'AED'),'Sixty-three thousand one hundred six UAE dirhams and twelve fils only');
 assert.equal(amountWords(101,'USD'),'One US dollar and one cent only');
 assert.equal(amountWords(0,'AED'),'Zero UAE dirhams only');assert.match(amountWords(1050,'SAR'),/Ten Saudi riyals and fifty halalas only/)
});
test('Arabic forms and receipt freeze the selected staff signature while English remains available',async()=>{
 const env=fixture(),api=client(env);
 const headers={Authorization:'Basic '+btoa('tester:local-test-only-password-123'),Origin:base,'X-Logistics-Request':'1'};
 const path=base+prefix+'/artwork?kind=signatureImage&name=Test%20Signatory';
 const bytes=new Uint8Array([255,216,255,0,1,2,3,4,5]);
 const upload=await worker.fetch(new Request(path,{headers,method:'POST',body:bytes}),env);
 assert.equal(upload.status,201);const image=await upload.json();
 assert.equal((await api('/artwork')).data[0].name,'Test Signatory');
 assert.equal((await worker.fetch(new Request(base+prefix+'/'+image.key),env)).status,401);
 const created=await api('','POST',{...order,orderNo:'AR-123',signatureImage:image.key,consigneeAr:'شركة الاختبار',wordsAr:'ستمائة درهم',lines:[{...line,descriptionAr:'خزانة'},sample]});
 assert.equal(created.status,201);
 assert.equal((await api('/'+created.data.id+'/issue','POST',undefined,1)).status,200);
 const archived=(await api('/'+created.data.id+'/documents')).data;
 assert.match(archived[0],/Packing List/);assert.match(archived[2],/قائمة التعبئة/);assert.match(archived[3],/الفاتورة التجارية/);
 assert.match(archived[3],/شركة الاختبار/);assert.match(archived[3],/خزانة/);assert.match(archived[3],/ستمائة درهم/);
 assert.match(archived[4],/إيصال التسليم/);assert.match(archived[5],/DELIVERY RECEIPT/);
 for(const doc of archived)assert.match(doc,/data:image\/jpeg;base64,\/9j\/AAECAwQF/);
});
test('receipt copies shipping data and prints a single page with blank handover fields for each truck',async()=>{
 const api=client(fixture());
 const trucks=[{...order.trucks[0],driver:'Never print this driver',transportMode:'Bonded road freight',clearingFrom:'UAE Agent A',clearingTo:'Destination A'}, {plate:'Truck B',clearingFrom:'UAE Agent B',loads:[{line:0,qty:4}]}];
 const saved=await api('','POST',{...order,trucks,consignee:'Shared Consignee'});
 assert.equal(saved.status,201);
 assert.deepEqual((await api('/choices')).data.transportMode,['Bonded road freight']);
 assert.deepEqual((await api('/choices')).data.clearingFrom,['UAE Agent A','UAE Agent B']);
 const id='/'+saved.data.id;
 assert.equal((await api(id+'/issue','POST',undefined,1)).status,200);
 const archive=(await api(id+'/documents')).data;
 assert.equal(archive.format,'truck-v1');
 const sheets=archive.sheets;
 assert.equal(sheets.length,18);
 const combined=archive.groups['0,1'];
 assert.equal(combined,12);
 assert.match(sheets[combined+1],/999.99/);
 assert.match(sheets[combined+5],/UAE Agent A \/ UAE Agent B/);
 assert.equal(sheets[combined+5].match(/<svg /g).length,1);
 assert.match(sheets[0],/PL-TEST42-T01/);
 assert.match(sheets[6],/PL-TEST42-T02/);
 assert.match(sheets[1],/CI-TEST42-T01/);
 assert.match(sheets[7],/CI-TEST42-T02/);
 assert.match(sheets[1],/Finish swatch/);
 assert.doesNotMatch(sheets[6]+sheets[7],/Finish swatch|>P3</);
 assert.match(sheets[1],/599.99/);
 assert.match(sheets[7],/400.00/);
 const pages=[sheets[5],sheets[11]].flatMap(doc=>doc.split('</svg>').filter(Boolean));
 assert.equal(pages.length,2);
 assert.match(pages[0],/Shared Consignee/);assert.match(pages[0],/UAE Agent A/);
 assert.match(pages[1],/UAE Agent B/);
 for(const sheet of [4,5,10,11])assert.equal(sheets[sheet].match(/<svg /g).length,1);
 for(const page of pages){
  assert.match(page,/Offloading photos/);assert.match(page,/Expected Arrival Date/);assert.match(page,/Cargo Received in Good Condition/);
  assert.doesNotMatch(page,/Never print this driver/);
 }
});
test('issue a consolidated subset and exclude the unchecked truck',async()=>{
 const api=client(fixture());
 const trucks=['Dubai-A','Dubai-B','Dubai-C'].map((plate,i)=>({plate,loads:[{line:0,qty:[3,4,3][i],pallet:'PAL-'+i}]}));
 const saved=await api('','POST',{...order,trucks});
 assert.equal(saved.status,201);
 const path='/'+saved.data.id;
 assert.equal((await api(path+'/issue','POST',{group:[0,2]},1)).status,200);
 const {groups,sheets}=(await api(path+'/documents')).data;
 const offset=groups['0,2'];
 assert.match(sheets[offset],/>PAL-0</);
 assert.match(sheets[offset],/>PAL-2</);
 assert.doesNotMatch(sheets[offset],/>PAL-1</);
 assert.match(sheets[offset+1],/CI-TEST42-T01-03/);
 assert.match(sheets[offset+5],/Dubai-A, Dubai-C/);
 assert.equal(sheets[offset+4].match(/<svg /g).length,1);
});
test('startup distinguishes missing DB from missing POD',async()=>{
 const env=fixture();delete env.POD;
 const api=client(env);
 assert.equal((await api('')).status,200);
 assert.match((await api('/artwork')).data.error,/POD/);
 delete env.DB;
 assert.match((await api('')).data.error,/DB/);
});
test('deleting an issued test delivery preserves choices and releases document references',async()=>{
 const api=client(fixture());
 const body={...order,trucks:order.trucks.map(t=>({...t,clearingFrom:'Saved agent',transportMode:'Test road'}))};
 const saved=await api('','POST',body),path='/'+saved.data.id;
 const issued=await api(path+'/issue','POST',undefined,1);
 const child=await api(path+'/next','POST');
 assert.equal((await api(path,'DELETE',undefined,issued.data.revision)).status,409);
 assert.equal((await api('/'+child.data.id,'DELETE',undefined,1)).status,200);
 assert.equal((await api(path,'DELETE',undefined,1)).status,409);
 assert.equal((await api(path,'DELETE',undefined,issued.data.revision)).status,200);
 assert.equal((await api(path+'/documents')).status,404);
 assert.deepEqual((await api('')).data,[]);
 const choices=(await api('/choices')).data;
 assert.deepEqual(choices.clearingFrom,['Saved agent']);
 assert.deepEqual(choices.transportMode,['Test road']);
 assert.equal((await api('','POST',body)).status,201);
});
test('a selected full-page letterhead freezes on every English and Arabic form',async()=>{
 const env=fixture(),api=client(env);
 const headers={Authorization:'Basic '+btoa('tester:local-test-only-password-123'),Origin:base,'X-Logistics-Request':'1'};
 const res=await worker.fetch(new Request(base+prefix+'/artwork?kind=letterheadImage&name=Arabic',{headers,method:'POST',body:new Uint8Array([137,80,78,71,13,10,26,10,0])}),env);
 assert.equal(res.status,201);
 const head=await res.json();
 const saved=await api('','POST',{...order,letterheadImage:head.key}),path='/'+saved.data.id;
 assert.equal((await api(path+'/issue','POST',undefined,1)).status,200);
 for(const doc of (await api(path+'/documents')).data){
   assert.match(doc,/xMidYMid meet[^>]*data:image\/png;base64,iVBORw0KGgoA/);
   assert.doesNotMatch(doc,/smme-letterhead|company-logo|company-footer/);
 }
});
test('PDF renderer can retrieve bundled font data from the Worker',async()=>{
 const headers={Authorization:'Basic '+btoa('tester:local-test-only-password-123')};
 const response=await worker.fetch(new Request(base+'/pdf-resources/standard_fonts/FoxitSerif.pfb',{headers}),fixture());
 assert.equal(response.status,200);
 assert.match(new TextDecoder().decode((await response.arrayBuffer()).slice(0,100)),/ChromSerifOTF/);
});
test('manual print register permits copies and replacement numbers, rejects cross-delivery duplicates atomically',async()=>{
 const api=client(fixture());
 const make=async id=>{const r=await api('','POST',{...order,orderNo:id,trucks:[...order.trucks,{plate:'Extra',loads:[]}]});return '/'+r.data.id+'/print-register'};
 const first=await make('MAN-A'),second=await make('MAN-B');
 const save=(path,entries,kind=2)=>api(path,'POST',{kind,entries},1);
 const entry={scope:'0',number:'001/A'};
 assert.equal((await save(first,[entry])).status,200);
 assert.equal((await save(first,[entry])).status,200);
 assert.equal((await save(first,[{...entry,number:'002/A'}])).status,200);
 assert.equal((await save(second,[{scope:'1',number:'003/A'},{...entry,number:'001/a'}])).status,409);
 assert.deepEqual((await api(second)).data,[]);
 assert.equal((await save(second,[{scope:'0,1',number:'DR-001'}],3)).status,200);
 assert.equal((await save(second,[{scope:'0,1',number:'PL-001'}],1)).status,200);
});
test('manual suffix sequence spans deliveries and truck dispatch date prints on all three forms',async()=>{
 const api=client(fixture());
 const make=async key=>(await api('','POST',{...order,orderNo:key,numberBase:'770-M402454',trucks:order.trucks.map(t=>({...t,dispatch:'2027-04-19'}))})).data.id;
 const id=await make('BOOK1'),path='/'+id+'/print-register';
 assert.equal((await api(path+'?sequence=2')).data.next,1);
 await api(path,'POST',{kind:2,entries:[{scope:'0',number:'770-M402454.01'}]},1);
 const next=await make('BOOK2');
 assert.equal((await api('/'+next+'/print-register?sequence=2')).data.next,2);
 assert.equal((await api('/'+id+'/issue','POST',undefined,1)).status,200);
 for(const sheet of (await api('/'+id+'/documents')).data)assert.ok(sheet.includes('19/04/2027'));
});
test('one ordered unit ships as three whole parts billed at 25/25/50 percent',async()=>{
 const api=client(fixture());
 const source={...order,orderNo:'STAGED',lines:[{...line,qty:1,netAmount:'10000.01',partCount:3}],trucks:[]};
 const load=(partDescription,percent)=>[{plate:'DXB',driver:'Driver',loads:[{line:0,qty:1,percent,partDescription}]}];
 let saved=await api('','POST',source);
 assert.equal(saved.status,201);
 for(const [i,percent] of [25,25,50].entries()){
  const path='/'+saved.data.id,trucks=load('Component '+(i+1),percent);
  if(i===2)assert.equal((await api(path,'PUT',{...saved.data,trucks:load('Final',49)},saved.data.revision)).status,400);
  const updated=await api(path,'PUT',{...saved.data,trucks},saved.data.revision);
  assert.equal(updated.status,200);
  const issued=await api(path+'/issue','POST',undefined,updated.data.revision);
  assert.equal(issued.status,200);
  const sheets=(await api(path+'/documents')).data;
  assert.ok(sheets[1].includes(['2,500.00','2,500.01','5,000.00'][i]));
  assert.ok(sheets[0].includes('Component '+(i+1)));
  saved=await api(path+'/next','POST');
  if(i<2){assert.equal(saved.data.lines[0].qty,1);assert.equal(saved.data.lines[0].priorParts,i+1)}
  else {assert.equal(saved.status,409);assert.match(saved.data.error,/No outstanding/)}
 }
});
test('manual truck references and packing pieces survive issue and advance on the next delivery',async()=>{
 const {nextTruckNumber}=await import('../public/delivery.js');
 const api=client(fixture()),base='770-M402454';
 const trucks=[{...order.trucks[0],invoiceNo:base+'.01',packingNo:base+'.01',receiptNo:base+'.01',pieces:'9 pallets'},
  {plate:'TRK2',invoiceNo:base+'.02',packingNo:base+'.02',receiptNo:base+'.02',pieces:'2 crates',loads:[{line:0,qty:1}]}];
 const created=await api('','POST',{...order,numberBase:base,trucks}),path='/'+created.data.id;
 assert.equal((await api(path+'/issue','POST',undefined,1)).status,200);
 const {sheets}= (await api(path+'/documents')).data;
 assert.ok(sheets[0].includes('9 pallets')&&sheets[0].includes(base+'.01'));
 assert.ok(sheets[6].includes('2 crates')&&sheets[6].includes(base+'.02'));
 assert.ok(sheets[11].includes('DELIVERY RECEIPT '+base+'.02'));
 assert.ok(!sheets[6].includes('9 pallets'));
 const next=(await api(path+'/next','POST')).data;
 assert.equal(nextTruckNumber(next,'invoiceNo'),base+'.03');
});
test('sample-only truck has distinct document series and cannot reserve order numbers',async()=>{
 const api=client(fixture());
 const trucks=[{plate:'SAMPLES',loads:[{line:1,qty:1}]},{plate:'ORDERS',loads:[{line:0,qty:1}]}];
 const result=await api('','POST',{...order,numberBase:'770-M402454',sampleNumberBase:'880-M402454',trucks});
 assert.equal(result.status,201);
 const s=result.data,path='/'+s.id+'/print-register';
 for(const key of ['invoiceNo','packingNo','receiptNo'])assert.equal(s.trucks[0][key],'880-M402454.01');
 const save=(scope,number)=>api(path,'POST',{kind:2,entries:[{scope,number}]},1);
 assert.equal((await save('0','770-M402454.01')).status,400);
 assert.equal((await save('0',s.trucks[0].invoiceNo)).status,200);
 assert.equal((await save('1','770-M402454.01')).status,200);
 assert.equal((await save('1','880-M402454.02')).status,400);
 assert.equal((await api(path+'?sequence=2&scope=0')).data.next,2);
});
test('recurring shipping values and item descriptions survive edits and deletion',async()=>{
 const api=client(fixture());
 const saved=await api('','POST',{...order,terms:'DAP',consignee:'Tower A\nJeddah',goods:'Shopfitting Furniture',goodsAr:'أثاث'});
 const path='/'+saved.data.id;
 const edit=await api(path,'PUT',{...saved.data,terms:'EXW'},1);
 assert.equal(edit.status,200);
 assert.equal((await api(path,'DELETE',undefined,2)).status,200);
 const values=(await api('/choices')).data;
 assert.deepEqual(values.terms,['DAP','EXW']);assert.deepEqual(values.consignee,['Tower A\nJeddah']);
 assert.ok(values.description.includes(line.description));assert.ok(values.goodsAr.includes('أثاث'));
});
test('incomplete drafts save independently; completed grouped prices print as millions',async()=>{
 const api=client(fixture());
 const blank={...order,orderNo:'',project:'',customer:'',lines:[{...line,ref:'',description:'',qty:'',price:''}],trucks:[]};
 const a=await api('','POST',blank),b=await api('','POST',blank);
 assert.equal(a.status,201);assert.equal(b.status,201);
 const path='/'+a.data.id;
 assert.equal((await api(path)).data.lines[0].price,'');
 assert.equal((await api(path+'/issue','POST',undefined,1)).status,400);
 const complete={...order,orderNo:'PRICE-CHECK',lines:[{...line,qty:1,netAmount:'',price:'1,250,000.50'}],trucks:[{plate:'A',loads:[{line:0,qty:1}]}]};
 const edit=await api(path,'PUT',complete,1);assert.equal(edit.status,200);
 assert.equal(edit.data.lines[0].price,1250000.50);
 assert.equal((await api(path+'/issue','POST',undefined,2)).status,200);
 assert.ok((await api(path+'/documents')).data[1].includes('1,250,000.50'));
 const invalid=await api('/'+b.data.id,'PUT',{...complete,orderNo:'BAD',lines:[{...line,price:'12,50.00'}]},1);
 assert.equal(invalid.status,400);
});
test('KWD invoice retains three decimals when calculating VAT on allocated goods',async()=>{
 const api=client(fixture());
 const r=await api('','POST',{...order,currency:'KWD',vatRate:'5',lines:[{...line,price:'10.125',qty:2,netAmount:''}],trucks:[{plate:'A',loads:[{line:0,qty:2}]}]});
 const path='/'+r.data.id;assert.equal((await api(path+'/issue','POST',undefined,1)).status,200);
 const invoice=(await api(path+'/documents')).data[1];
 for(const amount of ['20.250','1.013','21.263'])assert.ok(invoice.includes(amount));
});
test('truck bulk CSV matches exact BOQ references and validates before appending',async()=>{
 const {allocationTemplate,importAllocations}=await import('../public/csv.js');
 const s={lines:[{ref:'01.10',qty:2},{ref:'1.1',qty:4}],trucks:[{loads:[]}]};
 assert.ok(allocationTemplate(s.lines).includes('"01.10"'));
 const csv='boq_ref,qty,pallet\n1.1,2,B\n01.10,1,A';
 assert.deepEqual(importAllocations(csv,s,0).map(l=>l.line),[1,0]);
 assert.throws(()=>importAllocations(csv+'\n01.1,1,C',s,0),/Unknown BOQ/);
 assert.throws(()=>importAllocations(csv+'\n01.10,2,C',s,0),/balance/);
 assert.deepEqual(s.trucks[0].loads,[]);
});
test('one unit across three pallets, sharing the final pallet with a second BOQ',async()=>{
 const {importAllocations}=await import('../public/csv.js'),{packingBlocks}=await import('../public/packing.js');
 const s={...order,lines:['2.10','2.17'].map(ref=>({...line,ref,qty:1})),trucks:[{plate:'Truck A',loads:[]}]};
 const csv='boq_ref,qty,pallet,netKg,grossKg,percent\n2.10,1,ME-38,72,130,50\n2.10,1,ME-37,72,130,25\n2.10,1,ME-36,72,130,25\n2.17,1,ME-36,,,';
 s.trucks[0].loads=importAllocations(csv,s,0);
 assert.deepEqual(s.trucks[0].loads.map(l=>l.qty),[1,1]);
 assert.deepEqual(packingBlocks(s.trucks[0]).map(g=>g.rows.length),[1,1,2]);
 const api=client(fixture()),saved=await api('','POST',s),path='/'+saved.data.id;
 assert.equal((await api(path+'/issue','POST',undefined,1)).status,200);
 const [pl,ci]=(await api(path+'/documents')).data;
 for(const label of ['3 Pallets','216','390'])assert.ok(pl.includes(label));
 assert.equal(pl.split('>ME-36<').length,2);
 for(const ref of ['2.10','2.17'])assert.equal(ci.split('>'+ref+'<').length,2);
});

test('invoice prints optional payment and reverse charge only when supplied',()=>{
 const base={...order};
 const text='Customer to account for VAT subject to reverse charge mechanism as per FTA, VAT Decree Law No. 8, Article 48';
 const filled={...base,payment:'As agreed',reverseCharge:text};
 const invoice=companyForm(filled,true).replace(/<[^>]+>/g,' ');
 assert.match(invoice,/Payment Terms:/);
 assert.match(invoice,/As agreed/);
 assert.match(invoice,/reverse charge mechanism/);
 for(const form of [companyForm({...base,payment:' ',reverseCharge:' '},true),companyForm(filled,false)]){
  assert.doesNotMatch(form,/Payment Terms:|reverse charge mechanism/);
 }
});

test('sample base and packaging persist through issue, bilingual archives and next delivery',async()=>{
 const api=client(fixture());
 const {data:s}=await api('','POST',{...order,numberBase:'770-M402453',sampleNumberBase:'880-TEST',
  trucks:[{plate:'Courier',loads:[{line:1,qty:1,packageType:'Envelope',parts:[{packageType:'Box',pallet:'B1'}]}]}]});
 const path='/'+s.id;
 assert.equal(s.trucks[0].invoiceNo,'880-TEST.01');
 assert.equal((await api(path)).data.trucks[0].loads[0].parts[0].packageType,'Box');
 const issue=await api(path+'/issue','POST',undefined,1);
 assert.equal(issue.status,200);
 const sheets=(await api(path+'/documents')).data;
 for(const i of [0,1,5]){
  assert.match(sheets[i],/880-TEST\.01/);
  assert.match(sheets[i],/Envelope/);
  assert.doesNotMatch(sheets[i],/Pallet|SMP-/i);
 }
 assert.match(sheets[2],/ظرف/);
 assert.match(sheets[2],/صندوق/);
 const next=(await api(path+'/next','POST')).data;
 const {nextTruckNumber}=await import('../public/delivery.js');
 assert.equal(nextTruckNumber(next,'invoiceNo',0,true),'880-TEST.02');
 assert.equal(nextTruckNumber(next,'invoiceNo',0,false),'770-M402453.01');
});
test('sample packaging CSV keeps order pallets distinct and groups shared boxes',async()=>{
 const {importAllocations}=await import('../public/csv.js');
 const {packageSummary,packingBlocks}=await import('../public/packing.js');
 const s={lines:[line,{...sample,qty:4}],trucks:[{loads:[]}]};
 s.trucks[0].loads=importAllocations('boq_ref,qty,pallet,packageType,packageNo\n1.3,1,1,,\nS1,1,,box,1\nS1,1,,Box,1\nS1,1,,Carton,\nS1,1,,Carton,',s,0);
 assert.equal(packageSummary(s.trucks),'1 Pallet / 1 Box / 2 Cartons');
 assert.equal(packingBlocks(s.trucks[0]).length,4);
 assert.throws(()=>importAllocations('boq_ref,qty,packageType\n1.3,1,Box',s,0),/pallet column/);
});
test('empty sample base saves as draft, cannot issue, no automatic prefix',async()=>{
 const api=client(fixture());
 const {data:s}=await api('','POST',{...order,lines:[sample],trucks:[{plate:'Test',loads:[{line:0,qty:1}]}]});
 assert.equal(s.trucks[0].invoiceNo,'');
 assert.equal(s.trucks[0].loads[0].packageType,'Box');
 assert.equal((await api('/'+s.id+'/issue','POST',undefined,1)).status,400);
});
test('switching allocation type changes series, preserving manual numbers on later renders',async()=>{
 const {alignSampleNumbers}=await import('../public/delivery.js');
 const s={...order,numberBase:'770',sampleNumberBase:'880',trucks:[{loads:[{line:0}]},{loads:[{line:1}]}]};
 alignSampleNumbers(s);
 assert.deepEqual(s.trucks.map(t=>t.invoiceNo),['770.01','880.01']);
 s.trucks.push({loads:[]});
 alignSampleNumbers(s);
 assert.equal(s.trucks[2].invoiceNo,'770.02');
 s.trucks[2].loads.push({line:1});
 alignSampleNumbers(s);
 assert.equal(s.trucks[2].invoiceNo,'880.02');
 s.trucks[2].invoiceNo='MANUAL-9';
 alignSampleNumbers(s);
 assert.equal(s.trucks[2].invoiceNo,'MANUAL-9');
});
test('assigning sample trucks in reverse order avoids duplicate suggestions',async()=>{
 const {alignSampleNumbers}=await import('../public/delivery.js');
 const s={...order,numberBase:'770',sampleNumberBase:'880',trucks:[{loads:[]},{loads:[]}]};
 alignSampleNumbers(s);
 s.trucks[1].loads=[{line:1}];alignSampleNumbers(s);
 s.trucks[0].loads=[{line:1}];alignSampleNumbers(s);
 assert.deepEqual(s.trucks.map(t=>t.invoiceNo),['880.02','880.01']);
});
