import {packagingTypes} from './packing.js';
export const columns=['ref','description','hs','origin','uom','qty','price'];
export function parse(text,required,allowed,limit){
  const rows=[];let row=[],cell='',quoted=false,closed=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++}else if(c==='"'){quoted=false;closed=true}else cell+=c;continue}
    if(c===','||c==='\n'||c==='\r'){row.push(cell.trim());cell='';closed=false;if(c!==','){if(row.some(Boolean))rows.push(row);row=[];if(c==='\r'&&text[i+1]==='\n')i++}}
    else if(c==='"'&&!cell&&!closed)quoted=true;
    else{if(closed||c==='"')throw Error('Malformed CSV quoting');cell+=c}
  }
  if(quoted)throw Error('Unclosed CSV quote');row.push(cell.trim());if(row.some(Boolean))rows.push(row);
  const names=rows.shift()||[];if(new Set(names).size!==names.length||required.some(k=>!names.includes(k)))throw Error('CSV must include '+required.join(', '));
  if(!rows.length||rows.length>limit)throw Error('Import 1–'+limit+' rows');
  return rows.map((r,i)=>{if(r.length!==names.length)throw Error('Wrong number of fields on line '+(i+2));return Object.fromEntries(allowed.filter(k=>names.includes(k)).map(k=>[k,r[names.indexOf(k)]]))})
}
export const importLines=text=>parse(text,columns,columns,200);
const allocationColumns=['boq_ref','qty','packUom','drawing','pallet','dimensions','netKg','grossKg','partDescription','percent','packageType','packageNo'];
export function allocationTemplate(lines){
 const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 return '\uFEFF'+[allocationColumns,...lines.filter(l=>l.ref).map(l=>allocationColumns.map((_,i)=>i===0?quote(String(l.ref).replace(/^(\s*[=+@-])/,"'$1")):''))].map(row=>row.join(',')).join('\r\n')+'\r\n';
}
export function importAllocations(text,s,index){
 const rows=parse(text,['boq_ref','qty'],allocationColumns,400);
 const counts=s.lines.map(()=>0),points=s.lines.map(l=>Number(l.priorPoints||0));
 for(const truck of s.trucks)for(const a of truck.loads){counts[a.line]+=Number(a.qty);points[a.line]+=Math.round(Number(a.percent||0)*100)}
 const loads=[],sameTruckParts=new Map();
 for(const [i,row] of rows.entries()){
  if(!row.qty&&Object.entries(row).every(([k,v])=>k==='boq_ref'||!v))continue;
  const fail=msg=>{throw Error('Allocation CSV row '+(i+2)+': '+msg)};
  if(/^'[=+@-]/.test(row.boq_ref)&&s.lines.some(l=>l.ref.trim()===row.boq_ref.slice(1))){
   if(s.lines.some(l=>l.ref.trim()===row.boq_ref))fail('Ambiguous escaped reference. Assign manually.');
   row.boq_ref=row.boq_ref.slice(1);
  }
  const matches=s.lines.map((l,j)=>l.ref.trim()===row.boq_ref&&row.boq_ref?j:-1).filter(j=>j!==-1);
  if(matches.length!==1)fail(matches.length?'BOQ reference is ambiguous: '+row.boq_ref+'. Matches '+matches.slice(0,5).map(n=>'line '+(n+1)+' ('+String(s.lines[n].description||'').slice(0,50)+')').join(', ')+'. Assign manually or correct the references.':'Unknown BOQ reference '+row.boq_ref);
  const line=matches[0],item=s.lines[line];
  if(row.packageType||row.packageNo){
   if(!item.sample)fail('Use the pallet column for order lines');
   if(row.pallet&&row.packageNo&&row.pallet!==row.packageNo)fail('Enter only one package reference');
   const type=packagingTypes.find(v=>v.toLowerCase()===(row.packageType||'Box').toLowerCase());
   if(!type)fail('Choose a packaging type from '+packagingTypes.join(', '));
   row.packageType=type;
   row.pallet=row.packageNo||row.pallet||'';
  }
  delete row.packageNo;
  if(!/^\d+$/.test(row.qty)||Number(row.qty)<1||Number(row.qty)>100000)fail('Enter a positive whole quantity');
  const qty=Number(row.qty);
  for(const k of ['netKg','grossKg'])if(row[k]&&!/^\d{1,8}(\.\d{1,3})?$/.test(row[k]))fail('Invalid '+k);
  if(!item.partCount&&row.percent&&Number(item.qty)===1){
   if(qty!==1||(!item.sample&&!row.pallet)||!/^\d{1,3}(\.\d{1,2})?$/.test(row.percent)||Number(row.percent)<=0)fail('For a split unit enter Qty 1, a pallet and a positive percentage');
   let group=sameTruckParts.get(line);
   if(!group){
    if(counts[line]+1>1)fail('This unit already has an allocation');
    const {boq_ref,percent,...fields}=row;
    const load={...fields,line,qty:1,parts:[]};
    group={load,points:0};sameTruckParts.set(line,group);loads.push(load);counts[line]++;
   }else{
    if(group.load.parts.length>=100)fail('Maximum 100 additional packing parts');
    const {drawing,pallet,dimensions,netKg,grossKg,partDescription,packageType}=row;
    group.load.parts.push({drawing,pallet,dimensions,netKg,grossKg,partDescription,packageType});
   }
   group.points+=Math.round(Number(row.percent)*100);
   if(group.points>10000)fail('Packing shares exceed 100%');
   continue;
  }
  counts[line]+=qty;
  if(item.partCount){
   if(qty!==1||!row.partDescription||!/^\d{1,3}(\.\d{1,2})?$/.test(row.percent)||Number(row.percent)<=0)fail('Staged parts need quantity 1, a description and a positive billing percentage');
   points[line]+=Math.round(Number(row.percent)*100);
   const parts=counts[line]+Number(item.priorParts||0);
   if(parts>Number(item.partCount)||points[line]>10000||(parts===Number(item.partCount))!==(points[line]===10000))fail('Check remaining parts and percentage');
  }else if(counts[line]>Number(item.qty))fail('Quantity exceeds the remaining order balance');
  const {boq_ref,...fields}=row;
  loads.push({...fields,line,qty,parts:[]});
 }
 for(const [i,group] of sameTruckParts)if(group.points!==10000)throw Error('BOQ '+s.lines[i].ref+': same-truck packing shares must total 100%. For separate deliveries configure Parts across deliveries.');
 if(!loads.length)throw Error('Enter quantities for the BOQ references to import.');
 if(s.trucks[index].loads.length+loads.length>400)throw Error('Maximum 400 allocations per truck');
 return loads;
}

export function overlappingRefs(lines,incoming){
 const seen=new Set(lines.map(l=>l.ref.trim())),duplicates=new Set();
 for(const l of incoming){
  const key=l.ref.trim();
  if(key&&seen.has(key))duplicates.add(key);
  seen.add(key);
 }
 return [...duplicates];
}
export function repeatLoads(existing,incoming){
 const key=a=>JSON.stringify([a.line,Number(a.qty),Number(a.percent||0),
  ...[a,...(a.parts||[])].map(p=>[p.pallet,p.drawing,p.partDescription].map(v=>String(v||'').trim().toUpperCase()))]);
 const seen=new Set(existing.map(key));
 return incoming.some(a=>{const id=key(a);if(seen.has(id))return true;seen.add(id);return false});
}
