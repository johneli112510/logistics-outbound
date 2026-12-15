// Develop by eligioardales.app
(()=>{
 const button=document.querySelector('#logout'),user=document.querySelector('#signed-in'),bar=button.parentElement;
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('desk-session'):null;
 let expires,retry,leaving=false,checking=false,backoff=3000;
 function leave(){
  if(leaving)return;
  leaving=true;
  window.dispatchEvent(new Event('desk-signed-out'));
  document.body.replaceChildren();
  location.replace('/login');
 }
 if(channel)channel.onmessage=leave;
 const account=document.createElement('button');
 account.type='button';account.id='my-account';account.textContent='My account';
 button.before(account);
 const dialog=document.createElement('dialog');
 dialog.id='account-panel';dialog.setAttribute('aria-labelledby','account-title');
 dialog.innerHTML=`<form><div class="bar"><h2 id="account-title">My account</h2><button type="button" data-close>Close</button></div>
 <p data-info></p><p>Save your work on all devices first. Both actions sign you out everywhere.</p>
 <label>Current password<input type="password" name="current" required autocomplete="current-password"></label>
 <label>New password<input type="password" name="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>
 <small>Use 8–128 characters with English letters, numbers, spaces or symbols.</small>
 <label>Confirm new password<input type="password" name="repeat" required autocomplete="new-password"></label>
 <p role="alert"></p><div class="actions"><button class="primary" type="submit">Change password</button><button type="button" data-all>Log out all devices</button></div></form>`;
 document.body.append(dialog);
 const form=dialog.querySelector('form'),error=form.querySelector('[role=alert]'),info=form.querySelector('[data-info]');
 form.querySelector('[data-close]').onclick=()=>dialog.close();
 dialog.onclose=()=>{form.reset();error.textContent=''};
 account.onclick=async()=>{
  info.textContent='Checking sessions…';dialog.showModal();
  try{
   const r=await fetch('/api/my-account');
   if(r.status===401)return leave();
   if(!r.ok)throw Error();
   const d=await r.json();
   info.textContent=d.name+' · Active sessions '+d.sessions+(d.legacy?' · Changing your password moves this login from STAFF_USERS to managed storage.':' · Managed password');
  }catch{info.textContent='Unable to load session count.'}
 };
 async function submit(action){
  if(form.inert)return;
  error.textContent='';
  const data={action};
  if(action==='change'){
   const fields=form.elements;
   if(fields.password.value!==fields.repeat.value){error.textContent='The new passwords do not match.';return}
   data.current=fields.current.value;data.password=fields.password.value;
  }
  if(!confirm(action==='change'?'Change password and sign out on all devices?':'Sign out of Logistics Desk on all devices?'))return;
  if(!window.dispatchEvent(new CustomEvent('desk-before-logout',{cancelable:true})))return;
  form.inert=true;
  try{
   const r=await fetch('/api/my-account',{method:'POST',headers:{'X-Logistics-Request':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
   if(r.status===401)return leave();
   const result=await r.json();if(!r.ok)throw Error(result.error);
   channel?.postMessage('logout');leave();
  }catch(e){error.textContent=e.message||'Check your connection and sign in again.'}
  finally{form.inert=false}
 }
 form.onsubmit=e=>{e.preventDefault();submit('change')};
 form.querySelector('[data-all]').onclick=()=>submit('logout-all');
 async function verify(){
  if(leaving||checking)return;
  checking=true;clearTimeout(retry);
  const started=Date.now();
  try{
   const response=await fetch('/api/session',{cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(response.status===401)return leave();
   if(!response.ok)throw Error();
   const data=await response.json();
   if(user.dataset.name&&user.dataset.name!==data.name)return location.reload();
   user.dataset.name=data.name;
   if(!data.admin)document.getElementById?.('manage-desk')?.remove();
   if(data.admin&&!document.querySelector('#manage-desk')){const link=document.createElement('a');link.id='manage-desk';link.href='/admin';link.textContent='Admin';account.before(link)}
   user.textContent=data.name;
   clearTimeout(expires);
   expires=setTimeout(leave,Math.max(0,data.remaining-(Date.now()-started)));
   backoff=3000;retry=setTimeout(verify,60000);
  }catch{
   user.textContent='Session check unavailable';
   retry=setTimeout(verify,backoff);backoff=Math.min(backoff*2,60000);
  }finally{checking=false}
 }
 button.onclick=async()=>{
  const pending=new CustomEvent('desk-before-logout',{cancelable:true});
  if(!window.dispatchEvent(pending))return;
  button.disabled=true;
  try{
   const r=await fetch('/api/logout',{method:'POST',headers:{'X-Logistics-Request':'1'}});
   if(!r.ok)throw Error();
   channel?.postMessage('logout');leave();
  }catch{
   button.disabled=false;
   bar.querySelector('[role="alert"]').textContent='Logout failed. Check your connection and retry.';
  }
 };
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!leaving)verify()});
 verify();
})();
