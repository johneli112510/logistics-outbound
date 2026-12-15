// Develop by eligioardales.app
const button=document.getElementById('recheck'),list=document.getElementById('checks'),status=document.getElementById('health-status');
async function run(){
 if(button.disabled)return;
 button.disabled=true;list.replaceChildren();status.textContent='Checking services…';
 try{
  const response=await fetch('/api/health',{cache:'no-store'});
  if(!response.ok)throw Error();
  const {checks,at}=await response.json();
  for(const {label,level,detail} of checks){
   const row=document.createElement('li'),badge=document.createElement('strong');
   badge.className=level;badge.textContent={pass:'Pass',review:'Review',block:'Blocked'}[level];
   row.append(badge,label+' — '+detail);list.append(row);
  }
  status.textContent=at+' Dubai · '+checks.filter(c=>c.level==='block').length+' blocked · '+checks.filter(c=>c.level==='review').length+' to review';
 }catch{status.textContent='Checks unavailable. Refresh and confirm administrator access.'}
 finally{button.disabled=false}
}
button.onclick=run;window.addEventListener('backup-changed',run);run();
