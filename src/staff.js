import {check} from './model.js';

const encode=new TextEncoder();
const base64=bytes=>btoa(String.fromCharCode(...bytes));
async function hash(password,salt){
 const key=await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:100000},key,256);
 return base64(new Uint8Array(bits));
}
export function staffTable(db){
 return db.prepare('CREATE TABLE IF NOT EXISTS staff_accounts (username TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1)').run();
}
export async function managedLogin(db,name,password){
 if(!db)return false;
 await staffTable(db);
 const row=await db.prepare('SELECT salt,hash,enabled FROM staff_accounts WHERE username=?').bind(name).first();
 if(!row?.enabled)return false;
 const actual=await hash(password,Uint8Array.from(atob(row.salt),c=>c.charCodeAt(0)));
 let diff=0;
 for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^row.hash.charCodeAt(i);
 return diff===0?row.hash:null;
}
export async function staffAccounts(req,env,read){
 const db=env.DB;
 check(db,'The Worker is missing its DB database binding.',503);
 await staffTable(db);
 if(req.method==='GET'){
  const {results}=await db.prepare('SELECT username,enabled FROM staff_accounts ORDER BY username').all();
  return Response.json(results);
 }
 check(req.method==='POST','Unsupported operation',405);
 const {name,password,action}=await read(req);
 check(typeof name==='string'&&/^[a-zA-Z0-9_.-]{1,64}$/.test(name),'Enter a valid username');
 check(!Object.hasOwn(JSON.parse(env.STAFF_USERS||'{}'),name),'Username is reserved by an existing staff account',409);
 if(action==='create'||action==='reset'){
  check(typeof password==='string'&&password.length>=8&&password.length<=128&&/^[ -~]+$/.test(password),'Use 8–128 printable ASCII characters');
  const salt=crypto.getRandomValues(new Uint8Array(16)),digest=await hash(password,salt);
  const statement=action==='create'
   ?db.prepare('INSERT INTO staff_accounts (salt,hash,username) VALUES(?,?,?) ON CONFLICT DO NOTHING')
   :db.prepare('UPDATE staff_accounts SET salt=?,hash=? WHERE username=?');
  const result=await statement.bind(base64(salt),digest,name).run();
  check(result.meta.changes,action==='create'?'Username already exists':'Account missing',409);
 }else{
  check(action==='enable'||action==='disable','Invalid action');
  const result=await db.prepare('UPDATE staff_accounts SET enabled=? WHERE username=?').bind(action==='enable'?1:0,name).run();
  check(result.meta.changes,'Account missing',404);
 }
 if(action==='disable'||action==='reset'){
  await db.prepare('DELETE FROM desk_sessions WHERE username=?').bind(name).run();
 }
 return Response.json({saved:true});
}
