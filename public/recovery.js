// Develop by eligioardales.app
import {dubaiTime} from './dates.js';
const el=id=>document.getElementById(id),message=t=>el('backup-message').textContent=t;
async function api(body){
 const r=await fetch('/api/recovery',body?{method:'POST',headers:{'Content-Type':'application/json','X-Logistics-Request':'1'},body:JSON.stringify(body)}:{});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(d.error||'Request interrupted. Check Worker logs and refresh.');
 return d;
}
async function refresh(){
 const d=await api();
 el('backup-settings').textContent=d.ready?'Private storage configured · Daily backup '+(d.daily?'enabled':'off')+' · Recovery targets '+(d.restore?'configured':'not configured'):'Connect a separate private R2 bucket named by the BACKUPS binding. See BUILD-0.4.13.md.';
 el('copy-now').disabled=!d.ready;
 const table=document.createElement('table'),head=table.insertRow();
 for(const title of ['Created (Dubai)','Created by','Records','Files','Checks and recovery']){
  const th=document.createElement('th');th.textContent=title;head.append(th);
 }
 for(const item of d.history){
  const row=table.insertRow();
  for(const v of [dubaiTime(item.at),item.actor,item.rows,item.files])row.insertCell().textContent=v;
  const cell=row.insertCell();
  for(const action of ['verify','restore']){
   const b=document.createElement('button');b.type='button';b.disabled=action==='restore'&&!d.restore;
   b.textContent=action==='verify'?'Verify':'Restore to separate targets';
   b.onclick=()=>{
    const body={action,id:item.id};
    if(action==='restore'){
     const value=prompt('Restore '+dubaiTime(item.at)+' to the empty RECOVERY_DB and RECOVERY_POD only? Type RESTORE to continue.');
     if(value!=='RESTORE')return;
     body.confirm=value+' '+item.id;
    }
    run(body);
   };
   cell.append(b);
  }
 }
 el('copies').replaceChildren(d.history.length?table:'No completed backups.');
}
async function run(body){
 const box=el('recovery');if(box.inert)return;box.inert=true;
 message('Working… Keep this page open.');
 try{
  if(body){
   const r=await api(body);
   message((r.restored?'Separate recovery copy verified':r.verified?'Checksums verified':'Backup created')+' · '+r.rows+' records · '+r.files+' files · '+r.id);
  }else message('');
  await refresh();
  if(body)window.dispatchEvent(new Event("backup-changed"));
 }catch(e){message(e.message+(body?.action==='restore'?' Keep any incomplete targets offline.':''))}
 finally{box.inert=false}
}
el('copy-now').onclick=()=>run({action:'create'});
el('reload-backups').onclick=()=>run();
run();
