// Develop by eligioardales.app
// Immutable issued document renderer v1. Preserve for reprints when changing the live templates.
const currencyCodes=['AED','BHD','KWD','OMR','QAR','SAR','USD','EUR','GBP','CZK','DKK','HUF','PLN','RON','SEK'];
const digits=code=>['BHD','KWD','OMR'].includes(code)?3:2;
const factor=code=>10**digits(code);
const minor=(n,code)=>Math.round(Number(n)*factor(code));
const fixed=(n,code)=>(n/factor(code)).toFixed(digits(code));
const formatMoney=(n,code)=>(n/factor(code)).toLocaleString('en-US',{minimumFractionDigits:digits(code),maximumFractionDigits:digits(code)});
// Develop by eligioardales.app
// Calendar dates are never shifted by the viewer's time zone.
function displayDate(value){
 if(!value)return '';
 return String(value).replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3/$2/$1');
}
const date=displayDate;
// Each allocation owns a single commercial quantity. Additional parts describe physical packages.
function physicalParts(load) {
  return [load, ...(load.parts || [])];
}

function packingBlocks(truck) {
  const palletOwners=new Map();
  let overlaps=false;
  for(const load of truck.loads)for(const part of physicalParts(load)){
    if(!part.pallet)continue;
    const prior=palletOwners.get(packageKey(part));
    if(prior&&prior!==load&&(prior.parts?.length||load.parts?.length))overlaps=true;
    if(!prior||load.parts?.length)palletOwners.set(packageKey(part),load);
  }
  if(overlaps){
    const pallets=new Map();
    for(const load of truck.loads)for(const [i,part] of physicalParts(load).entries()){
      const key=packageKey(part);
      if(!pallets.has(key))pallets.set(key,{multipart:false,rows:[]});
      pallets.get(key).rows.push({load,part,continuation:i>0});
    }
    return [...pallets.values()];
  }
  const blocks = [];
  let shared = new Map();
  for (const load of truck.loads) {
    if (load.parts?.length) {
      blocks.push({ multipart: true, rows: physicalParts(load).map(part => ({ load, part })) });
      shared = new Map();
      continue;
    }
    const key = packageKey(load);
    if (!shared.has(key)) {
      const block = { multipart: false, rows: [] };
      blocks.push(block);
      shared.set(key, block);
    }
    shared.get(key).rows.push({ load, part: load });
  }
  return blocks;
}

