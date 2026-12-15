import test from 'node:test';
import assert from 'node:assert/strict';
import {tabs,revealField,nextIndex} from '../public/tabs.js';
// Minimal DOM to exercise the production tab controller, without browser dependencies.
const doc={createElement:tag=>new Element(tag)};
class Element{
 constructor(tag){
  this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.attrs={};this.children=[];
  this.classList={add:()=>{}};this.handlers={};
 }
 append(...els){for(const el of els){el.parentElement=this;this.children.push(el)}}
 before(el){el.parentElement=this.parentElement;const a=this.parentElement.children;a.splice(a.indexOf(this),0,el)}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,fn){this.handlers[k]=fn}
 focus(){doc.focused=this}
}
function example(state={}){
 const host=new Element('main'),main=new Element('section'),trucks=new Element('details');
 host.append(main,trucks);
 tabs(host,'Delivery',[['Main',main],['Skip',null],['Trucks',trucks]],state);
 const nav=host.children[0];
 return {host,main,trucks,nav,buttons:nav.children};
}
test('Only one visible section, with local buttons, accessible names and control links',()=>{
 const {nav,buttons,main,trucks}=example();
 assert.equal(nav.attrs.role,'tablist');
 assert.equal(nav.attrs['aria-label'],'Delivery');
 assert.equal(buttons.length,2);
 for(const [i,panel] of [main,trucks].entries()){
  const button=buttons[i];
  assert.equal(button.type,'button');
  assert.equal(button.attrs['aria-controls'],panel.id);
  assert.equal(panel.attrs['aria-labelledby'],button.id);
  assert.equal(button.attrs['aria-selected'],String(i===0));
  assert.equal(panel.hidden,i!==0);
 }
 buttons[1].onclick();assert.equal(main.hidden,true);assert.equal(trucks.hidden,false);assert.equal(trucks.open,true);
 buttons[0].onclick();assert.equal(trucks.open,false);
});
test('Switching leaves unsaved inputs and file selection mounted',()=>{
 const {main,buttons}=example(),input=new Element('input'),file=new Element('input');
 input.value='770-M402454.02';file.files=[{name:'Truck.xlsx'}];
 main.append(input,file);
 buttons[1].onclick();buttons[0].onclick();
 assert.equal(main.children[0],input);assert.equal(input.value,'770-M402454.02');
 assert.equal(main.children[1].files[0].name,'Truck.xlsx');
});
test('Selection survives rerender, resets for new records and ignores unavailable tabs',()=>{
 const state={},a=example(state);
 a.buttons[1].onclick();assert.equal(example(state).trucks.open,true);
 assert.equal(example().main.hidden,false);
 assert.equal(example({Delivery:'Missing'}).main.hidden,false);
});
test('Nested validation reveals the correct truck and opens its parent',()=>{
 const {trucks,main}=example(),one=new Element('details'),two=new Element('details'),field=new Element('input');
 trucks.append(one,two);two.append(field);tabs(trucks,'Truck',[['Main 1',one],['Sample 1',two]]);
 revealField(field);
 assert.ok(main.hidden&&trucks.open&&one.hidden&&two.open&&!two.hidden);
});
test('Native validation selects only the first invalid field across tabs',()=>{
 const {trucks,main}=example(),a=new Element('input'),b=new Element('input');
 trucks.append(a);main.append(b);
 for(const el of [a,b])Object.assign(el,{form:{elements:[a,b]},willValidate:true,validity:{valid:false}});
 trucks.handlers.invalid({target:a});main.handlers.invalid({target:b});
 assert.ok(trucks.open&&main.hidden);
});
test('Keyboard selection wraps, moves focus and leaves other keys alone',()=>{
 const {buttons}=example();
 for(const [from,key,to] of [[0,'ArrowLeft',1],[1,'ArrowRight',0],[0,'End',1],[1,'Home',0]]){
  let handled=false;
  buttons[from].onkeydown({key,preventDefault(){handled=true}});
  assert.ok(handled);assert.equal(doc.focused,buttons[to]);assert.equal(buttons[to].tabIndex,0);
 }
 assert.equal(nextIndex('Tab',0,2),-1);
});
test('Hide an unrelated save control while a separate form is active',()=>{
 const app=new Element('main'),form=new Element('form'),details=new Element('details'),receipt=new Element('form');
 app.append(form,receipt);form.append(details);
 tabs(app,'Inbound',[['Details',details],['Receive',receipt]],{},'tab',form,p=>{form.hidden=p===receipt});
 const [a,b]=app.children[0].children;
 b.onclick();assert.ok(form.hidden&&!receipt.hidden);
 a.onclick();assert.ok(!form.hidden&&receipt.hidden);
});
