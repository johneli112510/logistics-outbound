import test from 'node:test';
import assert from 'node:assert/strict';
import {displayDate,isoDate,dubaiTime} from '../public/dates.js';
import {dateField,enableCalendars,validateDates} from '../public/date-input.js';
import {companyForm,receipt} from '../public/forms.js';
import {documentHTML} from '../public/documents.js';

test('calendar date conversion is day first and preserves optional blanks',()=>{
 for(const [iso,shown] of [['2026-12-05','05/12/2026'],['2026-05-12','12/05/2026'],['2028-02-29','29/02/2028'],['','']]){
  assert.equal(displayDate(iso),shown);
  assert.equal(isoDate(shown),iso);
 }
});
test('rejects invalid dates and month-first values with an invalid month',()=>{
 for(const s of ['12/31/2026','29/02/2026','31/04/2026','00/01/2026','01/01/0000','15/12/26'])assert.equal(isoDate(s),null);
});
test('Dubai history timestamps cross midnight and year correctly',()=>{
 assert.equal(dubaiTime('2026-12-31T20:03:00Z'),'01/01/2027 00:03');
 assert.equal(dubaiTime('2026-01-01T19:59:00Z'),'01/01/2026 23:59');
 assert.equal(dubaiTime(null),'');
});
test('visible outbound and inbound fields use slash dates and calendar controls',()=>{
 assert.match(dateField('ETA','eta','2026-12-05'),/name="eta"[^>]+value="05\/12\/2026"/);
 assert.match(dateField('Dispatch','trucks.0.dispatch','2026-12-05',false,true),/data-path="trucks.0.dispatch"[^>]+value="05\/12\/2026"/);
 assert.match(dateField('ETA','eta'),/placeholder="DD\/MM\/YYYY"/);
});
test('eight-digit keyboard entry, calendar choice, invalid date and clear synchronize',()=>{
 const handlers={};
 enableCalendars({addEventListener:(name,f)=>handlers[name]=f});
 const picker={dataset:{calendar:''},closest:()=>({querySelector:()=>field})};
 const field={dataset:{uaeDate:''},value:'05122026',setCustomValidity(v){this.error=v},closest:()=>({querySelector:()=>picker}),dispatchEvent(){handlers.input({target:this})},focus(){},setAttribute(){}};
 field.dispatchEvent();
 assert.equal(field.value,'05/12/2026');assert.equal(picker.value,'2026-12-05');
 picker.value='2027-01-04';handlers.change({target:picker});
 assert.equal(field.value,'04/01/2027');
 field.value='31/02/2027';assert.throws(()=>validateDates({querySelectorAll:()=>[field]}),/DD\/MM\/YYYY/);
 field.value='';field.dispatchEvent();assert.equal(picker.value,'');assert.equal(field.error,'');
});
test('both languages print day first on commercial forms, receipts and loading list',()=>{
 const s={orderNo:'A',currency:'AED',dispatch:'2026-12-05',orderDate:'2026-11-04',lines:[{ref:'1',price:1,qty:1,description:'Item'}],trucks:[{plate:'A',loads:[{line:0,qty:1}]}]};
 for(const language of ['en','ar']){
  for(const invoice of [true,false]){
   const html=companyForm(s,invoice,language);
   assert.ok(html.includes('05/12/2026')&&html.includes('04/11/2026'));
  }
  assert.ok(receipt(s,language).includes('05/12/2026'));
 }
 assert.ok(documentHTML(s,0,0).includes('05/12/2026'));
});
