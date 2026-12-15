// Develop by eligioardales.app
const form=document.querySelector('form'),password=form.elements.password,show=document.querySelector('#reveal');
const submit=form.querySelector('.submit'),error=document.querySelector('#error');
show.onclick=()=>{
 const reveal=password.type==='password';
 password.type=reveal?'text':'password';
 show.textContent=reveal?'Hide':'Show';
 show.setAttribute('aria-label',show.textContent+' password');
};
form.onsubmit=async e=>{
 e.preventDefault();
 if(submit.disabled)return;
 error.textContent='';submit.disabled=true;submit.textContent='Logging in…';
 try{
  const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json','X-Logistics-Request':'1'},body:JSON.stringify({username:form.elements.username.value,password:password.value})});
  const data=await response.json();
  if(!response.ok||!data.ok)throw Error(data.error||'Login failed.');
  password.value='';
  const target=new URL(new URLSearchParams(location.search).get('next')||'/',location.origin);
  const safe=target.origin===location.origin&&((target.pathname==='/'&&target.searchParams.has('record'))||/^\/(?:dashboard|inbound|admin|recycle|tracker|providers|customs|reports)(?:\.html)?$/.test(target.pathname));
  location.replace(safe?target.pathname+target.search:'/dashboard.html');
 }catch(err){
  error.textContent=err instanceof SyntaxError?'Unable to reach Logistics Desk. Please try again.':err.message;
  password.value='';password.focus();submit.disabled=false;submit.textContent='Log in';
 }
};
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
