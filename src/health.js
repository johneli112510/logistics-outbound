// Develop by eligioardales.app
import {schema} from './schema.js';
import {dubaiTime} from '../public/dates.js';
export async function health(env){
 const checks=[];
 const add=(level,label,detail)=>checks.push({level,label,detail});
 const db=env.DB;
 try{
  const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  const names=new Set(results.map(r=>r.name));
  const missing=Object.keys(schema).filter(n=>!names.has(n));
  const required=missing.includes('shipments')||names.has('recovery_incomplete');
  add(required?'block':missing.length?'review':'pass','Database',required?'Check shipments table and unfinished recovery before use.':missing.length?'Not initialized yet · '+missing.join(', '):'All 12 application tables present.');
  if(names.has('shipments')){
   const row=await db.prepare('SELECT count(*) AS invalid FROM shipments WHERE json_valid(body)=0').first();
   add(row.invalid?'block':'pass','Outbound records',row.invalid?row.invalid+' invalid records. Investigate before release.':'Shipment JSON is readable.');
  }
 }catch{add('block','Database','Unable to complete database checks. Check DB binding and schema.')}
 try{
  await env.POD.list({limit:1});
  add('pass','Document storage','POD listing succeeded.');
 }catch{add('block','Document storage','Check the POD bucket binding and access.')}
 const prefix='logistics-0413/';
 try{
  if(!env.BACKUPS)throw Error();
  let cursor,latest;
  do{
   const page=await env.BACKUPS.list({prefix:prefix+'complete/',include:['customMetadata'],cursor});
   for(const item of page.objects){
    const d=JSON.parse(item.customMetadata.summary);
    if(!latest||d.at>latest.at)latest=d;
   }
   cursor=page.truncated?page.cursor:undefined;
  }while(cursor);
  if(!latest)add('block','Backup','No completed copy. Create and verify a backup.');
  else{
   const marker=await env.BACKUPS.get(prefix+'verified/'+latest.id);
   const age=Date.now()-Date.parse(latest.at);
   const verified=marker&&JSON.parse(await new Response(marker.body).text()).at;
   const recent=age>=0&&age<=36*3600000;
   add(verified&&recent?'pass':'review','Latest backup',dubaiTime(latest.at)+' Dubai · '+(verified?'last verified '+dubaiTime(verified):'verification pending')+(recent?'':' · older than 36 hours or invalid time'));
  }
 }catch{add('block','Backup','Check the separate BACKUPS binding and completed copy metadata.')}
 add(env.DAILY_BACKUP==='enabled'?'pass':'review','Daily backup',env.DAILY_BACKUP==='enabled'?'Enabled. Confirm daily execution in Worker logs.':'Off. Schedule manual copies or enable after a drill.');
 const mail=env.MAIL_AUTOMATION==='enabled'||env.CUSTOMS_EMAIL==='enabled';
 add(mail?'review':'pass','Email automation',mail?'An email flag is enabled. Review before testing.':'Shipment and customs mail disabled.');
 return Response.json({version:'0.7.4',at:dubaiTime(new Date()),checks});
}
