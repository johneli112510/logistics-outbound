// Develop by eligioardales.app
import {schema} from './schema.js';
import {check} from './model.js';
const tables=Object.keys(schema).filter(t=>!['desk_sessions','desk_login_limits'].includes(t));
const root='logistics-0413/',limit=32*1024*1024;
const bytes=s=>new TextEncoder().encode(s);
const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
async function read(bucket,key){
 const obj=await bucket.get(key);
 check(obj,'A required backup or source file is missing.',409);
 check((obj.size||0)<=limit,'File exceeds 32 MiB. Use an external export.',413);
 return new Response(obj.body).arrayBuffer();
}
async function list(bucket,prefix=''){
 let cursor;const all=[];
 do{
  const page=await bucket.list({prefix,cursor,include:['customMetadata']});
  for(const o of page.objects)all.push({key:o.key,size:o.size,etag:o.etag,customMetadata:o.customMetadata||{}});
  cursor=page.truncated?page.cursor:undefined;
 }while(cursor);
 return all.sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0);
}
async function names(db){
 const {results}=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT GLOB '_cf_*' AND name!='d1_migrations'").all();
 return results.map(r=>r.name);
}
function references(table,r,refs){
 if(table==='outbound_files')refs.add('outbound-files/'+r.owner+'/'+r.id);
 if(!['shipments','customs_cases','logistics_quotes'].includes(table))return;
 const s=JSON.parse(r.body);
 if(table==='shipments'){
  if(s.snapshot)refs.add(s.snapshot);
  for(const e of s.events||[])if(e.supersededSnapshot)refs.add(e.supersededSnapshot);
  for(const t of s.trucks||[])if(t.pod?.key)refs.add(t.pod.key);
  for(const v of Object.values(s))if(typeof v==='string'&&/^artwork\/[^/]+\/[\da-f-]{36}\./i.test(v))refs.add(v);
 }else for(const t of s.tasks||s.offers||[])if(t.file)refs.add(t.file);
}
async function scan(db,write,recovering=false){
 const found=await names(db),pages=[],refs=new Set();
 check(found.includes('shipments')&&found.every(n=>Object.hasOwn(schema,n)||(recovering&&n==='recovery_incomplete')),'Missing shipments or unexpected database tables. Check bindings and schema.',409);
 for(const table of tables){
  if(!found.includes(table))continue;
  let last=0;
  for(;;){
   const {results}=await db.prepare('SELECT rowid AS backup_row,* FROM '+table+' WHERE rowid>? ORDER BY rowid LIMIT 5').bind(last).all();
   if(!results.length)break;
   for(const r of results){last=r.backup_row;delete r.backup_row;references(table,r,refs)}
   const data=bytes(JSON.stringify(results));
   const page={table,count:results.length,sha:await hash(data)};
   if(write)await write(pages.length,data);
   pages.push(page);
   if(results.length<5)break;
  }
 }
 return {pages,refs};
}
async function create(env,actor){
 const {BACKUPS:b,DB:db,POD:pod}=env;
 const id=crypto.randomUUID(),prefix=root+id+'/',at=new Date().toISOString();
 const objects=await list(pod);
 // A unique marker catches accidental aliases even on the very first run.
 const probe=prefix+'probe';
 await b.put(probe,'checking');
 try{check(!await pod.get(probe),'BACKUPS and POD must be different buckets.',409)}
 finally{await b.delete(probe)}
 check(!objects.some(o=>o.key.startsWith(root)),'Use separate backup and POD buckets.',409);
 const {pages,refs}=await scan(db,(i,data)=>b.put(prefix+'rows/'+i,data));
 for(const o of objects)refs.delete(o.key);
 check(!refs.size,'Missing linked files ('+refs.size+'). Check the POD binding and attachments.',409);
 const files=[];
 for(const [i,o] of objects.entries()){
  const data=await read(pod,o.key);
  files.push({key:o.key,customMetadata:o.customMetadata,sha:await hash(data),size:data.byteLength});
  await b.put(prefix+'files/'+i,data);
 }
 check(JSON.stringify(pages)===JSON.stringify((await scan(db)).pages)&&JSON.stringify(objects)===JSON.stringify(await list(pod)),'Data changed. Retry when staff have stopped editing.',409);
 const info={id,at,actor,rows:pages.reduce((n,p)=>n+p.count,0),files:files.length};
 const manifest=bytes(JSON.stringify({info,pages,files}));
 check(manifest.length<=limit,'Manifest too large for this Worker',413);
 await b.put(prefix+'manifest',manifest);
 await b.put(root+'complete/'+id,JSON.stringify({...info,sha:await hash(manifest)}),{customMetadata:{summary:JSON.stringify(info)}});
 return info;
}
async function checked(bucket,path,sha){
 const data=await read(bucket,path);
 check(await hash(data)===sha,'Backup checksum mismatch. Do not use this copy.',409);
 return data;
}
const decode=data=>JSON.parse(new TextDecoder().decode(data));
async function recover(env,id,restore){
 check(typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id),'Select a backup.');
 const {BACKUPS:b,RECOVERY_DB:db,RECOVERY_POD:pod}=env,prefix=root+id+'/';
 const marker=decode(await read(b,root+'complete/'+id));
 const {info,pages,files}=decode(await checked(b,prefix+'manifest',marker.sha));
 check(info.id===id&&files.length===info.files&&pages.reduce((n,p)=>n+p.count,0)===info.rows,'Invalid manifest',409);
 async function verify(){
  for(const [i,p] of pages.entries()){
   check(tables.includes(p.table),'Unexpected table',409);
   await checked(b,prefix+'rows/'+i,p.sha);
  }
  for(const [i,f] of files.entries())await checked(b,prefix+'files/'+i,f.sha);
 }
 await verify();
 if(!restore)return {...info,verified:true};
 check(db&&pod&&db!==env.DB&&pod!==env.POD&&pod!==b,'Separate recovery bindings required.',409);
 check(!(await names(db)).length&&!(await list(pod)).length,'Recovery targets must be empty. No overwrite allowed.',409);
 // One writer wins the target, including when two administrators start together.
 const probe=root+id+'/recovery-probe-'+crypto.randomUUID();
 await b.put(probe,'checking');
 try{check(!await pod.get(probe),'Recovery target cannot be the backup bucket.',409)}
 finally{await b.delete(probe)}
 const guard=probe+'-target';
 check(await pod.put(guard,'checking',{onlyIf:{etagDoesNotMatch:'*'}}),'Recovery target conflict',409);
 try{check(!await env.POD.get(guard),'Recovery bucket matches live storage.',409)}
 finally{await pod.delete(guard)}
 await db.prepare('CREATE TABLE recovery_incomplete (id TEXT PRIMARY KEY)').run();
 await db.batch(Object.values(schema).map(sql=>db.prepare(sql)));
 for(const [i,f] of files.entries()){
  const result=await pod.put(f.key,await checked(b,prefix+'files/'+i,f.sha),{customMetadata:f.customMetadata,onlyIf:{etagDoesNotMatch:'*'}});
  check(result,'Recovery file conflict',409);
  await checked(pod,f.key,f.sha);
 }
 for(const [i,p] of pages.entries()){
  const rows=decode(await checked(b,prefix+'rows/'+i,p.sha));
  const statements=rows.map(row=>{
   const keys=Object.keys(row);
   check(keys.every(k=>/^[a-z_]+$/.test(k)),'Invalid column',409);
   return db.prepare('INSERT INTO '+p.table+' ('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').bind(...Object.values(row));
  });
  await db.batch(statements);
 }
 const restored=await scan(db,null,true);
 check(JSON.stringify(restored.pages)===JSON.stringify(pages),'Recovery comparison failed. Keep the target offline.',409);
 const copied=await list(pod);
 check(copied.length===files.length&&copied.every((o,i)=>o.key===files[i].key&&Object.keys(files[i].customMetadata).every(k=>o.customMetadata[k]===files[i].customMetadata[k])),'Recovery metadata mismatch',409);
 await db.prepare('DROP TABLE recovery_incomplete').run();
 return {...info,verified:true,restored:true};
}
export async function backup(env,actor){
 check(env.BACKUPS&&env.POD&&env.DB&&env.BACKUPS!==env.POD,'Configure a separate private BACKUPS bucket.',409);
 return create(env,actor);
}
export async function recovery(req,env,readJSON,actor){
 if(req.method==='GET'){
  const entries=env.BACKUPS?await list(env.BACKUPS,root+'complete/'):[];
  const history=entries.map(o=>JSON.parse(o.customMetadata.summary)).sort((a,b)=>b.at.localeCompare(a.at));
  return Response.json({ready:!!env.BACKUPS,restore:!!(env.RECOVERY_DB&&env.RECOVERY_POD),daily:env.DAILY_BACKUP==='enabled',history});
 }
 check(req.method==='POST','Unsupported action',405);
 const {action,id,confirm}=await readJSON(req)||{};
 if(action==='create')return Response.json(await backup(env,actor));
 check(env.BACKUPS&&['verify','restore'].includes(action),'Invalid action or missing bucket');
 if(action==='restore')check(confirm==='RESTORE '+id,'Confirm the selected backup.',409);
 if(action==='verify'&&typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id))await env.BACKUPS.delete(root+'verified/'+id);
 const result=await recover(env,id,action==='restore');
 if(action==='verify')await env.BACKUPS.put(root+'verified/'+id,JSON.stringify({at:new Date().toISOString()}));
 return Response.json(result);
}
