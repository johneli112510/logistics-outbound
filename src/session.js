// Develop by eligioardales.app
import {check} from './model.js';
import {managedLogin,staffTable,hash} from './staff.js';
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
async function identity(env,name,password){
 const users=accounts(env),db=env.DB;
 const row=await db.prepare('SELECT salt,hash,enabled FROM staff_accounts WHERE username=?').bind(name).first();
 const migrated=row?.salt.startsWith('m:');
 const legacy=!migrated&&Object.hasOwn(users,name);
 const admin=env.STAFF_ADMIN===name&&(legacy||!!migrated);
 if(legacy){
  const secret=users[name];
  if(typeof secret!=='string'||secret.length<8)return null;
  if(password!==undefined&&!same(await digest(password),await digest(secret)))return null;
  return {legacy,admin,proof:'legacy:'+secret};
 }
 if(!row?.enabled)return null;
 if(password!==undefined&&!await managedLogin(db,name,password,row))return null;
 return {legacy,admin,row,proof:'staff:'+row.hash};
}
async function reserve(db,req,name){
 const now=Date.now(),ip=req.headers.get('CF-Connecting-IP');
 await db.prepare('CREATE TABLE IF NOT EXISTS desk_login_limits (id TEXT PRIMARY KEY, attempts INTEGER, until_ms INTEGER)').run();
 await db.prepare('DELETE FROM desk_login_limits WHERE until_ms<=?').bind(now).run();
 const ids=[];
 for(const label of [...(ip?['ip:'+ip]:[]),'user:'+name.toLowerCase()]){
  const id=await digest(label);
  const r=await db.prepare('INSERT INTO desk_login_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET attempts=attempts+1 RETURNING attempts').bind(id,now+600000).first();
  check(r.attempts<=30,'Too many sign-in attempts. Try again in 10 minutes.',429);
  ids.push(id);
 }
 return async()=>{
  await db.prepare('DELETE FROM desk_login_limits WHERE id=?').bind(ids.at(-1)).run();
  if(ip)await db.prepare('UPDATE desk_login_limits SET attempts=max(0,attempts-1) WHERE id=?').bind(ids[0]).run();
 };
}
export async function currentSession(req,env){
 const key=token(req);
 if(!key)return null;
 check(env.DB,'The Worker is missing its DB database binding.',503);
 const row=await env.DB.prepare('SELECT username,proof,expires FROM desk_sessions WHERE id=? AND expires>?').bind(await digest(key),Date.now()).first();
 if(!row)return null;
 // Existing sessions created before this release may have no managed account table.
 if(!await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='staff_accounts'").first())await staffTable(env.DB);
 const who=await identity(env,row.username);
 if(!who||!same(row.proof,await digest(key+':'+who.proof)))return null;
 return {name:row.username,expires:row.expires,admin:who.admin,legacy:who.legacy};
}
export async function logout(req,env){
 const key=token(req);
 if(key)await env.DB.prepare('DELETE FROM desk_sessions WHERE id=?').bind(await digest(key)).run();
 return sessionResponse({ok:true});
}
export async function login(req,env,read){
 const db=env.DB;
 const {username,password}=await read(req)||{};
 const typed=typeof username==='string'?username.trim():'';
 const name=typed.includes('  ')&&!Object.hasOwn(accounts(env),typed)?typed.replace(/ +/g,' '):typed;
 check(name&&name.length<=256&&typeof password==='string'&&password.length<=1024,'Enter a username and password.',400);
 await setup(db);
 await staffTable(db);
 const release=await reserve(db,req,name);
 const who=await identity(env,name,password);
 check(who,'Incorrect username or password.',401);
 await release();
 const secret=who.proof,now=Date.now();
 const key=hex(crypto.getRandomValues(new Uint8Array(32))),old=token(req);
 await db.prepare('DELETE FROM desk_sessions WHERE expires<=? OR id=?').bind(now,old?await digest(old):'').run();
 await db.prepare('INSERT INTO desk_sessions (id,username,proof,expires) VALUES(?,?,?,?)').bind(await digest(key),name,await digest(key+':'+secret),now+lifetime*1000).run();

 return sessionResponse({ok:true},key);
}

export async function myAccount(req,env,session,read){
 const {name}=session,db=env.DB;
 if(req.method==='GET'){
  const info=await db.prepare('SELECT count(*) AS sessions FROM desk_sessions WHERE username=? AND expires>?').bind(name,Date.now()).first();
  return Response.json({name,legacy:session.legacy,sessions:info.sessions});
 }
 check(req.method==='POST','Unsupported operation',405);
 const {action,current,password}=await read(req)||{};
 check(['change','logout-all'].includes(action),'Invalid action');
 if(action==='change'){
  check(typeof current==='string'&&current.length>0&&current.length<=1024,'Enter your current password');
  check(typeof password==='string'&&password.length>=8&&password.length<=128&&/^[ -~]+$/.test(password)&&password!==current,'Choose a different password of 8–128 printable ASCII characters');
  const release=await reserve(db,req,name),who=await identity(env,name,current);
  check(who,'Current password is incorrect',403);
  await release();
  const salt=crypto.getRandomValues(new Uint8Array(16)),value=await hash(password,salt);
  const encoded=(who.legacy||who.row.salt.startsWith('m:')?'m:':'')+btoa(String.fromCharCode(...salt));
  const saved=who.legacy?
    await db.prepare('INSERT INTO staff_accounts(username,salt,hash) VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(name,encoded,value).run():
    await db.prepare('UPDATE staff_accounts SET salt=?,hash=? WHERE username=? AND hash=? AND enabled=1').bind(encoded,value,name,who.row.hash).run();
  check(saved.meta.changes,'Account changed or username conflict. Contact your administrator.',409);
 }
 await db.prepare('DELETE FROM desk_sessions WHERE username=?').bind(name).run();
 return sessionResponse({ok:true});
}
