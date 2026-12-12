// Develop by eligioardales.app
(()=>{
 const button=document.querySelector('#logout'),user=document.querySelector('#signed-in'),bar=button.parentElement;
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('desk-session'):null;
 let expires,leaving=false;
 function leave(){
  if(leaving)return;
  leaving=true;
  window.dispatchEvent(new Event('desk-signed-out'));
  document.body.replaceChildren();
  location.replace('/login');
 }
 if(channel)channel.onmessage=leave;
 async function verify(){
  try{
   const response=await fetch('/api/session',{cache:'no-store'});
   if(response.status===401)return leave();
   if(!response.ok)throw Error();
   const data=await response.json();
   if(user.dataset.name&&user.dataset.name!==data.name)return location.reload();
   user.dataset.name=data.name;
   user.textContent=data.name;
   clearTimeout(expires);
   expires=setTimeout(verify,Math.max(2000,data.remaining));
  }catch{user.textContent='Session check unavailable'}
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
