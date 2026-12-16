import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {fixture} from './fixture.js';
const base='https://test.local';
function client(){
 const env=fixture();
 env.STAFF_USERS=JSON.stringify({coordinator:'test-only-coord',admin:'test-only-admin'});
 env.STAFF_ADMIN='admin';
 async function call(path,cookie='',data,extra={}){
  const headers={Origin:base,'X-Logistics-Request':'1','Content-Type':'application/json',Cookie:cookie,...extra};
  return worker.fetch(new Request(base+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),env);
 }
 async function login(username='coordinator',password='test-only-coord'){
  const r=await call('/api/login','',{username,password});
  assert.equal(r.status,200);
  const cookie=r.headers.get('Set-Cookie');
  for(const flag of ['HttpOnly','Secure','SameSite=Lax','Path=/','Max-Age=43200'])assert.ok(cookie.includes(flag));
  return cookie.split(';')[0];
 }
 return {call,login,env};
}
test('fresh visits reach login without a browser challenge; cached Basic credentials do not grant access',async()=>{
 const {call}=client();
 const extra={Authorization:'Basic '+btoa('coordinator:test-only-coord')};
 for(const path of ['/','/admin.html','/inbound.html','/recycle.html']){
  const r=await call(path,'',null,extra);
  assert.equal(r.status,303);assert.equal(new URL(r.headers.get('location')).pathname,'/login');
  assert.ok(!r.headers.has('WWW-Authenticate'));
 }
 assert.match(await (await call('/login')).text(),/Staff login/);
 for(const path of ['/api/shipments','/api/session','/api/shipments/abc/documents','/api/inbound','/api/shipments/abc/pod/0']){
  const r=await call(path,'',null,extra);
  assert.equal(r.status,401);assert.ok(!r.headers.has('WWW-Authenticate'));
 }
});
test('coordinator uses existing secret and logout revokes even a copied cookie',async()=>{
 const {call,login}=client(),cookie=await login();
 const identity=await (await call('/api/session',cookie)).json();
 assert.equal(identity.name,'coordinator');assert.equal(identity.admin,false);
 assert.equal((await call('/api/staff-accounts',cookie)).status,403);
 for(const path of ['/','/inbound.html','/recycle.html','/tracker.html'])assert.match(await (await call(path,cookie)).text(),/id="logout"/);
 assert.equal((await call('/api/logout',cookie,{}, {Origin:'https://elsewhere.test'})).status,403);
 assert.equal((await call('/api/shipments',cookie)).status,200);
 const out=await call('/api/logout',cookie,{});
 assert.match(out.headers.get('set-cookie'),/Max-Age=0/);
 assert.equal((await call('/api/shipments',cookie)).status,401);
 assert.equal((await call('/',cookie)).status,303);
});
test('expiry and legacy password changes invalidate sessions',async()=>{
 const {call,login,env}=client();
 const a=await login();
 await env.DB.prepare('UPDATE desk_sessions SET expires=1').run();
 assert.equal((await call('/api/session',a)).status,401);
 const b=await login();
 env.STAFF_USERS=JSON.stringify({coordinator:'different-password'});
 assert.equal((await call('/api/session',b)).status,401);
});
test('administrator password resets and disables invalidate active managed logins',async()=>{
 const {call,login}=client(),admin=await login('admin','test-only-admin');
 assert.match(await (await call('/admin.html',admin)).text(),/id="logout"/);
 async function action(action,password){
  assert.equal((await call('/api/staff-accounts',admin,{action,name:'driver',password})).status,200);
 }
 await action('create','driver-test-1');
 const first=await login('driver','driver-test-1');
 assert.equal((await call('/api/session',first)).status,200);
 await action('reset','driver-test-2');
 assert.equal((await call('/api/session',first)).status,401);
 const second=await login('driver','driver-test-2');
 await action('disable');await action('enable');
 assert.equal((await call('/api/session',second)).status,401);
});
test('wrong password and cross-origin sign-in rejected; repeated failures throttled',async()=>{
 const {call}=client(),data={username:'coordinator',password:'wrong-password'};
 assert.equal((await call('/api/login','',data,{Origin:'https://elsewhere.test'})).status,403);
 for(let i=0;i<31;i++){
  const r=await call('/api/login','',data,{'CF-Connecting-IP':'192.0.2.1'});
  assert.equal(r.status,i<30?401:429);
  assert.ok(!r.headers.has('Set-Cookie'));
 }
});
test('administrator conversion preserves access and retires both old sessions and the legacy fallback',async()=>{
 const {login,call,env}=client(),a=await login('admin','test-only-admin'),b=await login('admin','test-only-admin');
 assert.equal((await (await call('/api/my-account',a)).json()).sessions,2);
 const change={action:'change',current:'test-only-admin',password:'updated-test-only'};
 assert.equal((await call('/api/my-account',a,change)).status,200);
 for(const c of [a,b])assert.equal((await call('/api/session',c)).status,401);
 assert.equal((await call('/api/login','',{username:'admin',password:change.current})).status,401);
 env.STAFF_USERS='{}';
 const c=await login('admin',change.password);
 assert.equal((await call('/api/staff-accounts',c)).status,200);
 assert.equal((await call('/api/staff-accounts',c,{name:'admin',action:'disable'})).status,409);
});
test('self service rejects wrong password, short password and cross-site requests',async()=>{
 const {call,login}=client(),c=await login(),p={action:'change',current:'test-only-coord',password:'new-password'};
 assert.equal((await call('/api/my-account',c,{...p,current:'invalid'})).status,403);
 assert.equal((await call('/api/my-account',c,{...p,password:'short'})).status,400);
 assert.equal((await call('/api/my-account',c,p,{Origin:'https://another.test'})).status,403);
 assert.equal((await call('/api/session',c)).status,200);
});
test('managed staff change and disabling migrated staff never reactivate original login',async()=>{
 const {login,call}=client(),a=await login('admin','test-only-admin'),c=await login();
 const edit=async (cookie,current,password)=>assert.equal((await call('/api/my-account',cookie,{action:'change',current,password})).status,200);
 await edit(c,'test-only-coord','first-change');
 await edit(await login('coordinator','first-change'),'first-change','next-change');
 const other=await login('coordinator','next-change');
 for(const action of ['reset','disable'])assert.equal((await call('/api/staff-accounts',a,{action,name:'coordinator',password:'reset-test'})).status,200);
 assert.equal((await call('/api/session',other)).status,401);
 for(const password of ['test-only-coord','reset-test'])assert.equal((await call('/api/login','',{username:'coordinator',password})).status,401);
});
test('logout all applies only to current user',async()=>{
 const {login,call}=client(),a=await login(),b=await login(),other=await login('admin','test-only-admin');
 assert.equal((await call('/api/my-account',a,{action:'logout-all',name:'admin'})).status,200);
 for(const c of [a,b])assert.equal((await call('/api/session',c)).status,401);
 assert.equal((await call('/api/session',other)).status,200);
});
test('new accounts reject case variants of reserved and managed names',async()=>{
 const {login,call}=client(),a=await login('admin','test-only-admin');
 for(const [name,status] of [['ADMIN',409],['Coordinator',409],['Driver',200],['driver',409]]){
  assert.equal((await call('/api/staff-accounts',a,{action:'create',name,password:'temporary-test'})).status,status);
 }
});
test('account limit spans different sources and expires',async()=>{
 const {call,env}=client();
 for(let i=0;i<31;i++)assert.equal((await call('/api/login','',{username:'coordinator',password:'test-wrong'},{'CF-Connecting-IP':'192.0.2.'+(i+1)})).status,i===30?429:401);
 await env.DB.prepare('UPDATE desk_login_limits SET until_ms=1').run();
 assert.equal((await call('/api/login','',{username:'coordinator',password:'test-only-coord'})).status,200);
});
test('successful login does not clear other failures for the office',async()=>{
 const {call}=client(),attempt=(username,password)=>call('/api/login','',{username,password},{'CF-Connecting-IP':'192.0.2.10'});
 for(let i=0;i<29;i++)assert.equal((await attempt('coordinator','test-wrong')).status,401);
 assert.equal((await attempt('admin','test-only-admin')).status,200);
 assert.equal((await attempt('admin','incorrect')).status,401);
 assert.equal((await attempt('other','incorrect')).status,429);
});
test('Full name usernames support sign-in, password reset, disable and duplicate checks',async()=>{
 const {call,login}=client(),admin=await login('admin','test-only-admin');
 const account=(action,name,password='temporary-test')=>call('/api/staff-accounts',admin,{action,name,password});
 assert.equal((await account('create',' Name  Surname ')).status,200);
 assert.equal((await account('create','name surname')).status,409);
 assert.equal((await account('create','Name Surname','short')).ok,false);
 const c=await login('Name Surname','temporary-test');
 assert.equal((await (await call('/api/my-account',c)).json()).name,'Name Surname');
 assert.ok((await account('reset','Name Surname','updated-test')).ok);
 await login('Name  Surname','updated-test');
 assert.ok((await account('disable','Name Surname')).ok);
 assert.equal((await call('/api/login','',{username:'Name Surname',password:'updated-test'})).status,401);
});
test('Shared contacts are editable by admin only and support removing the final contact',async()=>{
 const {call,login}=client(),a=await login('admin','test-only-admin'),s=await login(),p='/api/automation';
 const rows=[{name:'One Two',email:'first@example.org'}];
 assert.equal((await call(p,s,{rows,revision:0})).status,403);
 assert.ok((await call(p,a,{rows,revision:0})).ok);
 const view=await (await call(p,s)).json();
 assert.deepEqual(view.names,['One Two']);assert.equal(view.rows,undefined);
 assert.equal((await call(p,a,{rows,revision:0})).status,409);
 rows[0].email='new@example.org';
 assert.deepEqual((await (await call(p,a,{rows,revision:1})).json()).rows,rows);
 assert.deepEqual((await (await call(p,a,{rows:[],revision:2,clear:true})).json()).rows,[]);
});
