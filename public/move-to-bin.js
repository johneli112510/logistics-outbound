// Develop by eligioardales.app
export async function moveToBin(endpoint,record,label,extra=''){
 const question='Move '+label+' to the Recycle Bin? Only saved changes can be restored.'+(extra?'\n\n'+extra:'');
 if(!confirm(question))return false;
 const response=await fetch(endpoint,{method:'DELETE',headers:{'X-Logistics-Request':'1','If-Match':String(record.revision)}});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data?.deleted)throw Error(data?.error||'Unable to confirm deletion. Refresh the list before trying again.');
 return true;
}
