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
export function arabic(s){
 return {...s,...Object.fromEntries([['shipper','shipperAr'],['consignee','consigneeAr'],['destination','destinationAr'],['customer','customerAr'],['goods','goodsAr'],['terms','termsAr'],['originText','originAr']].filter(([,k])=>s[k]).map(([k,a])=>[k,s[a]])),lines:s.lines.map(l=>({...l,description:l.descriptionAr||l.description}))}
}
export function translate(value){
 if(Object.hasOwn(labels,value))return labels[value];
 for(const [k,v] of Object.entries(labels))if(k.endsWith(' ')&&value.startsWith(k))return v+value.slice(k.length);
 return value.replace(/\bVAT\b/,'الضريبة')
}
export function mirror(svg){
 return svg.replace(/<(text|line|rect)\b[^>]*>(?:[^<]*<\/text>)?/g,(tag,kind)=>{
  if(kind==='line')return tag.replace(/\bx([12])="([\d.]+)"/g,(_,n,x)=>'x'+n+'="'+(595.28-Number(x))+'"');
  const w=Number(tag.match(/\bwidth="([\d.]+)"/)?.[1]||0);
  tag=tag.replace(/\bx="([\d.]+)"/,(_,x)=>'x="'+(595.28-Number(x)-w)+'"');
  if(kind==='rect')return tag;
  return tag.replace(/text-anchor="(start|end)"/,(_,a)=>'text-anchor="'+(a==='start'?'end':'start')+'"')
   .replace(/>([^<]*)<\/text>/,(_,v)=>'>'+translate(v)+'</text>').replace('<text ','<text unicode-bidi="plaintext" ');
 })
}
