// Local adapters exercise the actual Worker routes against SQLite and in-memory proof storage.
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
export function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 const files=new Map(),metadata=new Map();
 function prepare(q,params=[]){const stmt=sql.prepare(q);return {bind:(...p)=>prepare(q,p),first:()=>stmt.get(...params),all:()=>({results:stmt.all(...params)}),run:()=>({meta:stmt.run(...params)})}}
 return {DB:{prepare},STAFF_USERS:JSON.stringify({tester:'local-test-only-password-123'}),POD:{async put(k,stream,opts){files.set(k,await new Response(stream).arrayBuffer());metadata.set(k,opts?.customMetadata)},list:({prefix})=>({objects:[...files.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key,customMetadata:metadata.get(key)}))}),get:k=>files.has(k)?{body:files.get(k)}:null,delete:k=>Array.isArray(k)?k.forEach(id=>files.delete(id)):files.delete(k)},ASSETS:{async fetch(r){let path=new URL(r.url).pathname;if(path==='/')path='/index.html';if(path==='/login')path='/login.html';const mime={html:'text/html',js:'text/javascript',css:'text/css',csv:'text/csv'};try{return new Response(await readFile(new URL('../public'+path,import.meta.url)),{headers:{'Content-Type':mime[path.split('.').pop()]||'text/plain'}})}catch{return new Response('Missing',{status:404})}}}}
}
