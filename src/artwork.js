import {check} from './model.js';
export const artworkFields=['letterheadImage','stampImage','signatureImage'];
const valid=/^artwork\/(letterheadImage|logoImage|footerImage|stampImage|signatureImage)\/[a-f0-9-]{36}\.(png|jpg)$/;
export async function artwork(req,bucket,key){
 const url=new URL(req.url);
 if(key){
  check(valid.test(key),'Artwork unavailable',404);
  const item=await bucket.get(key);check(item,'Artwork unavailable',404);
  return new Response(item.body,{headers:{'Content-Type':key.endsWith('.png')?'image/png':'image/jpeg'}})
 }
 if(req.method==='GET'){
  const entries=[];let cursor;
  do{
   const page=await bucket.list({prefix:'artwork/',cursor,include:['customMetadata']});
   entries.push(...page.objects.filter(o=>valid.test(o.key)).map(o=>({key:o.key,kind:o.key.split('/')[1],name:o.customMetadata?.name||o.key})));
   cursor=page.truncated?page.cursor:undefined;
  }while(cursor);
  return Response.json(entries)
 }
 check(req.method==='POST','Unsupported method',405);
 const kind=url.searchParams.get('kind'),name=url.searchParams.get('name')?.trim();
 check(artworkFields.includes(kind)&&name&&name.length<=100,'Select an artwork type and enter a name');
 const limit=(kind==='letterheadImage'?8:1)*1048576;
 check(Number(req.headers.get('Content-Length')||0)<=limit,'Artwork exceeds the upload size limit',413);
 const reader=req.body?.getReader();check(reader,'Select an image');
 const chunks=[];let length=0;
 for(;;){
  const {value,done}=await reader.read();if(done)break;
  length+=value.length;if(length>limit){await reader.cancel();check(false,'Artwork exceeds the upload size limit',413)}
  chunks.push(value)
 }
 const bytes=new Uint8Array(length);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
 check(bytes.length>8&&bytes.length<=limit,'Artwork exceeds the upload size limit',413);
 const sig=Array.from(bytes.slice(0,8),b=>b.toString(16).padStart(2,'0')).join('');
 const ext=sig==='89504e470d0a1a0a'?'png':sig.startsWith('ffd8ff')?'jpg':'';
 check(ext,'Upload a PNG or JPEG');
 const id='artwork/'+kind+'/'+crypto.randomUUID()+'.'+ext;
 await bucket.put(id,bytes,{customMetadata:{name}});
 return Response.json({key:id,kind,name},{status:201})
}
export function artworkURL(key){return valid.test(key)?'/api/shipments/'+key:''}
