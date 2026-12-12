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
