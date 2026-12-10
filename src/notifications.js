// The company relay accepts a JSON message and deduplicates using the idempotency key.
export function notify(env,ctx,event){
 if(!env.MAIL_RELAY_URL||!env.MAIL_RELAY_TOKEN||!env.MAIL_FROM||!env.MAIL_PERSONNEL)return;
 const send=async()=>{
  const directory=Object.fromEntries(Object.entries(JSON.parse(env.MAIL_PERSONNEL)).map(([name,address])=>[name.trim().toLowerCase(),address]));
  const to=[...new Set(event.people.map(name=>directory[name?.trim().toLowerCase()]).filter(Boolean).map(address=>address.trim().toLowerCase()))];
  if(!to.length)return;
  const relay=new URL(env.MAIL_RELAY_URL);
  if(relay.protocol!=='https:')throw Error('Mail relay requires HTTPS');
  const response=await fetch(relay,{method:'POST',redirect:'error',headers:{
   Authorization:'Bearer '+env.MAIL_RELAY_TOKEN,'Content-Type':'application/json','Idempotency-Key':event.id
  },body:JSON.stringify({from:env.MAIL_FROM,to,subject:event.subject,text:event.text})});
  if(!response.ok)throw Error('Relay returned '+response.status);
 };
 ctx?.waitUntil(send().catch(error=>console.error('Logistics notification failed',event.id,error.message)));
}
