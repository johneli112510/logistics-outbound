// Test adapter only. Convert existing fixture credentials into a real login before each request.
import worker from '../src/worker.js';
export default {async fetch(request,env){
 const auth=request.headers.get('Authorization')||'';
 if(!auth.startsWith('Basic '))return worker.fetch(request,env);
 const pair=atob(auth.slice(6)),i=pair.indexOf(':'),origin=new URL(request.url).origin;
 const login=await worker.fetch(new Request(origin+'/api/login',{method:'POST',headers:{Origin:origin,'X-Logistics-Request':'1','Content-Type':'application/json'},body:JSON.stringify({username:pair.slice(0,i),password:pair.slice(i+1)})}),env);
 if(!login.ok)return login;
 request.headers.delete('Authorization');
 request.headers.set('Cookie',login.headers.get('Set-Cookie').split(';')[0]);
 return worker.fetch(request,env);
}};