const packagingTypes=['Box','Carton','Envelope','Bag','Crate','Bundle','Roll','Tube','Loose','Pallet'];
const arabicTypes=['صندوق','كرتون','ظرف','كيس','قفص','حزمة','لفة','أنبوب','بدون تغليف','طبلية'];
const packageType=part=>part.packageType||'Pallet';
const packageKey=part=>part.pallet?JSON.stringify([packageType(part),part.pallet]):Symbol();
function hasPackages(trucks){
 return trucks.some(t=>t.loads.some(a=>physicalParts(a).some(p=>packageType(p)!=='Pallet'||(p.packageType==='Pallet'&&!p.pallet))));
}
function packageLabel(part,rtl=false){
 const type=packageType(part);
 return [rtl?arabicTypes[packagingTypes.indexOf(type)]||type:type,part.pallet].filter(Boolean).join(' ');
}
function packageSummary(trucks,rtl=false){
 const counts=new Map();
 for(const truck of trucks){
  const seen=new Set();
  for(const part of truck.loads.flatMap(physicalParts)){
   if(!part.pallet&&!part.packageType)continue;
   const key=packageKey(part);
   if(seen.has(key))continue;
   seen.add(key);
   const type=packageType(part);
   counts.set(type,(counts.get(type)||0)+1);
  }
 }
 return [...counts].map(([type,n])=>{
  const label=packageLabel({packageType:type},rtl);
  return n+' '+(rtl||n===1||type==='Loose'?label:type==='Box'?'Boxes':label+'s');
 }).join(' / ');
}
const labels={
 'Package':'الطرد',
 'Payment Terms:':'شروط الدفع:',
 'Commercial Invoice No. ':'الفاتورة التجارية رقم: ','Packing List No. ':'قائمة التعبئة رقم: ','Dubai, at ':'دبي، بتاريخ: ',
 'Consignee:':'المرسل إليه:','Shipper:':'الشاحن:','LPO:':'طلب الشراء المحلي:','Client:':'العميل:',
 'Date:':'التاريخ:','Project:':'المشروع:','Invoice to:':'فاتورة إلى:','Delivery Address:':'عنوان التسليم:',
 'Delivery terms:':'شروط التسليم:','Goods/Services:':'السلع / الخدمات:','Invoice amount in ':'إجمالي مبلغ الفاتورة بـ ',
 'Gross weight: ':'الوزن الإجمالي: ','Net weight: ':'الوزن الصافي: ','number/type of packing pieces: ':'عدد ونوع الطرود: ',
 'HS Code: ':'رمز النظام المنسق: ','Ref.':'المرجع','HS Code':'رمز النظام المنسق','Country':'بلد','of Origin':'المنشأ','Country of':'بلد','Origin':'المنشأ',
 'Description':'الوصف','Qty':'الكمية','UOM':'الوحدة','Unit Price':'سعر الوحدة','Total Price':'السعر الإجمالي',
 'Dwg No.':'رقم الرسم','Dwg':'رقم','No.':'الرقم','Pallet No.':'رقم الطبلية','Pallet':'الطبلية','Dimension':'الأبعاد','Dimension (mm)':'الأبعاد (مم)',
 'Net (kgs)':'الصافي (كجم)','Gross (kgs)':'الإجمالي (كجم)','Net':'الصافي','Gross':'الإجمالي','(kgs)':'(كجم)',
 'Sub Total Amount:':'المجموع الفرعي:','VAT':'الضريبة','Total Amount in ':'الإجمالي بـ ','Amount in words: ':'المبلغ كتابةً: ',
 'COMPANY STAMP:':'ختم الشركة:','SIGNATURE:':'التوقيع:','Page ':'صفحة ','DRAFT PREVIEW':'معاينة المسودة','Pcs':'قطعة','pcs':'قطعة','set':'طقم','UAE':'الإمارات العربية المتحدة'
};
function arabic(s){
 return {...s,...Object.fromEntries([['shipper','shipperAr'],['consignee','consigneeAr'],['destination','destinationAr'],['customer','customerAr'],['goods','goodsAr'],['terms','termsAr'],['originText','originAr']].filter(([,k])=>s[k]).map(([k,a])=>[k,s[a]])),lines:s.lines.map(l=>({...l,description:l.descriptionAr||l.description}))}
}
function translate(value){
 if(Object.hasOwn(labels,value))return labels[value];
 for(const [k,v] of Object.entries(labels))if(k.endsWith(' ')&&value.startsWith(k))return v+value.slice(k.length);
 return value.replace(/\bVAT\b/,'الضريبة')
}
function mirror(svg){
 return svg.replace(/<(text|line|rect)\b[^>]*>(?:[^<]*<\/text>)?/g,(tag,kind)=>{
  if(kind==='line')return tag.replace(/\bx([12])="([\d.]+)"/g,(_,n,x)=>'x'+n+'="'+(595.28-Number(x))+'"');
  const w=Number(tag.match(/\bwidth="([\d.]+)"/)?.[1]||0);
  tag=tag.replace(/\bx="([\d.]+)"/,(_,x)=>'x="'+(595.28-Number(x)-w)+'"');
  if(kind==='rect')return tag;
  return tag.replace(/text-anchor="(start|end)"/,(_,a)=>'text-anchor="'+(a==='start'?'end':'start')+'"')
   .replace(/>([^<]*)<\/text>/,(_,v)=>'>'+translate(v)+'</text>').replace('<text ','<text unicode-bidi="plaintext" ');
 })
}
// Quantities are recorded in thousandths, money in hundredths.
const units=n=>Math.round(Number(n)*1000);
const cents=n=>Math.round(Number(n)*100);
function allocated(s) {
  const totals=s.lines.map(()=>0);
  for(const t of s.trucks)for(const a of t.loads)totals[a.line]+=units(a.qty);
  return totals;
}
function roundedRatio(value,numerator,denominator){
  return Number((2n*BigInt(value)*BigInt(numerator)+BigInt(denominator))/(2n*BigInt(denominator)));
}
function lineValue(l,q,currency){
  if(!q||l.foc)return 0;
  return l.netAmount!==''&&l.netAmount!=null
    ?roundedRatio(minor(l.netAmount,currency),q,units(l.qty))
    :roundedRatio(minor(l.price,currency),q,1000);
}
function partProgress(s,i){
 const loads=s.trucks.flatMap(t=>t.loads.filter(a=>a.line===i));
 return {count:loads.length,points:loads.reduce((sum,a)=>sum+Math.round(Number(a.percent||0)*100),0)};
}
function partValue(line,points,currency){
 return roundedRatio(lineValue(line,1000,currency),points,10000);
}
// Round cumulative percentages once, then allocate the difference to each physical part.
function pricedTrucks(s){
 const progress=s.lines.map(l=>Number(l.priorPoints||0));
 return s.trucks.map(t=>({...t,loads:t.loads.map(a=>{
  const l=s.lines[a.line];
  if(!l?.partCount)return a;
  const before=progress[a.line];progress[a.line]+=Math.round(Number(a.percent||0)*100);
  return {...a,stageAmount:a.stageAmount??(partValue(l,progress[a.line],s.currency)-partValue(l,before,s.currency))};
 })}));
}
function invoiceItems(s){
  const amounts=allocated(s);
  const trucks=pricedTrucks(s);
  return s.lines.flatMap((l,i)=>l.partCount?trucks.flatMap(t=>t.loads.filter(a=>a.line===i).map(a=>({...l,
    description:l.description+' · '+a.partDescription+' ('+a.percent+'%)',qty:1,uom:a.packUom||'Part',
    price:a.stageAmount/factor(s.currency),amount:a.stageAmount}))):amounts[i]>0?[{...l,qty:amounts[i]/1000,amount:lineValue(l,amounts[i],s.currency)}]:[]);
}
function remainingLines(s){
  const amounts=allocated(s);
  return s.lines.flatMap((l,i)=>{
    if(l.partCount){
      const p=partProgress(s,i),priorParts=(l.priorParts||0)+p.count;
      return priorParts>=l.partCount?[]:[{...l,priorParts,priorPoints:(l.priorPoints||0)+p.points}];
    }
    const remaining=units(l.qty)-amounts[i];
    if(l.sample||remaining<=0)return [];
    const next={...l,orderedQty:l.orderedQty??l.qty,qty:remaining/1000};
    if(l.netAmount!==''&&l.netAmount!=null)next.netAmount=fixed(minor(l.netAmount,s.currency)-lineValue(l,amounts[i],s.currency),s.currency);
    return [next];
  })
}
const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function words(n){
  if(n<20)return small[n];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?'-'+small[n%10]:'');
  for(const [v,name] of [[1e12,'trillion'],[1e9,'billion'],[1e6,'million'],[1000,'thousand'],[100,'hundred']])
    if(n>=v)return words(Math.floor(n/v))+' '+name+(n%v?' '+words(n%v):'');
}
function amountWords(amount,currency){
  if(!Number.isSafeInteger(amount)||amount<0)throw Error('The invoice total exceeds the supported range.');
  const whole=Math.floor(amount/factor(currency)),fraction=amount%factor(currency);
  const names={BHD:['Bahraini dinar','Bahraini dinars','fil','fils'],KWD:['Kuwaiti dinar','Kuwaiti dinars','fil','fils'],OMR:['Omani rial','Omani rials','baisa','baisa'],SAR:['Saudi riyal','Saudi riyals','halala','halalas'],QAR:['Qatari riyal','Qatari riyals','dirham','dirhams'],AED:['UAE dirham','UAE dirhams','fil','fils'],USD:['US dollar','US dollars','cent','cents'],EUR:['euro','euros','cent','cents'],GBP:['pound sterling','pounds sterling','penny','pence']};
  const unit=names[currency];
  const result=unit?words(whole)+' '+unit[whole===1?0:1]+(fraction?' and '+words(fraction)+' '+unit[fraction===1?2:3]:''):words(whole)+' '+currency+' and '+String(fraction).padStart(digits(currency),'0')+'/'+factor(currency);
  return result[0].toUpperCase()+result.slice(1)+' only';
}

