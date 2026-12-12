import {minor,formatMoney} from './currency.js';
import {arabic,mirror,translate} from './arabic.js';
import {invoiceItems,amountWords} from './delivery.js';
import {physicalParts,packingBlocks,packageKey,packageSummary,packageLabel,hasPackages} from './packing.js';
const defaultLetterhead='/smme-letterhead.png';
function background(s){return picture(imageFor(s,'letterheadImage')||defaultLetterhead,0,0,width,height).replace('preserveAspectRatio="none"','preserveAspectRatio="xMidYMid meet"')}

const width=595.28,height=841.89;
const xml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));

const date=v=>v?String(v).split('-').reverse().join('/'):'';
const line=(x,y,x2,y2)=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="black" stroke-width=".55"/>';
const box=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="black" stroke-width=".55"/>';
const text=(x,y,value,size=8,bold=false,align='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+(bold?'bold':'normal')+'" text-anchor="'+align+'">'+xml(value)+'</text>';
const picture=(url,x,y,w,h)=>'<image x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="none" href="'+url+'" xlink:href="'+url+'"/>';
let context,art;
export function readyArtwork(){
 return art??=Promise.all([defaultLetterhead].map(src=>{const im=new Image();im.src=src;return im.decode()}))
}
function measure(v,size,bold){
 if(typeof document==='undefined')return Array.from(v).reduce((n,c)=>n+(/[il., ]/.test(c)?.28:/[WM]/.test(c)?.91:.57),0)*size;
 context??=document.createElement('canvas').getContext('2d');
 context.font=(bold?'bold ':'')+size+'px Arial';return context.measureText(v).width
}
function wrap(value,max,size=8,bold=false){
 const out=[];
 for(const paragraph of String(value??'').split(/\r?\n/)){
  let current='';
  for(const word of paragraph.trim().split(/\s+/)){
   if(current&&measure(current+' '+word,size,bold)>max){out.push(current);current=''}
   if(current)current+=' ';
   for(const c of word){if(current&&measure(current+c,size,bold)>max){out.push(current);current=''}current+=c}
  }
  out.push(current)
 }
 return out
}
const block=(x,y,lines,size=8,bold=false,step=10)=>lines.map((v,i)=>text(x,y+i*step,v,size,bold)).join('');
function palletGroups(s){
 return s.trucks.flatMap(t=>{
  const groups=new Map();
  for(const a of t.loads.flatMap(physicalParts)){const key=packageKey(a);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(a)}
  return [...groups.values()]
 })
}
function kg(rows,k){
 const values=rows.map(a=>a[k]).filter(v=>v!=null&&String(v).trim()!=='');
 if(!values.length||values.some(v=>!/^\d+(?:\.\d+)?$/.test(String(v).trim())))return '';
 return String(Math.round(values.reduce((n,v)=>n+Number(v),0)*1000)/1000)
}
function details(s,invoice,groups){
 const loads=groups.flat(),count=groups.filter(g=>g[0].pallet).length;
 const items=invoiceItems(s),totals=items.map(l=>l.amount);
 const subtotal=totals.reduce((a,b)=>a+b,0),hasVAT=s.vatRate!=null&&s.vatRate!=='',vat=Math.round(subtotal*Number(s.vatRate||0)/100);
 return {items,count,packages:hasPackages(s.trucks),summary:packageSummary(s.trucks,s.printArabic),net:kg(loads,'netKg'),gross:kg(loads,'grossKg'),totals,subtotal,hasVAT,vat,total:subtotal+vat,
  title:(invoice?'Commercial Invoice No. ':'Packing List No. ')+(invoice?s.invoiceNo||'CI-'+s.orderNo:s.packingNo||'PL-'+s.orderNo)}
}
// Keep the creator outside the editable title group so reprints preserve attribution.
function creatorLine(s,rtl,x,y){
 if(!s.createdBy)return '';
 const value=(rtl?'أنشأه: ':'Created by: ')+s.createdBy;
 const size=Math.min(8,8*455/measure(value,8,false));
 return text(rtl?width-x:x,y,value,size,false,rtl?'end':'start');
}
function heading(s,d,invoice,continued){
 const money=n=>formatMoney(n,s.currency);
 let html='';
 let y=invoice?102:85;
 if(!continued){
  const left=wrap([s.consignee,s.contact].filter(Boolean).join('\n'),253,9,true);
  const right=wrap(s.shipper||'Store Makers Interiors LLC\nDubai, United Arab Emirates\nTRN No. 100000327500003',196,9);
  html+=text(71,y,'Consignee:',9,true)+text(340,y,'Shipper:',9,true)+block(71,y+10,left,9,true)+block(340,y+12,right,9,false,12);
  y=Math.max(invoice?177:158,y+Math.max(left.length*10,right.length*12)+28)
 }
 const title=wrap(s.printArabic?translate(d.title):d.title,247,11,true);
 html+='<g data-manual-title="1">'+block(71,y,title,11,true,13)+'</g>'+text(322,y,'Dubai, at '+date(s.issued||s.dispatch),10,true)+'@@PAGE@@';
 const pageY=y;y+=13*(title.length-1)+4;html+=line(71,y,535,y);y+=11;
 if(continued)return {html,y:y+5,pageY};
 const pair=(label,v,rightLabel,rightVal)=>{
  const a=wrap(v,rightLabel?202:387),b=rightLabel?wrap(rightVal,138):[];
  html+=text(71,y,label)+block(142,y,a)+ (rightLabel?text(353,y,rightLabel)+block(389,y,b):'');
  y+=12+10*(Math.max(a.length,b.length)-1)
 };
 pair('LPO:',invoice?s.invoiceLPO||s.po:s.po,'Client:',s.clientNo);pair('Date:',date(s.orderDate),'Project:',s.orderNo);
 pair('Project:',[s.projectCode,s.project].filter(Boolean).join(' '));pair('Invoice to:',s.customer);
 pair('Delivery Address:',s.destination);pair('Delivery terms:',s.terms);pair('Goods/Services:',s.goods);
 if(invoice){y+=15;html+=text(71,y,'Invoice amount in '+s.currency+':',10,true)+text(319,y,money(d.total),12,true);y+=4}
 else y+=4;
 html+=line(71,y,535,y);
 y+=invoice?22:14;
 if(invoice){
  const payment=String(s.payment??'').trim();
  const reverseCharge=String(s.reverseCharge??'').trim();
  if(payment||reverseCharge){
   y-=10;
   if(payment)pair('Payment Terms:',payment);
   if(reverseCharge){
    const wording=wrap(reverseCharge,459,9);
    html+=block(71,y,wording,9);
    y+=10*wording.length;
   }
   y+=6;
  }
 }
 const declaration=wrap(s.originText,459,9);html+=block(71,y,declaration,9);y+=12+10*(declaration.length-1);
 html+=text(71,y,'Gross weight: '+(d.gross?d.gross+' kg':''),9)+text(298,y,'Net weight: '+(d.net?d.net+' kg':''),9);y+=12;
 const pieces=wrap('number/type of packing pieces: '+(s.pieces||(d.packages?d.summary:d.count?d.count+' pallets':'')),219,9);
 const hs=wrap('HS Code: '+(s.summaryHS||''),228,9);
 html+=block(71,y,pieces,9)+block(298,y,hs,9);y+=(invoice?11:6)+10*(Math.max(pieces.length,hs.length)-1);
 return {html,y,pageY}
}
function cells(values,widths,header=false){
 const lines=values.map((v,i)=>wrap(v,widths[i]-4,8,header));
 return {lines,h:Math.max(header?22:14,Math.max(...lines.map(a=>a.length))*9+4)}
}
function drawRow(x,y,widths,row,header,merges){
 let html='';
 for(let i=0;i<widths.length;i++){
  const w=widths[i],merged=merges?.[i];
  if(merged!==0){
   const h=merged||row.h,values=row.lines[i],start=y+(h-values.length*9)/2+7;
   html+=box(x,y,w,h);
   const align=!header&&i===3?'start':!header&&widths.length===8&&i>=6?'end':'middle';
   const position=align==='start'?x+3:align==='end'?x+w-3:x+w/2;
   for(let j=0;j<values.length;j++) html+=text(position,start+j*9,values[j],8,header,align)
  }
  x+=w
 }
 return html
}
function imageFor(s,key){const v=s[key];return /^artwork\/(letterheadImage|stampImage|signatureImage)\/[a-f0-9-]{36}\.(png|jpg)$/.test(v)?'/api/shipments/'+v:''}
// Place artwork in page coordinates, outside any text or header scaling.
const markWidth=55*width/210,markHeight=30*height/297;
function printMarks(s,centers,top){
 return ['stampImage','signatureImage'].map((key,i)=>{
  const src=imageFor(s,key);
  const scale=key==='signatureImage' ? 0.85 : 1;
  const w=markWidth*scale,h=markHeight*scale;
  return src?picture(src,centers[i]-w/2,top+(markHeight-h)/2,w,h).replace('preserveAspectRatio="none"','preserveAspectRatio="xMidYMid meet"'):'';
 }).join('');
}
export function companyForm(s,invoice,lang='en'){
 const money=n=>formatMoney(n,s.currency);
 const rtl=lang==='ar';if(rtl)s={...arabic(s),printArabic:true};
 const groups=palletGroups(s),d=details(s,invoice,groups),x=invoice?74:71;
 const widths=invoice?[26,69,54,106,35,30,71,71]:[26,69,42,77,24,29,34,40,72,30,30];
 const full=widths.reduce((a,b)=>a+b,0),headers=['Ref.','HS Code','Country of Origin','Description','Qty','UOM',...(invoice?['Unit Price\n('+s.currency+')','Total Price\n('+s.currency+')']:['Dwg No.',d.packages?'Package':'Pallet No.','Dimension (mm)','Net (kgs)','Gross (kgs)'])];
 const head=cells(rtl?headers.map(h=>h.split('\n').map(translate).join('\n')):headers,widths,true),pages=[];
 let body,y,pageY;
 function start(){
  const h=heading(s,d,invoice,pages.length>0);body=h.html;pageY=h.pageY;y=h.y;
  body+=drawRow(x,y,widths,head,true);y+=head.h
 }
 function finish(){pages.push({body,pageY})}
 function ensure(h){if(y+h>745){finish();start()}}
 start();
 if(invoice){
  d.items.forEach((l,i)=>{
   const row=cells([l.ref,l.hs,l.origin,l.description+(l.sample?(l.foc?' (FOC sample)':' (sample)'):'')+(l.sample&&l.declared!==''&&l.declared!=null?' · Declared unit value '+s.currency+' '+money(minor(l.declared,s.currency)):''),l.qty,l.uom,money(l.foc?0:minor(l.price,s.currency)),money(d.totals[i])],widths);
   ensure(row.h);body+=drawRow(x,y,widths,row,false);y+=row.h
  })
 }else{
  for(const truck of s.trucks)for(const group of packingBlocks(truck)){
   const parts=group.rows.map(entry=>entry.part);
   const shared=[d.packages?packageLabel(parts[0],rtl):parts[0].pallet,[...new Set(parts.map(p=>p.dimensions).filter(Boolean))].join(' / '),kg(parts,'netKg'),kg(parts,'grossKg')];
   const rows=group.rows.map(({load,part,continuation})=>{
    const l=s.lines[load.line];
    const pack=group.multipart?[d.packages?packageLabel(part,rtl):part.pallet,part.dimensions,part.netKg,part.grossKg]:shared;
    return cells([l.ref,l.hs,l.origin,part.partDescription||l.description,continuation?'':load.qty,continuation?'':load.packUom||(l.partCount?'Part':l.uom),part.drawing,...pack],widths)
   });
   const columns=group.multipart?[4,5]:[7,8,9,10];
   const groupHeight=rows.reduce((sum,row)=>sum+row.h,0);
   if(group.multipart && groupHeight<400)ensure(groupHeight);
   for(let i=0;i<rows.length;){
    ensure(rows[i].h);let end=i+1,h=rows[i].h;
    while(end<rows.length&&y+h+rows[end].h<=745){h+=rows[end].h;end++}
    for(let j=i;j<end;j++){
     const merges={};
     for(const k of columns){
      merges[k]=j===i?h:0;
      if(group.multipart&&i>0)rows[j].lines[k]=[k===4?'cont.':''];
     }
     body+=drawRow(x,y,widths,rows[j],false,merges);y+=rows[j].h
    }
    i=end
   }
  }
 }
 const spelled=invoice?wrap('Amount in words: '+(rtl&&s.wordsAr?s.wordsAr:amountWords(d.total,s.currency)),full-10,8,true):[];
 const signH=markHeight/.92+22;
 ensure(invoice?signH+108+10*spelled.length:signH+40);
 if(invoice){
  const sums=[['Sub Total Amount:',money(d.subtotal)],[d.hasVAT?'VAT '+s.vatRate+'%:':'VAT:',d.hasVAT?money(d.vat):''],['Total Amount in '+s.currency+':',money(d.total)]];
  for(const [label,v] of sums){body+=box(x,y,full-71,14)+box(x+full-71,y,71,14)+text(x+5,y+10,label,8,true)+text(x+full-4,y+10,v,8,true,'end');y+=14}
  body+=block(x+5,y+12,spelled,8,true);y+=14+10*(spelled.length-1);
 }else{
  const w=[widths.slice(0,8).reduce((a,b)=>a+b,0),...widths.slice(8)];
  const total=cells([d.packages?d.summary:'',d.packages?'':d.count+' Pallets',d.net,d.gross],w);ensure(total.h+signH+22);body+=drawRow(x,y,w,total,true);y+=total.h
 }
 y+=invoice?46:22;
 body+=box(x,y,full/2,signH)+box(x+full/2,y,full/2,signH)+text(x+5,y+10,'COMPANY STAMP:',9,true)+text(x+full/2+5,y+10,'SIGNATURE:',9,true);
 const centers=[x+full/4,x+3*full/4].map(center=>rtl?width-center:center);
 const marks=printMarks(s,centers,47+.92*(y+16));
 finish();
 return pages.map((p,i)=>'<svg class="company-sheet" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="210mm" height="297mm" viewBox="0 0 '+width+' '+height+'" font-family="Arial, sans-serif">'+background(s)+'<g transform="translate(0 47) scale(1 .92)">'+((rtl?mirror:body=>body)(p.body.replace('@@PAGE@@',text(460,p.pageY,'Page '+(i+1)+'/'+pages.length,10,true))))+creatorLine(s,rtl,71,70)+(s.stage==='Draft'?text(71,55,'DRAFT PREVIEW',12,true):'')+'</g>'+(i===pages.length-1?marks:'')+'</svg>').join('')
}
export function receipt(s,lang='en'){
 if(s.consolidated)return receiptForTruck(s,lang,null);
 return (s.trucks.length?s.trucks:[null]).map(truck=>receiptForTruck(s,lang,truck)).join('')
}
function receiptForTruck(s,lang,truck){
 if(truck)s={...s,trucks:[truck],transportMode:truck.transportMode||s.transportMode,clearingFrom:truck.clearingFrom||s.clearingFrom,clearingTo:truck.clearingTo||s.clearingTo,pieces:s.trucks.length===1?s.pieces:''};
 const rtl=lang==='ar';if(rtl)s=arabic(s);
 const d=details(s,false,palletGroups(s));
 const label=(en,ar)=>rtl?ar:en;
 let body='';
 const letterhead='<g data-manual-title="1">'+text(55,57,label('DELIVERY RECEIPT','إيصال التسليم')+(s.receiptNo?' '+s.receiptNo:''),14,true)+'</g>';
 const fields=[
  [label('Consignee','المرسل إليه'),s.consignee],[label('Shipper / Exporter','الشاحن / المصدر'),s.shipper],
  [label('Delivery Address','عنوان التسليم'),s.destination],[label('Mode of Transport','وسيلة النقل'),s.transportMode],
  [label('Invoice No.','رقم الفاتورة'),s.invoiceNo],[label('Project No./Name','رقم / اسم المشروع'),[s.projectCode,s.project].filter(Boolean).join(' ')],
  [label('Date','التاريخ'),date(s.issued||s.dispatch)],[label('Contact','بيانات الاتصال'),s.contact],
  [label('UAE Clearing Agent','وكيل التخليص في الإمارات'),s.clearingFrom],[label('Destination Clearing Agent','وكيل التخليص في الوجهة'),s.clearingTo],
  [label('Truck No.','رقم الشاحنة'),s.trucks.map(t=>t.plate).join(', ')]
 ];
 const column=(x,list)=>{let y=10;for(const [k,v] of list){const lines=wrap(v,223,9);body+=text(x,y,k,9,true)+(k===label('Invoice No.','رقم الفاتورة')?'<g data-invoice-reference="1">'+block(x,y+12,lines,9)+'</g>':block(x,y+12,lines,9));y+=16+10*lines.length}return y};
 let y=Math.max(column(rtl?310:65,fields.slice(0,5)),column(rtl?65:310,fields.slice(5)))+10;
 const widths=[132,231,102],head=cells([label('No. & Kind of Packages','عدد ونوع الطرود'),label('Description of Goods','وصف البضائع'),label('Gross Weight','الوزن الإجمالي')],widths,true);
 body+=drawRow(65,y,widths,head,true);y+=head.h;
 const row=cells([s.pieces||(d.packages?packageSummary(s.trucks,rtl):d.count?d.count+' '+label('pallets','طبليات'):''),s.goods,d.gross?d.gross+' '+label('kg','كجم'):''],widths);
 body+=drawRow(65,y,widths,row,false);y+=row.h+1;
 const hasArtwork=imageFor(s,'stampImage')||imageFor(s,'signatureImage');
 const reserved=hasArtwork?markHeight/.9+8:0;
 const headerScale=Math.min(1,(288-reserved)/(y+3));
 body=letterhead+creatorLine(s,rtl,55,70)+'<g transform="translate(0 76) scale(1 '+headerScale+')">'+body+'</g>';
 const markTop=76+(y+3)*headerScale+4;
 const marks=printMarks(s,rtl?[414,181]:[181,414],55+.9*markTop);
 const handoverTop=84+(y+3)*headerScale+reserved;
 body+=handover(s,label,handoverTop);

 if(s.stage==='Draft')body+=text(55,32,label('DRAFT PREVIEW','معاينة المسودة'),10,true);
 return receiptPage(background(s)+'<g transform="translate(0 55) scale(1 .9)">'+body+'</g>'+marks)
}
function receiptPage(body){
 return '<svg class="company-sheet" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="210mm" height="297mm" viewBox="0 0 595.28 841.89" font-family="Arial, sans-serif">'+body+'</svg>'
}
function handover(s,label,top){
 const x=54,w=488;
 let body='';
 const statements=[label('DELIVERY OF GOODS WITH ORIGINAL DOCUMENTS.','تسليم البضائع مع المستندات الأصلية.'),...wrap(s.originals||label('– COMMERCIAL INVOICE + PACKING LIST + COO (DUBAI CHAMBER) + SABER\n– (2 SETS OF ORIGINAL DOCUMENTS)','– الفاتورة التجارية وقائمة التعبئة وشهادة المنشأ وسابر\n– مجموعتان من المستندات الأصلية'),w-20,9,true)];
 let y=14;
 for(const value of statements){
  body+='<rect x="60" y="'+(y-10)+'" width="'+Math.min(w-12,measure(value,9,true)+6)+'" height="13" fill="#fff600"/>'+text(62,y,value,9,true);
  y+=15
 }
 y+=18;body+=text(62,y,label('Note: Offloading photos are required.','ملاحظة: يلزم تصوير تفريغ البضائع.'),10,true);y+=27;
 const fields=[label('Loading Date','تاريخ التحميل'),label('Expected Arrival Date','تاريخ الوصول المتوقع'),label("Driver’s Name",'اسم السائق'),label('Contact Nos.','أرقام الاتصال'),'',label('Vehicle Type','نوع المركبة'),label('Vehicle No.','رقم المركبة'),label('Signature','التوقيع')];
 for(const title of fields){body+=text(72,y,title,10,true)+line(240,y+3,407,y+3);y+=15}
 y+=20;body+=text(62,y,label('Confirmed by:','تم التأكيد بواسطة:'),10,true);
 y+=17;body+=text(62,y,label('Loaded by:','تم التحميل بواسطة:'),10,true);y+=28;
 body+=box(x,0,w,y);
 for(const [i,title] of [label('Released by – Cargo Released in Good Condition','سلّمها – البضائع بحالة جيدة'),label('Consignee – Cargo Received in Good Condition','المرسل إليه – استلم البضائع بحالة جيدة')].entries()){
  const left=x+i*w/2;
  body+=box(left,y,w/2,23)+text(left+w/4,y+15,title,9,true,'middle');
  const names=i?[label('Name','الاسم'),label('Date & Time','التاريخ والوقت'),label('Signature','التوقيع')]:[label('Name','الاسم'),label('Signature','التوقيع'),label('Date & Time','التاريخ والوقت')];
  for(const [j,name] of names.entries()){
   const cell=w/6,edge=left+j*cell;
   body+=box(edge,y+23,cell,24)+text(edge+cell/2,y+39,name,9,true,'middle')+box(edge,y+47,cell,38)
  }
 }
 const scale=Math.min(1,(763-top)/(y+85));
 return '<g transform="translate(0 '+top+') scale(1 '+scale+')">'+body+'</g>'
}
