// Develop by eligioardales.app
import {check} from './model.js';
const key=name=>String(name??'').trim().replace(/\s+/g,' ').toLowerCase();
const valid=value=>typeof value==='string'&&value.length<=254&&/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(value);
export function personnel(rows){
 check(Array.isArray(rows)&&rows.length>0&&rows.length<=1000,'Upload 1–1000 personnel.');
 const seen=new Set();
 return rows.map((r,i)=>{
  const name=typeof r?.name==='string'?r.name.trim():'',email=typeof r?.email==='string'?r.email.trim().toLowerCase():'';
  check(name&&name.length<=120&&!/[\x00-\x1f]/.test(name)&&valid(email),'Check personnel row '+(i+2));
  check(!seen.has(key(name)),'Duplicate personnel name on row '+(i+2)+'. Use distinct display names.');
  seen.add(key(name));return {name,email};
 });
}
async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS mail_directory (id INTEGER PRIMARY KEY,revision INTEGER,body TEXT,actor TEXT,updated TEXT)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS mail_events (id TEXT PRIMARY KEY,stamp TEXT,subject TEXT,status TEXT,matched INTEGER,missing TEXT,attempts INTEGER)').run();
}
function relayReady(env){
 try{return valid(env.MAIL_FROM)&&!!env.MAIL_RELAY_TOKEN&&new URL(env.MAIL_RELAY_URL).protocol==='https:'}catch{return false}
}
async function directory(env){
 const row=await env.DB.prepare('SELECT * FROM mail_directory WHERE id=1').first();
 if(row)return {revision:row.revision,rows:JSON.parse(row.body),actor:row.actor,updated:row.updated};
 let rows=[];
 if(env.MAIL_PERSONNEL){
  try{rows=personnel(Object.entries(JSON.parse(env.MAIL_PERSONNEL)).map(([name,email])=>({name,email})))}catch{return {revision:0,rows:[],warning:'Check MAIL_PERSONNEL or upload a valid replacement.'}}
 }
 return {revision:0,rows};
}
export async function automation(req,env,admin,actor,read){
 const db=env.DB;
 check(req.method==='GET'||req.method==='POST','Unsupported request',405);
 if(req.method==='POST')check(admin,'Administrator required',403);
 await init(db);
 if(req.method==='POST'){
  const data=await read(req),rows=data?.clear===true&&Array.isArray(data.rows)&&!data.rows.length?[]:personnel(data?.rows);
  check(Number.isSafeInteger(data.revision)&&data.revision>=0,'Invalid directory revision');
  const params=[JSON.stringify(rows),actor,new Date().toISOString()];
  const saved=data.revision===0?await db.prepare('INSERT INTO mail_directory VALUES(1,1,?,?,?) ON CONFLICT DO NOTHING').bind(...params).run():
   await db.prepare('UPDATE mail_directory SET body=?,actor=?,updated=?,revision=revision+1 WHERE id=1 AND revision=?').bind(...params,data.revision).run();
  check(saved.meta.changes,'Directory changed. Reload before uploading.',409);
 }
 const d=await directory(env);
 const names=d.rows.map(r=>r.name).sort();
 if(!admin||new URL(req.url).searchParams.has('names'))return Response.json({admin:false,names});
 const events=(await db.prepare('SELECT * FROM mail_events ORDER BY stamp DESC,rowid DESC LIMIT 50').all()).results;
 return Response.json({...d,admin:true,names,events,ready:relayReady(env),enabled:env.MAIL_AUTOMATION==='enabled',customs:env.CUSTOMS_EMAIL==='enabled'});
}
export function notify(env,ctx,event){
 if(!ctx?.waitUntil)return;
 ctx.waitUntil(deliver(env,event).catch(()=>console.error('Notification processing failed',event.id)));
}
async function deliver(env,event){
 const db=env.DB;
 await init(db);
 const d=await directory(env),names=new Map(d.rows.map(r=>[key(r.name),r.email]));
 const people=[...new Set(event.people.filter(n=>key(n)))];
 const missing=people.filter(n=>!names.has(key(n))),to=[...new Set(people.map(n=>names.get(key(n))).filter(Boolean))];
 const subject=event.subject.replace(/[\r\n]+/g,' ').slice(0,240);
 const enabled=event.id.startsWith('customs-')?env.CUSTOMS_EMAIL==='enabled':env.MAIL_AUTOMATION==='enabled';
 const state=!enabled||!relayReady(env)?'Preview only':!to.length?'No recipient':'Sending';
 const result=await db.prepare('INSERT INTO mail_events VALUES(?,?,?,?,?,?,0) ON CONFLICT DO NOTHING')
 .bind(event.id,new Date().toISOString(),subject,state,to.length,missing.join(', ')).run();
 if(!result.meta.changes||state!=='Sending')return;
 const payload=JSON.stringify({from:env.MAIL_FROM,to,subject,text:event.text});
 for(let attempt=1;attempt<=3;attempt++){
  let status=0;
  try{
   const response=await fetch(env.MAIL_RELAY_URL,{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Bearer '+env.MAIL_RELAY_TOKEN,'Content-Type':'application/json','Idempotency-Key':event.id},body:payload});
   status=response.status;
  }catch{}
  const ok=status>=200&&status<300;
  const retry=attempt<3&&(!status||status===429||status>=500);
  await db.prepare('UPDATE mail_events SET status=?,attempts=? WHERE id=?')
   .bind(ok?'Relay accepted':retry?'Retrying':'Failed '+(status||'connection'),attempt,event.id).run();
  if(!retry)return;
  await new Promise(done=>setTimeout(done,attempt*500));
 }
}
