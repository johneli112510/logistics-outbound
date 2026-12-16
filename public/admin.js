// Develop by eligioardales.app
import {esc} from './documents.js';
const form=document.querySelector('#account'),list=document.querySelector('#accounts'),status=document.querySelector('#status');
async function request(body){
 const headers={'X-Logistics-Request':'1','Content-Type':'application/json'};
 const response=await fetch('/api/staff-accounts',body?{method:'POST',headers,body:JSON.stringify(body)}:{});
 const data=await response.json();
 if(!response.ok)throw Error(data.error);
 return data;
}
async function refresh(){
 const accounts=await request();
 list.innerHTML=accounts.length?'<table><thead><tr><th>Username</th><th>Status</th><th>Access</th></tr></thead><tbody>'+accounts.map(({username,enabled,self})=>
  '<tr><td>'+esc(username)+'</td><td>'+(enabled?'Active':'Disabled')+'</td><td>'+(self?'Use My account':'<button data-name="'+esc(username)+'" data-action="'+(enabled?'disable':'enable')+'">'+(enabled?'Disable':'Enable')+'</button>')+'</td></tr>').join('')+'</tbody></table>':'<p>No managed accounts yet.</p>';
}
async function run(action){
 form.inert=list.inert=true;
 try{await action();await refresh()}catch(e){status.textContent=e.message}finally{form.inert=list.inert=false}
}
form.onsubmit=e=>{
 e.preventDefault();
 const {name,password}=Object.fromEntries(new FormData(form));
 run(async()=>{await request({name,password,action:e.submitter.value});form.reset();status.textContent='Account saved.'});
};
list.onclick=e=>{
 const button=e.target.closest('[data-action]');
 if(!button)return;
 const {name,action}=button.dataset;
 run(async()=>{await request({name,action});status.textContent='Access updated.'});
};
run(async()=>{});

// Same revision and directory as the Reports CSV importer.
const byId=id=>document.getElementById(id);
const panel=byId('stakeholders'),person=byId('person'),people=byId('person-list'),notice=byId('person-status');
const full=person.elements.personName,email=person.elements.email,search=byId('find-person');
let directory,editing=-1;
function clearPerson(){
 editing=-1;person.reset();byId('save-person').textContent='Add stakeholder';
}
function renderPeople(){
 const query=search.value.trim().toLowerCase();
 const rows=directory.rows.map(({name,email},i)=> (name+' '+email).toLowerCase().includes(query)?
 '<tr><td>'+esc(name)+'</td><td>'+esc(email)+'</td><td><button data-edit="'+i+'">Edit</button> <button data-remove="'+i+'">Remove</button></td></tr>':'').join('');
 people.innerHTML=rows?'<table><thead><tr><th>Name</th><th>Email</th><th>Actions</th></tr></thead><tbody>'+rows+'</tbody></table>':'<p>No matching contacts.</p>';
}
async function syncPeople(rows){
 if(panel.inert)return;
 panel.inert=true;
 try{
  const response=await fetch('/api/automation',rows?{method:'POST',headers:{'X-Logistics-Request':'1','Content-Type':'application/json'},body:JSON.stringify({rows,revision:directory.revision,clear:!rows.length})}:{});
  const data=await response.json();
  if(!response.ok||!data.admin)throw Error(response.status===409?'Directory changed. Copy your edits, refresh the directory and try again.':data.error||'Administrator access required.');
  directory=data;clearPerson();search.value='';renderPeople();
  notice.textContent=data.warning||((rows?'Saved. Reopen shipment forms to see changes. ':'')+data.rows.length+' contacts');
 }catch(error){notice.textContent=error.message}
 finally{panel.inert=false;person.inert=!directory||!!directory.warning}
}
function discard(){return (!full.value&&!email.value&&editing<0)||confirm('Discard the current contact entry?')}
byId('reload-people').onclick=()=>{if(discard())syncPeople()};
byId('cancel-person').onclick=clearPerson;
search.oninput=()=>{if(directory)renderPeople()};
people.onclick=e=>{
 const button=e.target.closest('button');if(!button||!discard())return;
 const i=Number(button.dataset.edit??button.dataset.remove),row=directory.rows[i];
 if(button.hasAttribute('data-edit')){
  editing=i;full.value=row.name;email.value=row.email;byId('save-person').textContent='Save changes';full.focus();
 }else if(confirm('Remove '+row.name+' from the shared directory? Existing shipments will keep the name.')){
  syncPeople(directory.rows.filter((_,index)=>index!==i));
 }
};
person.onsubmit=e=>{
 e.preventDefault();
 const name=full.value.trim().replace(/\s+/g,' '),rows=directory.rows.slice();
 if(!name||rows.some((r,i)=>i!==editing&&r.name.trim().replace(/\s+/g,' ').toLowerCase()===name.toLowerCase())){
  notice.textContent='Enter a unique stakeholder name.';return;
 }
 if(editing>=0&&rows[editing].name!==name&&!confirm('Rename this contact? Existing shipments will keep the previous name.'))return;
 rows[editing<0?rows.length:editing]={name,email:email.value.trim()};
 syncPeople(rows);
};
syncPeople();