const truckNumberFields=['invoiceNo','packingNo','receiptNo'];
function sequenceBase(s){
 return s.numberBase||(s.invoiceNo&&!s.invoiceNo.startsWith('CI-')?s.invoiceNo.replace(/\.\d+$/,''):'')||s.orderNo;
}
function sampleDelivery(s,trucks){
 const loads=trucks.flatMap(t=>t.loads);
 if(!loads.length&&trucks.length&&trucks.every(t=>typeof t.sampleTruck==='boolean'))return trucks.every(t=>t.sampleTruck);
 return loads.length?loads.every(a=>s.lines[a.line]?.sample===true):s.kind==='FOC sample'||(s.lines.length>0&&s.lines.every(l=>l.sample));
}
// Display counters are per delivery. Keep the stored index for forms, print scopes and proofs.
function truckRoster(s){
 let main=0,sample=0;
 return s.trucks.map((truck,index)=>{
  const isSample=sampleDelivery(s,[truck]);
  const number=isSample?++sample:++main;
  return {truck,index,isSample,number,label:(isSample?'Sample':'Main')+' Truck '+number};
 });
}
function sampleBase(s){return s.sampleNumberBase?.trim()||''}
function belongsToBase(value,base){
 if(!base)return false;
 const n=(value||'').toUpperCase(),b=base.toUpperCase();
 return n===b||n.startsWith(b+'.')&&/^\d+$/.test(n.slice(b.length+1));
}
function nextTruckNumber(s,key,end=s.trucks.length,samples=sampleDelivery(s,s.trucks.slice(end,end+1))){
 const base=samples?sampleBase(s,key):sequenceBase(s);
 if(!base)return '';
 let last=samples&&s.sampleStartBase!==base?0:Number((samples?s.sampleStarts:s.sequenceStarts)?.[key]||0);
 for(const t of s.trucks.slice(0,end)){
  if(sampleDelivery(s,[t])!==samples)continue;
  const value=t[key]||'',suffix=value.slice(base.length+1);
  if(value.toUpperCase().startsWith(base.toUpperCase()+'.')&&/^\d{1,12}$/.test(suffix))last=Math.max(last,Number(suffix));
 }
 return base+'.'+String(last+1).padStart(2,'0');
}
const priorScope=new WeakMap();
function alignSampleNumbers(s,fillOrder=true){
 s.trucks.forEach((t,i)=>{
  const samples=sampleDelivery(s,[t]);
  const changed=priorScope.has(t)&&priorScope.get(t)!==samples;
  priorScope.set(t,samples);
  for(const key of truckNumberFields){
   const legacy=samples&&/^SMP-(CI|PL|DR)-/i.test(t[key]||'')&&!belongsToBase(t[key],sampleBase(s));
   if(changed||legacy||(!t[key]&&(samples||fillOrder))){
    let candidate=nextTruckNumber(s,key,i,samples);
    if(candidate&&s.trucks.slice(i+1).some(other=>sampleDelivery(s,[other])===samples&&other[key]?.toUpperCase()===candidate.toUpperCase())){
     candidate=nextTruckNumber({...s,trucks:s.trucks.filter(other=>other!==t)},key,s.trucks.length-1,samples);
    }
    t[key]=candidate;
   }
  }
 });
}
// Keep order-line indexes intact because loads refer to them by position.
function truckShipment(s,index){
  const truck=pricedTrucks(s)[index];
  const dispatch=truck.dispatch||s.dispatch;
  if(dispatch)s={...s,issued:dispatch,dispatch};
  if(s.trucks.length===1)return {...s,invoiceNo:truck.invoiceNo||s.invoiceNo,packingNo:truck.packingNo||s.packingNo,
    receiptNo:truck.receiptNo||'',pieces:truck.pieces||s.pieces};
  const before=allocated({...s,trucks:s.trucks.slice(0,index)});
  const packed=allocated({...s,trucks:[truck]});
  const lines=s.lines.map((line,i)=>{
    if(!packed[i]||line.partCount)return line;
    const amount=lineValue(line,before[i]+packed[i],s.currency)-lineValue(line,before[i],s.currency);
    return {...line,qty:packed[i]/1000,netAmount:fixed(amount,s.currency)};
  });
  const deliverySuffix=s.delivery>1?'-'+s.delivery:'';
  const suffix='-T'+String(index+1).padStart(2,'0');
  const number=(base,prefix)=>(base||prefix+s.orderNo+deliverySuffix)+suffix;
  const codes=lines.filter((_,i)=>packed[i]).map(line=>line.hs).filter(Boolean);
  return {...s,lines,trucks:[truck],pieces:truck.pieces||'',receiptNo:truck.receiptNo||'',wordsAr:'',summaryHS:[...new Set(codes)].join(', '),
    invoiceNo:truck.invoiceNo||number(s.invoiceNo,'CI-'),packingNo:truck.packingNo||number(s.packingNo,'PL-')};
}

