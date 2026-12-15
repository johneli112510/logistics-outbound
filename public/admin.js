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
