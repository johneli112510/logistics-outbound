// Develop by eligioardales.app
import {readFileSync,existsSync} from 'node:fs';
import {schema} from '../src/schema.js';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const read=f=>readFileSync(f,'utf8');
const cfg=JSON.parse(read('wrangler.jsonc'));
const {version}=JSON.parse(read('package.json'));
assert.ok(existsSync(cfg.main)&&cfg.assets.binding==='ASSETS'&&cfg.assets.run_worker_first,'Check Worker and assets configuration');
for(const p of ['index','dashboard','reports','providers','customs','inbound','admin'])assert.ok(read('public/'+p+'.html').includes(version),'Version mismatch in '+p);
for(const [arr,required,key] of [[cfg.d1_databases,'DB','database_id'],[cfg.r2_buckets,'POD','bucket_name']]){
 assert.ok(arr.some(x=>x.binding===required),'Missing '+required);
 for(const field of [key,'binding']){
  const values=arr.map(v=>v[field]);
  assert.ok(values.every(v=>v&&!/placeholder|replace.me|^example/i.test(v))&&new Set(values).size===values.length,'Empty or duplicate '+field);
 }
}
assert.ok(cfg.triggers?.crons?.includes('0 4 * * *'),'Missing daily trigger');
const bindings=[...cfg.r2_buckets,...cfg.d1_databases].map(r=>r.binding);
assert.equal(bindings.includes('RECOVERY_DB'),bindings.includes('RECOVERY_POD'),'Configure both recovery targets together');
assert.ok(!bindings.includes('RECOVERY_DB')||bindings.includes('BACKUPS'),'Configure BACKUPS before recovery');
for(const key of ['STAFF_USERS','MAIL_RELAY_TOKEN'])assert.ok(!Object.hasOwn(cfg.vars||{},key),'Remove secret from config');
const db=new DatabaseSync(':memory:'),migration=read('migrations/0001_logistics.sql');
assert.equal(migration.trim(),Object.values(schema).join(';\n')+';');
db.exec(migration);db.exec(migration);
console.log('Passed local checks for '+cfg.name+' '+version+'. Confirm binding destinations in Cloudflare before deployment.');
if(!bindings.includes('BACKUPS'))console.warn('Backup storage not in repository configuration. Configure BACKUPS before relying on recovery.');
