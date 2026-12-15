import {dashboard} from './dashboard.js';
import {health} from './health.js';
import {backup,recovery} from './recovery.js';
import {ensureLinks,unlinked} from './link-guards.js';
import {ensureRegister,freeNumbers,numberArgs,pinnedScopes,pinArgs,hydrate} from './integrity.js';
import {attachments} from './attachments.js';
import {customs,reminders} from './customs.js';
import {branchDraft,projectGuard,guardArgs} from './projects.js';
import {providers} from './providers.js';
// Develop by eligioardales.app
import {readIssued,archiveDownload} from '../public/issued-v1.js';
import {recycle} from './recycle.js';
import {login,logout,currentSession,myAccount} from './session.js';
import {staffAccounts} from './staff.js';
import {reportPage} from './reports.js';
import {tracker} from './tracker.js';
import {notify,automation} from './notifications.js';
import {inbound} from './inbound.js';
import {printRegister} from './print-register.js';
import {pdfResource} from './pdf-resources.js';
import {artwork} from './artwork.js';
import {numbers,catalog,edited,protectBalance,insert,nextDelivery,archive} from './orders.js';
import {check,draft,dispatch,updateTruck} from './model.js';
const json=(v,status=200)=>Response.json(v,{status});
async function formJSON(req,optional=false){
  const body=await req.text();
  check(body.length<=450000,'Shipment too large',413);
  // A Worker can receive a readable stream even when a POST has zero bytes.
  if(optional&&!body.trim())return {};
  let value;
  try{value=JSON.parse(body)}catch{check(false,'Invalid JSON')}
  if(optional)check(value&&typeof value==='object'&&!Array.isArray(value),'Expected a JSON object for this action');
  return value;
}
async function route(req,env,ctx){
  const url=new URL(req.url),p=url.pathname,method=req.method;
  if(method!=='GET'&&method!=='HEAD')check(req.headers.get('Origin')===url.origin&&req.headers.get('X-Logistics-Request')==='1','Invalid request origin',403);
  if(p==='/api/login'&&method==='POST')return login(req,env,formJSON);
  if(p==='/api/logout'&&method==='POST')return logout(req,env);
  if(method==='GET'&&['/login.css','/login.js'].includes(p))return env.ASSETS.fetch(req);
  const session=await currentSession(req,env);
  if(p==='/login'||p==='/login.html'){
    if(session)return Response.redirect(url.origin+'/',303);
    if(p==='/login.html')return Response.redirect(url.origin+'/login',303);
    return env.ASSETS.fetch(req);
  }
  if(!session){
    if(method==='GET'&&(!p.startsWith('/api/')&&!p.startsWith('/pdf-resources/'))){
      const target=new URL('/login',url.origin);
      if(p!=='/')target.searchParams.set('next',p+url.search);
      return Response.redirect(target.href,303);
    }
    return json({error:'Please log in to Logistics Desk.'},401);
  }
  if(p==='/api/session'&&method==='GET')return json({...session,remaining:session.expires-Date.now()});
  const {name:actor,admin}=session;
  if(p==='/api/dashboard'){check(method==='GET','Read only',405);return dashboard(env.DB,url)}
  if(p==='/api/health'){check(admin,'Administrator required',403);check(method==='GET','Read only',405);return health(env)}
  if(p==='/api/recovery'){check(admin,'Administrator required',403);return recovery(req,env,formJSON,actor)}
  if(p==='/api/my-account')return myAccount(req,env,session,formJSON);
  if(p==='/admin'||p==='/admin.html'||p==='/admin.js'||p==='/api/staff-accounts'){
    check(admin,'Staff administrator access required',403);
    if(p==='/api/staff-accounts')return staffAccounts(req,env,formJSON);
  }
  if(method==='GET'&&p.startsWith('/pdf-resources/'))return pdfResource(req,env.ASSETS,p.slice('/pdf-resources/'.length));
  if(!p.startsWith('/api/'))return env.ASSETS.fetch(req);
  const db=env.DB;
  const artworkPath='/api/shipments/artwork';
  if(p===artworkPath){check(env.POD,'The Worker is missing its POD bucket binding.',503);return artwork(req,env.POD)}
  if(p.startsWith(artworkPath+'/')&&method==='GET')return artwork(req,env.POD,p.slice('/api/shipments/'.length));

  check(db,'The Worker is missing its DB database binding.',503);
  if(p==='/api/automation')return automation(req,env,admin,actor,formJSON);
  if(p.startsWith('/api/reports/')&&method==='GET')return reportPage(db,p.slice('/api/reports/'.length),url.searchParams.get('after')||'');
  if(p==='/api/inbound/tracker')return tracker(req,db,formJSON);
  if(p.startsWith('/api/recycle/'))return recycle(req,env,admin);
  if(p==='/api/customs'||p.startsWith('/api/customs/'))return customs(req,env,actor,admin,formJSON,ctx);
  if(p==='/api/providers'||p.startsWith('/api/providers/'))return providers(req,env,actor,admin,formJSON);
  if(p==='/api/inbound'||p.startsWith('/api/inbound/'))return inbound(req,db,actor,formJSON,event=>notify(env,ctx,event));
  if(p==='/api/shipments/choices'&&method==='GET')return json(await catalog(db));
  if(p==='/api/shipments'&&method==='GET'){
    const rows=await db.prepare("SELECT id,json_extract(body,'$.parentId') parentId,json_extract(body,'$.branchOf') branchOf,json_extract(body,'$.branchRef') branchRef,json_extract(body,'$.branchType') branchType,json_extract(body,'$.projectCode') projectCode,json_extract(body,'$.destination') destination,json_extract(body,'$.consignee') consignee,json_extract(body,'$.kind') kind,json_array_length(body,'$.trucks') truckCount,json_extract(body,'$.createdBy') AS createdBy,json_extract(body,'$.orderNo') AS orderNo,coalesce(json_extract(body,'$.delivery'),1) AS delivery,json_extract(body,'$.dispatch') AS dispatch,json_extract(body,'$.invoiceNo') AS invoiceNo,revision,updated,json_extract(body,'$.project') AS project,json_extract(body,'$.stage') AS stage FROM shipments WHERE json_extract(body,'$.deleted') IS NULL ORDER BY updated DESC").all();return Response.json(rows.results,{headers:{'X-Logistics-User':encodeURIComponent(actor)}})
  }
  const now=new Date().toISOString();
  if(p==='/api/shipments'&&method==='POST'){
    const body={...draft(await formJSON(req),null,true),createdBy:actor,id:crypto.randomUUID(),stage:'Draft',events:[]};
    check(!body.orderNo.startsWith('@delivery/'),'Reserved order number prefix');
    body.delivery=1;check(await insert(db,body,body.orderNo||'@delivery/draft/'+body.id,now),'Order, project or document number already exists. Open the existing project to add deliveries.',409);
    return json({...body,revision:1},201)
  }
  const files=p.match(/^\/api\/shipments\/([a-f0-9-]+)\/files\/(project|delivery)(?:\/([a-f0-9-]+)(?:\/(archive|restore))?)?$/);
  if(files){
    const live=await db.prepare("SELECT id FROM shipments WHERE id=? AND json_extract(body,'$.deleted') IS NULL").bind(files[1]).first();
    check(live,'Delivery unavailable',404);
    return attachments(req,env,actor,...files.slice(1));
  }
  const m=p.match(/^\/api\/shipments\/([a-f0-9-]+)(?:\/(events|pod)\/(\d+)|\/(return-to-draft|dispatch|next|branch|issue|documents|print-register))?$/);
  check(m,'Unknown endpoint',404);const row=await db.prepare('SELECT * FROM shipments WHERE id=?').bind(m[1]).first();check(row,'Shipment missing',404);
  let s=JSON.parse(row.body);const op=m[2]||m[4],idx=Number(m[3]);
  check(!s.deleted,'Document deleted',404);
  hydrate(s);
  if(op==='print-register'&&['GET','POST'].includes(method)){
    if(method==='POST')check(Number(req.headers.get('If-Match'))===row.revision,'Reload this shipment before printing.',409);
    return printRegister(db,s,method,method==='POST'?await formJSON(req):null,url.searchParams.get('sequence'),url.searchParams.get('scope'),row.revision);
  }
  if(method==='GET'&&op==='documents'){
    check(s.snapshot,'No issued copy for this delivery',404);
    const file=await env.POD.get(s.snapshot);check(file,'Issued copy unavailable',503);
    if(s.snapshot.endsWith('.v1.bin')){
      if(url.searchParams.get('compact')==='1')return new Response(file.body,{headers:{'Content-Type':'application/octet-stream'}});
      return archiveDownload(readIssued(await new Response(file.body).arrayBuffer()));
    }
    return new Response(file.body,{headers:{'Content-Type':'application/json'}})
  }
  if(op==='next'&&method==='POST')return json(await nextDelivery(db,s,now,actor,row.revision));
  if(method==='GET'&&op==='pod'){const pod=s.trucks[idx]?.pod;check(pod,'Proof missing',404);const f=await env.POD.get(pod.key);check(f,'Proof missing',404);return new Response(f.body,{headers:{'Content-Type':pod.type,'Content-Disposition':'attachment; filename="delivery-proof.'+pod.ext+'"'}})}
  if(!op&&method==='GET')return json({...s,revision:row.revision});
  check(Number(req.headers.get('If-Match'))===row.revision,'Another change was saved. Reload this shipment.',409);
  if(op==='branch'&&method==='POST'){
    const child=branchDraft(s,await formJSON(req),actor);
    check(await insert(db,child,'@delivery/branch/'+child.id,now,row.revision),'Reference already used or project changed. Refresh and check the project.',409);
    return json({...child,revision:1},201);
  }
  const previous=s;
  if(!op&&method==='DELETE'){
    await ensureLinks(db);
    const record={...s,deleted:{actor,at:now,orderKey:row.order_no}};
    const result=await db.prepare('UPDATE shipments SET order_no=?,body=?,updated=?,revision=revision+1 WHERE id=? AND revision=? AND NOT EXISTS(SELECT 1 FROM shipments WHERE order_no=? OR (json_extract(body,\'$.branchOf\')=? AND json_extract(body,\'$.deleted\') IS NULL)) AND '+unlinked('outbound'))
      .bind('@delivery/deleted/'+s.id,JSON.stringify(record),now,s.id,row.revision,'@delivery/'+s.id,s.id,s.id,s.id).run();
    check(result.meta.changes,'Reload the document. Move linked quotations, customs cases, dependent deliveries and sub-projects to the Recycle Bin first.',409);
    return json({deleted:true});
  }
  if(s.stage==='Draft'&&method==='POST'&&['issue','dispatch'].includes(op))draft(s,s);
  let pending=null;const oldSnapshot=s.snapshot;
  const action=method==='POST'&&['issue','dispatch'].includes(op)?await formJSON(req,true):{};
  const group=s.stage==='Draft'?action.group:undefined;
  if(!op&&method==='PUT'){check(s.stage==='Draft','Dispatch has locked this shipment',409);s=edited(s,await formJSON(req));await protectBalance(db,previous,s)}
  else if(op==='return-to-draft'&&method==='POST'){
    check(s.stage==='Issued','Only issued deliveries that have not been dispatched can return to draft.',409);
    // Keep the old file for audit, but remove it from current printing and force a fresh issue.
    s.events.push({at:now,actor,status:'Returned to draft',note:[s.invoiceNo,s.packingNo].filter(Boolean).join(' / '),
      supersededSnapshot:s.snapshot||null,previousIssueTime:s.issuedAt||null});
    s.snapshot=null;
    s.issuedAt=null;
    s.stage='Draft';
  }
  else if(op==='issue'&&method==='POST'){
    check(s.stage==='Draft','Delivery already issued',409);numbers(s);s.issued ||= s.dispatch||now.slice(0,10);await archive(s,env,now,group);s.stage='Issued';s.events.push({at:now,actor,status:'Documents issued',note:s.invoiceNo+' / '+s.packingNo})
  }
  else if(op==='dispatch'&&method==='POST'){
    if(s.stage==='Issued'&&Object.keys(action).length){
      const ops=action;
      check(Array.isArray(ops.trucks)&&ops.trucks.length===s.trucks.length&&ops.trucks.every(t=>t&&typeof t==="object"&&!Array.isArray(t)),'Truck list has changed');
      const changed=draft({...s,dispatch:ops.dispatch,trucks:s.trucks.map((t,i)=>({...t,driver:ops.trucks[i].driver,phone:ops.trucks[i].phone,type:ops.trucks[i].type}))},s);
      s.dispatch=changed.dispatch;
      changed.trucks.forEach((t,i)=>{for(const key of ['driver','phone','type'])s.trucks[i][key]=t[key]})
    }
    if(s.stage==='Issued')draft(s,s);
    dispatch(s);numbers(s);s.issued ||= s.dispatch||now.slice(0,10);await archive(s,env,now,group);s.events.push({at:now,actor,status:'Dispatched',note:'Delivery dispatched'})}
  else if(op==='events'&&method==='POST'){
    const form=await req.formData(),file=form.get('proof');let pod=null;
    if(file&&file.size){check(file.size<=8*1024*1024,'Maximum proof size is 8 MiB',413);const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());const sig=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      const ext=sig.startsWith('255044462d')?'pdf':sig.startsWith('89504e470d0a1a0a')?'png':sig.startsWith('ffd8ff')?'jpg':'';
      check(ext,'Use a PDF, JPEG or PNG proof');pod={key:s.id+'/'+crypto.randomUUID(),ext,type:{pdf:'application/pdf',jpg:'image/jpeg',png:'image/png'}[ext]};pending={file,pod}}
    updateTruck(s,idx,form.get('status'),form.get('note')||'',pod,actor)
  }else check(false,'Unsupported operation',405);
  await ensureRegister(db);
  if(pending)await env.POD.put(pending.pod.key,pending.file.stream());
  const storageKey=(s.parentId||s.branchOf)?row.order_no:s.orderNo||'@delivery/draft/'+s.id;
  const rename=!s.parentId&&!s.branchOf&&(previous.orderNo!==s.orderNo||previous.projectCode!==s.projectCode);
  // Returning for correction and adding proof do not claim a new number.
  const validateNumbers=op!=='return-to-draft'&&op!=='events';
  const registrationGuard=validateNumbers?freeNumbers+' AND '+pinnedScopes:'1';
  const registrationArgs=validateNumbers?[...numberArgs(s),...pinArgs(previous,s)]:[];
  const res=await db.prepare('UPDATE shipments SET order_no=?,revision=revision+1,updated=?,body=? WHERE id=? AND revision=? AND NOT EXISTS(SELECT 1 FROM shipments WHERE order_no=? AND id<>?) AND '+registrationGuard+' AND '+projectGuard+" AND NOT EXISTS(SELECT 1 FROM shipments linked WHERE json_extract(linked.body,'$.branchOf')=?)")
   .bind(storageKey,now,JSON.stringify(s),s.id,row.revision,storageKey,s.id,...registrationArgs,...guardArgs(s,previous),rename?s.id:null).run();
  if(!res.meta.changes){
    if(pending)await env.POD.delete(pending.pod.key);
    if(s.snapshot&&s.snapshot!==oldSnapshot)await env.POD.delete(s.snapshot);
    check(false,'Check duplicate project, order or document numbers. Keep registered trucks in their original positions and linked project references unchanged. Reload to check changes.',409)
  }
  if(method==='PUT'&&previous.dispatch!==s.dispatch&&s.dispatch){
    notify(env,ctx,{id:'outbound-'+s.id+'-'+(row.revision+1),people:[s.manager],subject:'Outbound '+s.orderNo+' · Dispatch date changed',text:[s.project,s.orderNo,'Dispatch '+s.dispatch.split('-').reverse().join('/')].join('\n')});
  }
  if(['issue','dispatch','events','return-to-draft'].includes(op)){
    const status=s.events.at(-1).status;
    notify(env,ctx,{id:'outbound-'+s.id+'-'+(row.revision+1),people:[s.manager],
     subject:'Outbound '+s.orderNo+' · '+status,text:'Order '+s.orderNo+'\nProject '+s.project+'\nStatus: '+status});
  }
  return json({...s,revision:row.revision+1})
}
export default {async scheduled(event,env,ctx){if(env.DAILY_BACKUP==='enabled')ctx.waitUntil(backup(env,'Scheduled').then(info=>console.log('Backup complete',info.id)));await reminders(env,ctx);console.log('Customs reminder scan',env.CUSTOMS_EMAIL==='enabled'?'finished':'disabled')},async fetch(req,env,ctx){
 let res;try{res=await route(req,env,ctx)}catch(e){const path=new URL(req.url).pathname;
 if(!e.status)console.error('Logistics request failed',req.method,path,e.name,e.message);
 const message=path==='/api/shipments'&&req.method==='GET'?'Shipment list unavailable. Check the DB binding and the shipments table.':
 path==='/api/shipments/choices'?'Saved choices could not be read from the database.':
 path==='/api/shipments/artwork'?'The artwork bucket request failed. Check the POD binding.':'Service unavailable. Check Worker logs.';
 res=json({error:e.status?e.message:message},e.status||500)}
 const out=new Response(res.body,res);out.headers.set('Cache-Control','private, no-store');out.headers.set('X-Content-Type-Options','nosniff');out.headers.set('Referrer-Policy','same-origin');out.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; font-src 'self' data: blob:; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");return out
}};
