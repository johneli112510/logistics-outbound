// Develop by eligioardales.app
import {check} from './model.js';
import {managedLogin} from './staff.js';
const cookie='__Host-logistics';
const lifetime=12*60*60;
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const digest=async text=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));
function same(a,b){
 let diff=a.length^b.length;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
function token(req){
 return (req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-logistics=([a-f0-9]{64})(?:;|$)/)?.[1];
}
function sessionResponse(value,key=''){
 return Response.json(value,{headers:{'Set-Cookie':cookie+'='+key+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+(key?lifetime:0)}});
}
function accounts(env){
 check(env.STAFF_USERS,'Configure the STAFF_USERS secret first',503);
 const users=JSON.parse(env.STAFF_USERS);
 check(users&&typeof users==='object'&&!Array.isArray(users),'Check STAFF_USERS configuration',503);
 return users;
}
async function setup(db){
 check(db,'The Worker is missing its DB database binding.',503);
 await db.prepare('CREATE TABLE IF NOT EXISTS desk_sessions (id TEXT PRIMARY KEY, username TEXT NOT NULL, proof TEXT NOT NULL, expires INTEGER NOT NULL)').run();
}
async function credential(env,users,name){
 if(Object.hasOwn(users,name)){
  const secret=users[name];
  return typeof secret==='string'&&secret.length>=8?'legacy:'+secret:null;
 }
 const row=await env.DB.prepare('SELECT hash FROM staff_accounts WHERE username=? AND enabled=1').bind(name).first();
 return row?'staff:'+row.hash:null;
}
export async function currentSession(req,env){
 const key=token(req);
 if(!key)return null;
 check(env.DB,'The Worker is missing its DB database binding.',503);
 const row=await env.DB.prepare('SELECT username,proof,expires FROM desk_sessions WHERE id=? AND expires>?').bind(await digest(key),Date.now()).first();
 if(!row)return null;
 const users=accounts(env),secret=await credential(env,users,row.username);
 if(!secret||!same(row.proof,await digest(key+':'+secret)))return null;
 return {name:row.username,expires:row.expires,admin:row.username===env.STAFF_ADMIN&&Object.hasOwn(users,row.username)};
}
export async function logout(req,env){
 const key=token(req);
 if(key)await env.DB.prepare('DELETE FROM desk_sessions WHERE id=?').bind(await digest(key)).run();
 return sessionResponse({ok:true});
}
export async function login(req,env,read){
 const users=accounts(env),db=env.DB;
 const {username,password}=await read(req)||{};
 const name=typeof username==='string'?username.trim():'';
 check(name&&name.length<=256&&typeof password==='string'&&password.length<=1024,'Enter a username and password.',400);
 await setup(db);
 const now=Date.now();
 const ip=req.headers.get('CF-Connecting-IP');
 let limitKey;
 if(ip){
  await db.prepare('CREATE TABLE IF NOT EXISTS desk_login_limits (id TEXT PRIMARY KEY, attempts INTEGER, until_ms INTEGER)').run();
  limitKey=await digest(ip+':'+Math.floor(now/600000));
  await db.prepare('DELETE FROM desk_login_limits WHERE until_ms<=?').bind(now).run();
  const limit=await db.prepare('INSERT INTO desk_login_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(limitKey,now+600000).first();
  check(limit.attempts<=30,'Too many sign-in attempts. Try again in 10 minutes.',429);
 }
 const known=Object.hasOwn(users,name);
 const verified=known?typeof users[name]==='string'&&users[name].length>=8&&same(await digest(password),await digest(users[name])):
  password.length>=8&&password.length<=128&&await managedLogin(db,name,password);
 check(verified,'Incorrect username or password.',401);
 const secret=known?'legacy:'+users[name]:'staff:'+verified;
 const key=hex(crypto.getRandomValues(new Uint8Array(32))),old=token(req);
 await db.prepare('DELETE FROM desk_sessions WHERE expires<=? OR id=?').bind(now,old?await digest(old):'').run();
 await db.prepare('INSERT INTO desk_sessions (id,username,proof,expires) VALUES(?,?,?,?)').bind(await digest(key),name,await digest(key+':'+secret),now+lifetime*1000).run();
 if(limitKey)await db.prepare('DELETE FROM desk_login_limits WHERE id=?').bind(limitKey).run();
 return sessionResponse({ok:true},key);
}
