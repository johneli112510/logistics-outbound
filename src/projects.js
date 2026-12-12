// Develop by eligioardales.app
import {check,draft} from './model.js';

// Re-evaluate inside each write so two coordinators cannot claim the same code.
export const projectGuard=`NOT EXISTS (SELECT 1 FROM shipments p
 WHERE p.id<>? AND json_extract(p.body,'$.deleted') IS NULL
 AND json_extract(p.body,'$.parentId') IS NULL AND
 ((?='main' AND json_extract(p.body,'$.branchOf') IS NULL AND
   trim(json_extract(p.body,'$.projectCode'))=nullif(?,'') COLLATE NOCASE)
 OR (json_extract(p.body,'$.branchOf')=? AND
   json_extract(p.body,'$.branchRef')=? COLLATE NOCASE)))`;
export function guardArgs(s,previous){
 const main=!s.parentId&&!s.branchOf&&(!previous||previous.projectCode!==s.projectCode);
 return [s.id,main?'main':'',s.projectCode||'',s.parentId?null:s.branchOf||null,s.branchRef||null];
}
export function branchDraft(root,b,actor){
 check(!root.parentId&&!root.branchOf&&root.orderNo,'Save the main order reference first.');
 const type=b?.type,ref=typeof b?.ref==='string'?b.ref.trim():'';
 check(['Sub-project','Variation','Snagging','Sample'].includes(type),'Choose a delivery type.');
 check(ref&&ref.length<=50&&ref.toLowerCase()!==root.projectCode?.toLowerCase()&&ref.toLowerCase()!==root.orderNo.toLowerCase(),'Enter a separate reference of up to 50 characters.');
 const sample=type==='Sample';
 const fields=['orderNo','project','manager','shipper','shipperAr','letterheadImage','currency'];
 if(!sample)fields.push('customer','consignee','destination','contact','clientNo','customerAr','consigneeAr','destinationAr');
 const body=draft({...Object.fromEntries(fields.map(k=>[k,root[k]])),kind:sample?'FOC sample':root.kind,
  projectCode:sample?root.projectCode:ref,numberBase:sample?'':ref,sampleNumberBase:sample?ref:'',
  lines:[],trucks:[]},null,true);
 return {...body,id:crypto.randomUUID(),branchOf:root.id,branchRef:ref,branchType:type,
  delivery:1,createdBy:actor,stage:'Draft',events:[]};
}
