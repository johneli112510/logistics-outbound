// Uses Miniflare's isolated, in-memory bindings only. No Cloudflare login required.
import {Miniflare} from 'miniflare';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const mf=new Miniflare({modules:true,modulesRules:[{type:'ESModule',include:['**/*.js']}],scriptPath:'src/worker.js',compatibilityDate:'2025-12-01',
 d1Databases:['DB','RECOVERY_DB'],r2Buckets:['POD','BACKUPS','RECOVERY_POD'],
 bindings:{STAFF_ADMIN:'drill',STAFF_USERS:JSON.stringify({drill:'local-test-account'})}});
try{
 const db=await mf.getD1Database('DB'),pod=await mf.getR2Bucket('POD');
 await db.exec(readFileSync('migrations/0001_logistics.sql','utf8').replaceAll('\n',' ').replaceAll(';',';\n').trim());
 await db.prepare('INSERT INTO shipments VALUES(?,?,1,?,?)').bind('demo','TEST-01','2026-12-15',JSON.stringify({snapshot:'issued/test'})).run();
 await pod.put('issued/test','test-data',{customMetadata:{name:'test-name'}});
 const headers={Origin:'https://test.local','X-Logistics-Request':'1','Content-Type':'application/json'};
 async function call(path,body){
  const r=await mf.dispatchFetch('https://test.local/api/'+path,{headers,method:body?'POST':'GET',body:body&&JSON.stringify(body)});
  const text=await r.text();assert.equal(r.status,200,text);
  if(path==='login')headers.Cookie=r.headers.get('set-cookie').split(';')[0];
  return JSON.parse(text);
 }
 await call('login',{username:'drill',password:'local-test-account'});
 assert.equal((await call('dashboard?module=outbound')).rows[0].id,'demo');
 assert.equal((await call('health')).checks.find(c=>c.label==='Database').level,'pass');
 const {id}=await call('recovery',{action:'create'});
 assert.equal((await call('recovery')).history[0].id,id);
 assert.ok((await call('recovery',{action:'verify',id})).verified);
 assert.equal((await call('health')).checks.find(c=>c.label==='Latest backup').level,'pass');
 assert.ok((await call('recovery',{action:'restore',id,confirm:'RESTORE '+id})).restored);
 const target=await mf.getD1Database('RECOVERY_DB'),bucket=await mf.getR2Bucket('RECOVERY_POD');
 assert.equal((await target.prepare('SELECT order_no FROM shipments').first()).order_no,'TEST-01');
 assert.equal(await (await bucket.get('issued/test')).text(),'test-data');
 console.log('Local D1 and R2 recovery drill passed.');
}finally{await mf.dispose()}
