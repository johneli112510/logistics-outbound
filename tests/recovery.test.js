import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {fixture} from './fixture.js';
import worker from './signed-client.js';
import real from '../src/worker.js';
import {schema} from '../src/schema.js';
function empty(){
 const db=new DatabaseSync(':memory:');
 function prepare(sql,args=[]){
  const q=db.prepare(sql);
  return {bind:(...a)=>prepare(sql,a),all:()=>({results:q.all(...args)}),run:()=>({meta:q.run(...args)}),first:()=>q.get(...args)};
 }
 return {prepare,batch:stmts=>Promise.all(stmts.map(s=>s.run()))};
}
function bucket(){
 const files=new Map();
 return {files,delete:k=>files.delete(k),put(k,data,opts={}){
  if(opts.onlyIf&&files.has(k))return null;
  const o={key:k,body:data,customMetadata:opts.customMetadata||{},size:new Blob([data]).size};
  files.set(k,o);return o;
 },get:k=>files.get(k),list({prefix='',cursor=0}){
  const rows=[...files.values()].filter(o=>o.key.startsWith(prefix));
  return {objects:rows.slice(cursor,cursor+2),truncated:rows.length>cursor+2,cursor:cursor+2};
 }};
}
function setup(){
 const env={...fixture(),STAFF_USERS:JSON.stringify({admin:'password-A',user:'password-B'}),STAFF_ADMIN:'admin',POD:bucket(),BACKUPS:bucket(),RECOVERY_DB:empty(),RECOVERY_POD:bucket()};
 for(const sql of Object.values(schema))env.DB.prepare(sql).run();
 for(let i=1;i<=6;i++)env.DB.prepare('INSERT INTO shipments VALUES(?,?,1,?,?)').bind('a'+i,'P'+i,'today',JSON.stringify(i===1?{snapshot:'snap',trucks:[{pod:{key:'proof'}}]}:{deleted:true})).run();
 env.DB.prepare("INSERT INTO outbound_files(owner,scope,id,name,category,ref,bytes,actor,created) VALUES('o','scope','id','file','type','ref',3,'admin','today')").run();
 env.DB.prepare("INSERT INTO staff_accounts VALUES('driver','salt','hash',0)").run();
 for(const k of ['outbound-files/o/id','snap','proof','artwork/logo'])env.POD.put(k,new Uint8Array([1,2,3]),{customMetadata:{name:'توقيع'}});
 async function call(body,status=200,user='admin'){
  const origin='https://test.local',headers={Origin:origin,'X-Logistics-Request':'1',Authorization:'Basic '+btoa(user==='admin'?'admin:password-A':'user:password-B')};
  const r=await worker.fetch(new Request(origin+'/api/recovery',{headers,method:body?'POST':'GET',body:body&&JSON.stringify(body)}),env);
  const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return d;
 }
 return {env,call};
}
test('migration installs every schema twice without data loss',()=>{
 const db=new DatabaseSync(':memory:'),sql=readFileSync('migrations/0001_logistics.sql','utf8');
 assert.equal(sql.trim(),Object.values(schema).join(';\n')+';');
 db.exec(sql);db.exec("INSERT INTO shipments VALUES('s','o',1,'d','{}')");db.exec(sql);
 assert.equal(db.prepare('SELECT count(*) n FROM shipments').get().n,1);
});
test('admin copies paged data, verifies and restores files and metadata to new targets only',async()=>{
 const {env,call}=setup();
 await call(null,403,'user');await call({action:'create'},403,'user');
 const {id,rows,files}=await call({action:'create'});assert.equal(rows,8);assert.equal(files,4);
 assert.equal((await call()).history[0].id,id);
 assert.ok((await call({action:'verify',id})).verified);
 const body={action:'restore',id};await call(body,409);
 body.confirm='RESTORE '+id;assert.ok((await call(body)).restored);
 const db=env.RECOVERY_DB;
 assert.equal(db.prepare('SELECT count(*) n FROM shipments').first().n,6);
 assert.equal(db.prepare('SELECT count(*) n FROM desk_sessions').first().n,0);
 assert.equal(db.prepare('SELECT enabled FROM staff_accounts').first().enabled,0);
 assert.equal(env.RECOVERY_POD.get('artwork/logo').customMetadata.name,'توقيع');
 await call(body,409);
});
test('corrupt copy blocks restore before any target write',async()=>{
 const {env,call}=setup(),{id}=await call({action:'create'});
 env.BACKUPS.put('logistics-0413/'+id+'/files/0','bad');
 await call({action:'restore',id,confirm:'RESTORE '+id},409);
 assert.equal(env.RECOVERY_POD.files.size,0);assert.equal(env.RECOVERY_DB.prepare('SELECT * FROM sqlite_master').all().results.length,0);
});
test('missing attachment and missing binding leave no completed copy',async()=>{
 const {env,call}=setup();env.POD.files.delete('proof');await call({action:'create'},409);
 assert.equal((await call()).history.length,0);delete env.BACKUPS;await call({action:'create'},409);
});
test('scheduled backup is opt-in',async()=>{
 const {env,call}=setup(),jobs=[],ctx={waitUntil:p=>jobs.push(p)};
 await real.scheduled({},env,ctx);assert.equal((await call()).history.length,0);
 env.DAILY_BACKUP='enabled';await real.scheduled({},env,ctx);await Promise.all(jobs);
 assert.equal((await call()).history[0].actor,'Scheduled');
});
test('concurrent edits invalidate a copy before publishing it',async()=>{
 const {env,call}=setup(),put=env.BACKUPS.put;
 env.BACKUPS.put=(k,...args)=>{
  if(k.endsWith('files/0'))env.DB.prepare("UPDATE shipments SET revision=2 WHERE id='a2'").run();
  return put(k,...args);
 };
 await call({action:'create'},409);assert.equal((await call()).history.length,0);
});
test('storage aliases and occupied recovery targets are refused',async()=>{
 const {env,call}=setup(),{id}=await call({action:'create'}),body={action:'restore',id,confirm:'RESTORE '+id};
 env.RECOVERY_POD.put('keep','untouched');
 await call(body,409);assert.equal(env.RECOVERY_POD.get('keep').body,'untouched');
 env.RECOVERY_POD=env.POD;await call(body,409);
 env.BACKUPS={...env.POD};await call({action:'create'},409);assert.equal(env.POD.files.size,4);
});
test('production checks require admin, stay read only and omit confidential data',async()=>{
 const {env}=setup();
 const get=(admin,method='GET')=>worker.fetch(new Request('https://test.local/api/health',{method,headers:{Origin:'https://test.local','X-Logistics-Request':'1',Authorization:'Basic '+btoa(admin?'admin:password-A':'user:password-B')}}),env);
 assert.equal((await get(false)).status,403);
 assert.equal((await get(true,'POST')).status,405);
 const result=await get(true);
 assert.equal(result.status,200);
 assert.doesNotMatch(await result.text(),/password-A|password-B|driver|artwork\/logo/);
 assert.equal(env.BACKUPS.files.size,0);
});
import {health} from '../src/health.js';
test('fresh copies require successful verification, scheduled mail is flagged',async()=>{
 const {env,call}=setup(),{id}=await call({action:'create'});
 async function level(label){return (await (await health(env)).json()).checks.find(c=>c.label===label).level}
 assert.equal(await level('Latest backup'),'review');
 await call({action:'verify',id});
 assert.equal(await level('Latest backup'),'pass');
 env.BACKUPS.put('logistics-0413/'+id+'/files/0','invalid');
 await call({action:'verify',id},409);assert.equal(await level('Latest backup'),'review');
 assert.equal(await level('Email automation'),'pass');
 env.CUSTOMS_EMAIL='enabled';assert.equal(await level('Email automation'),'review');
 env.DB.prepare('CREATE TABLE recovery_incomplete (id TEXT)').run();
 assert.equal(await level('Database'),'block');
 delete env.POD;assert.equal(await level('Document storage'),'block');
});
test('invalid shipment JSON and missing backup binding are reported',async()=>{
 const {env}=setup();delete env.BACKUPS;
 env.DB.prepare("UPDATE shipments SET body='bad' WHERE id='a1'").run();
 const {checks}=await (await health(env)).json();
 assert.deepEqual(checks.filter(c=>c.level==='block').map(c=>c.label),['Outbound records','Backup']);
});