function combinedShipment(s,indexes){
  const priced=pricedTrucks(s);
  const trucks=indexes.map(i=>priced[i]);
  const all=trucks.length===s.trucks.length;
  const scoped={...s,trucks,consolidated:true};
  const dates=[...new Set(trucks.map(t=>t.dispatch||s.dispatch||s.issued))];
  if(dates.length===1&&dates[0])scoped.issued=dates[0];
  const sums=allocated(scoped);
  const selected=new Set(indexes);
  const before=s.lines.map(()=>0),amounts=s.lines.map(()=>0);
  s.trucks.forEach((truck,i)=>{
    const quantities=allocated({...s,trucks:[truck]});
    quantities.forEach((qty,j)=>{
      if(qty&&selected.has(i))amounts[j]+=lineValue(s.lines[j],before[j]+qty,s.currency)-lineValue(s.lines[j],before[j],s.currency);
      before[j]+=qty;
    });
  });
  scoped.lines=s.lines.map((line,j)=>sums[j]&&!line.partCount?{...line,qty:sums[j]/1000,netAmount:fixed(amounts[j],s.currency)}:line);
  for(const field of ['transportMode','clearingFrom','clearingTo']){
    scoped[field]=[...new Set(trucks.map(t=>t[field]||s[field]).filter(Boolean))].join(' / ');
  }
  const suffix=all?'':'-T'+indexes.map(i=>String(i+1).padStart(2,'0')).join('-');
  const delivery=s.delivery>1?'-'+s.delivery:'';
  scoped.invoiceNo=(s.invoiceNo||'CI-'+s.orderNo+delivery)+suffix;
  scoped.packingNo=(s.packingNo||'PL-'+s.orderNo+delivery)+suffix;
  if(!all){
    scoped.pieces='';scoped.wordsAr='';
    scoped.summaryHS=[...new Set(s.lines.filter((_,i)=>sums[i]).map(l=>l.hs).filter(Boolean))].join(', ');
  }
  if(trucks.some(t=>t.pieces)){
    scoped.pieces=trucks.map(t=>[t.plate,t.pieces||packageSummary([t])].join(': ')).join(' / ');
  }
  if(sampleDelivery(s,trucks)){
    for(const key of truckNumberFields)scoped[key]=trucks[0][key]||nextTruckNumber(s,key,indexes[0],true);
  }
  return scoped;
}
const defaultLetterhead='/smme-letterhead.png';
function background(s){return picture(imageFor(s,'letterheadImage')||defaultLetterhead,0,0,width,height).replace('preserveAspectRatio="none"','preserveAspectRatio="xMidYMid meet"')}

