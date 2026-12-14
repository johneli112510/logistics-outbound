// Each allocation owns a single commercial quantity. Additional parts describe physical packages.
export function physicalParts(load) {
  return [load, ...(load.parts || [])];
}

export function packingBlocks(truck) {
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

export const packagingTypes=['Box','Carton','Envelope','Bag','Crate','Bundle','Roll','Tube','Loose','Pallet'];
const arabicTypes=['صندوق','كرتون','ظرف','كيس','قفص','حزمة','لفة','أنبوب','بدون تغليف','طبلية'];
export const packageType=part=>part.packageType||'Pallet';
export const packageKey=part=>part.pallet?JSON.stringify([packageType(part),part.pallet]):Symbol();
export function hasPackages(trucks){
 return trucks.some(t=>t.loads.some(a=>physicalParts(a).some(p=>packageType(p)!=='Pallet'||(p.packageType==='Pallet'&&!p.pallet))));
}
export function packageLabel(part,rtl=false){
 const type=packageType(part);
 return [rtl?arabicTypes[packagingTypes.indexOf(type)]||type:type,part.pallet].filter(Boolean).join(' ');
}
export function packageSummary(trucks,rtl=false){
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

export const openings=['Rear','Left side','Right side','Both sides','Rear + left','Rear + right','Rear + both sides','Top','Other'];
export const stackOptions=['Yes','No','Check'];
