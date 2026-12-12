// Develop by eligioardales.app
import {isoDate,displayDate} from './dates.js';
import {esc} from './documents.js';
const hint='Enter a valid date in DD/MM/YYYY format.';
export function dateField(label,key,value='',required=false,byPath=false){
 const formatted=displayDate(value),iso=isoDate(formatted);
 const attr=byPath?'data-path':'name';
 return '<div class="uae-date"><label>'+esc(label)+'<input type="text" data-uae-date '+attr+'="'+esc(key)+'" dir="ltr" autocomplete="off" inputmode="numeric" placeholder="DD/MM/YYYY" title="'+hint+'" maxlength="10" '+(required?'required ':'')+'value="'+esc(formatted)+'"></label>'+
 '<span class="calendar"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="4" width="16" height="14" rx="2"/><path d="M6 2v5m8-5v5M2 9h16"/></svg><input type="date" data-calendar aria-label="Choose '+esc(label)+'" value="'+(iso||'')+'"></span></div>';
}
function sync(input){
 if(/^\d{8}$/.test(input.value))input.value=input.value.replace(/^(\d{2})(\d{2})(\d{4})$/,'$1/$2/$3');
 const iso=isoDate(input.value);
 input.setCustomValidity(iso===null?hint:'');
 input.closest('.uae-date').querySelector('[data-calendar]').value=iso||'';
 return iso;
}
export function validateDates(root){
 for(const input of root.querySelectorAll('[data-uae-date]')){
  if(sync(input)!==null)continue;
  for(let el=input.parentElement;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;
  input.setAttribute('aria-invalid','true');
  input.focus();
  throw Error(hint);
 }
}
export function dateFormData(form){
 validateDates(form);
 const data=new FormData(form);
 for(const input of form.querySelectorAll('[data-uae-date]'))data.set(input.name,isoDate(input.value));
 return data;
}
export function enableCalendars(root){
 root.addEventListener('input',e=>{
  const field=e.target;
  if(field.dataset?.uaeDate!==undefined)sync(field);
 },true);
 root.addEventListener('change',e=>{
  const picker=e.target;
  if(picker.dataset?.calendar===undefined)return;
  const input=picker.closest('.uae-date').querySelector('[data-uae-date]');
  input.value=displayDate(picker.value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
 },true);
 root.addEventListener('click',e=>{
  const picker=e.target;
  if(picker.dataset?.calendar===undefined||!picker.showPicker)return;
  try{picker.showPicker();e.preventDefault()}catch{/* Native calendar remains available. */}
 },true);
}