const width=595.28,height=841.89;
const xml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));


const line=(x,y,x2,y2)=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="black" stroke-width=".55"/>';
const box=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="black" stroke-width=".55"/>';
const text=(x,y,value,size=8,bold=false,align='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+(bold?'bold':'normal')+'" text-anchor="'+align+'">'+xml(value)+'</text>';
const picture=(url,x,y,w,h)=>'<image x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="none" href="'+url+'" xlink:href="'+url+'"/>';
function measure(v,size){
 let n=0;
 for(const c of v)n+='il., '.includes(c)?.28:'WM'.includes(c)?.91:.57;
 return n*size;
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
function companyForm(s,invoice,lang='en'){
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
    if(end===i)throw Error('Packing row exceeds a full page. Shorten the packing description or split the packing parts.');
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
 return pages.map((p,i)=>'<svg class="company-sheet" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="210mm" height="297mm" viewBox="0 0 '+width+' '+height+'" font-family="Arial, sans-serif">'+background(s)+'<g transform="translate(0 47) scale(1 .92)">'+((rtl?mirror:body=>body)(p.body.replace('@@PAGE@@',text(460,p.pageY,'Page '+(i+1)+'/'+pages.length,10,true))))+(s.stage==='Draft'?text(71,55,'DRAFT PREVIEW',12,true):'')+'</g>'+(i===pages.length-1?marks:'')+'</svg>').join('')
}
function receipt(s,lang='en'){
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
 body=letterhead+'<g transform="translate(0 76) scale(1 '+headerScale+')">'+body+'</g>';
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
// Binary container: uint32 header size, UTF-8 issue data, then exact image bytes.
export function readIssued(buffer){
 const length=new DataView(buffer).getUint32(0);
 const data=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
 let offset=length+4;
 if(data.format!=='issued-v1')throw Error('Unsupported issued document version.');
 const assets=new Map();
 for(const image of data.images){
  const bytes=new Uint8Array(buffer,offset,image.size);
  offset+=image.size;
  let encoded;
  if(bytes.toBase64)encoded=bytes.toBase64();
  else{
   let binary='';
   for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
   encoded=btoa(binary);
  }
  assets.set(image.path,'data:'+image.type+';base64,'+encoded);
 }
 if(offset!==buffer.byteLength)throw Error('Incomplete issued document.');
 return {...data,assets};
}
export function issuedSheet(data,indexes,slot,embed=true){
 const s=data.shipment;
 if(indexes.length>1&&!data.groups.some(group=>group.join(',')===indexes.join(',')))
  throw Error('This truck combination was not archived at issue. Choose the original group or separate documents.');
 const scope=indexes.length>1?combinedShipment(s,indexes):truckShipment(s,indexes[0]);
 const lang=[2,3,4].includes(slot)?'ar':'en';
 const sheet=slot>=4?receipt(scope,lang):companyForm(scope,slot===1||slot===3,lang);
 return embed?sheet.replace(/href="([^"]+)"/g,(attribute,path)=>data.assets.has(path)?'href="'+data.assets.get(path)+'"':attribute):sheet;
}
// Existing JSON downloads and earlier clients still receive the original sheet structure.
// Stream artwork by reference to avoid a second full-sized JSON copy.
export function archiveDownload(data){
 const encoder=new TextEncoder(),groups={};
 const selections=data.shipment.trucks.map((_,i)=>[i]);
 const multi=selections.length>1;
 for(const group of data.groups){groups[group.join(',')]=selections.length*6;selections.push(group)}
 const assets=new Map([...data.assets].map(([path,uri])=>[path,encoder.encode(uri)]));
 function* chunks(){
  yield encoder.encode(multi?'{"format":"truck-v1","sheets":[':'[');
  let first=true;
  for(const indexes of selections)for(let slot=0;slot<6;slot++){
   const source=(first?'':',')+JSON.stringify(issuedSheet(data,indexes,slot,false));
   first=false;
   let start=0;
   for(const match of source.matchAll(/href=\\"([^"]+?)\\"/g)){
    const image=assets.get(match[1]);
    if(!image)continue;
    const at=match.index+7;
    yield encoder.encode(source.slice(start,at));
    yield image;
    start=at+match[1].length;
   }
   yield encoder.encode(source.slice(start));
  }
  yield encoder.encode(multi?'],"groups":'+JSON.stringify(groups)+'}':']');
 }
 const iterator=chunks();
 return new Response(new ReadableStream({pull(controller){
  const {value,done}=iterator.next();
  if(done)controller.close();else controller.enqueue(value);
 }}),{headers:{'Content-Type':'application/json'}});
}
