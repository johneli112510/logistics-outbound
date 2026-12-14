// Develop by eligioardales.app
import {openMaps} from './map-xlsx.js';
import {physicalParts,packageKey,openings,stackOptions} from './packing.js';
import {esc} from './documents.js';

const norm=x=>String(x??'').trim().toUpperCase();
const ensure=(ok,msg)=>{if(!ok)throw Error(msg)};
export function previewMap(truck,c){
 ensure(c.B9==='Bay'&&['C','F','I'].every(col=>c[col+9]==='Lower ID')&&c.K9==='Upper ID','Use the Logistics Desk truck map template with its original headers.');
 ensure(norm(truck.plate)&&norm(c.I4)===norm(truck.plate),'Vehicle no. in I4 must match this truck. Check the plate and worksheet.');
 if(c.D5&&truck.packingNo)ensure(norm(c.D5)===norm(truck.packingNo),'Packing list number in D5 differs from this truck. Check the delivery or leave D5 blank for a consolidated set.');
 const copy=structuredClone(truck),ids=new Map(),rows=[],used=new Set();
 if(c.D6){
  copy.opening=openings.find(x=>norm(x)===norm(c.D6));
  ensure(copy.opening,'Select an opening from the list in D6.');
 }
 ensure((c.I6||'').length<=240,'Door notes may contain up to 240 characters.');
 if(c.I6)copy.openingNote=c.I6;
 let unnamed=0;
 for(const p of copy.loads.flatMap(physicalParts)){
  if(!norm(p.pallet)){unnamed++;continue}
  const id=norm(p.pallet);
  if(!ids.has(id))ids.set(id,[]);
  ids.get(id).push(p);
 }
 function assign(cell,position,stack){
  const id=norm(c[cell]),parts=ids.get(id);
  ensure(parts,cell+' · '+c[cell]+' is not assigned to this truck.');
  ensure(!used.has(id),cell+' · '+c[cell]+' occurs twice on the map.');
  ensure(new Set(parts.map(packageKey)).size===1,cell+' · '+id+' identifies different packages. Give them distinct IDs.');
  used.add(id);
  const before=[...new Set(parts.map(p=>[p.mapPosition,p.stackable].filter(Boolean).join(' / ')||'—'))].join(', ');
  const status=stack||'Check';
  rows.push([parts[0].pallet,before,position,status,parts.length]);
  for(const p of parts){p.mapPosition=position;p.stackable=status}
 }
 for(let row=10;row<=21;row++){
  const bay=String(row-9).padStart(2,'0');
  ensure(Number(c['B'+row])===row-9,'Restore the bay number in B'+row+'.');
  for(const [cols,lane] of [['CDE','Left'],['FGH','Centre'],['IJK','Right']]){
   const [lo,flag,hi]=[...cols].map(x=>x+row),pos=bay+' '+lane;
   if(!c[lo]&&!c[flag]&&!c[hi])continue;
   ensure(c[lo],lo+' · A lower package ID is required.');
   const stack=stackOptions.find(x=>norm(x)===norm(c[flag]||'Check'));
   ensure(stack,flag+' · Select Yes, No or Check.');
   ensure(!c[hi]||stack==='Yes',hi+' · An upper package requires Yes in '+flag+'.');
   assign(lo,pos+' lower',stack);
   if(c[hi])assign(hi,pos+' upper','Check');
  }
 }
 ensure(rows.length,'Enter at least one package ID in the truck map.');
 const omitted=[...ids.keys()].filter(id=>!used.has(id));
 const occupied=new Set(rows.map(r=>norm(r[2])));
 const movedFrom=new Set(truck.loads.flatMap(physicalParts).filter(p=>used.has(norm(p.pallet))).map(p=>norm(p.mapPosition)));
 for(const p of copy.loads.flatMap(physicalParts))if(!used.has(norm(p.pallet))&&p.mapPosition){
  ensure(!occupied.has(norm(p.mapPosition)),'An omitted package already occupies '+p.mapPosition+'. Include it or clear its old position.');
  ensure(!/ upper$/i.test(p.mapPosition)||![occupied,movedFrom].some(set=>set.has(norm(p.mapPosition.replace(/ upper$/i,' lower')))),'Include the existing upper package at '+p.mapPosition+' before replacing its lower package.');
 }
 return {copy,rows,omitted,unnamed};
}
function dialog(title,body,action){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');
  d.className='map-review';
  d.innerHTML='<form method="dialog"><h2>'+esc(title)+'</h2>'+body+'<div class="actions"><button value="cancel" autofocus>Cancel</button><button value="ok" class="primary">'+esc(action)+'</button></div></form>';
  d.onclose=()=>{const value=d.querySelector('select')?.value??true;d.remove();resolve(d.returnValue==='ok'?value:null)};
  document.body.append(d);d.showModal();
 });
}
export async function importMap(file,truck){
 const sheets=await openMaps(file);
 const which=sheets.length===1?0:await dialog('Choose truck worksheet','<label>Worksheet<select>'+sheets.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+'</option>').join('')+'</select></label>','Review map');
 if(which===null)return;
 const sheet=sheets[which],cells=await sheet.cells();
 const {copy,rows,omitted,unnamed}=previewMap(truck,cells);
 const html='<p>'+esc(sheet.name)+' · '+esc(cells.D4)+' · Packing list '+esc(truck.packingNo||'—')+'</p>'+
 '<p>Opening and notes · '+esc([truck.opening,truck.openingNote].filter(Boolean).join(' / ')||'—')+' → '+esc([copy.opening,copy.openingNote].filter(Boolean).join(' / ')||'—')+'</p>'+
 '<p>'+rows.length+' packages matched. Upper packages and blank stacking choices are set to Check.</p>'+
 ((omitted.length||unnamed)?'<p class="note">Unchanged packages · '+esc(omitted.join(', '))+' · '+unnamed+' unnumbered parts. Review before loading.</p>':'')+
 '<table><thead><tr><th>Package</th><th>Previous</th><th>New position</th><th>Stackable</th><th>Parts</th></tr></thead><tbody>'+
 rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table><p>Apply to the draft, then save to keep these changes.</p>';
 if(await dialog('Review truck map · '+truck.plate,html,'Apply to draft'))return {copy,count:rows.length};
}
