import {tabs} from './tabs.js';
// Develop by eligioardales.app
import {esc} from './documents.js';
import {dubaiTime} from './dates.js';
import {shipmentResponse} from './response.js';
const types=['Attested invoice','Attested packing list','Certificate of origin','Attestation certificate','Delivery receipt','Customs declaration','Customer approval','Purchase order','Truck map','Other document'];
export function documentPanels(s){
 if(!s.id)return '<p>Save the draft to attach project or delivery documents.</p>';
 return ['project','delivery'].map(scope=>{
  const project=scope==='project';
  const label=project?'Project documents':'Delivery documents · '+(s.branchRef?s.branchRef+' · ':'')+'Delivery '+(s.delivery||1);
  return '<details class="panel" data-files="'+scope+'" data-fold="files-'+scope+'-'+s.id+'"><summary>'+esc(label)+'</summary>'+
   '<p>'+(project?'Shared across this main project, including samples and linked work.':'Only for this delivery. Files stay attached if you return to draft. Archive outdated attested copies after corrections.')+'</p>'+
   '<form><div class="grid"><label>Document type<select name="category">'+types.map(t=>'<option>'+t+'</option>').join('')+'</select></label>'+
   '<label>Reference or description<input name="ref" maxlength="120" placeholder="Optional"></label>'+
   '<label>Files (15 MiB each)<input type="file" name="files" multiple required accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"></label></div>'+
   '<p class="muted">PDF, JPEG, PNG, DOCX or XLSX. Staff can download these files. Uploading saves a separate copy immediately.</p>'+
   '<button class="primary" type="submit">Upload files</button> <button type="button" data-refresh-files>Refresh list</button></form>'+
   '<p role="status"></p><div data-file-list></div></details>';
 }).join('');
}
export function fileList(items,base){
 const section=archived=>items.filter(item=>!!item.archived===archived).map(item=>{
  const op=archived?'restore':'archive';
  return '<div class="load"><strong>'+esc(item.category)+'</strong> '+esc(item.ref)+
   '<p><a download href="'+base+'/'+item.id+'">'+esc(item.name)+'</a> ('+Math.ceil(item.bytes/1024)+' KB)</p>'+
   '<p>Uploaded by '+esc(item.actor)+' on '+dubaiTime(item.created)+
   (item.changed_at?' · '+(archived?'Archived':'Restored')+' by '+esc(item.changed_by)+' on '+dubaiTime(item.changed_at):'')+'</p>'+
   '<button type="button" data-file-op="'+op+'" data-id="'+item.id+'">'+(archived?'Restore':'Archive')+'</button></div>';
 }).join('');
 const active=section(false),history=section(true);
 return (active||'<p>No active files.</p>')+(history?'<details><summary>Archived files</summary>'+history+'</details>':'');
}
export function connectFiles(app,id,run){
 for(const box of app.querySelectorAll('details[data-files]')){
  const base='/api/shipments/'+id+'/files/'+box.dataset.files;
  const form=box.querySelector('form'),status=box.querySelector('[role=status]'),list=box.querySelector('[data-file-list]');
  let seq=0;
  async function refresh(){
   const token=++seq;
   try{
    const rows=await shipmentResponse(await fetch(base),'Load attachments');
    if(seq===token){
     list.innerHTML=fileList(rows,base);
     if(list.ownerDocument){
      const archive=list.querySelector('details');
      if(archive){
       const current=document.createElement('div');
       while(list.firstChild!==archive)current.append(list.firstChild);
       list.prepend(current);
       tabs(list,'File lists',[['Current files',current],['Archived files',archive]]);
      }
     }
    }
   }catch(e){if(seq===token)status.textContent+=' '+e.message+' Refresh the list.'}
  }
  const load=()=>{status.textContent='';refresh()};
  box.addEventListener('toggle',()=>{if(box.open)load()});
  if(box.open)load();
  box.querySelector('[data-refresh-files]').onclick=load;
  form.onsubmit=e=>{
   e.preventDefault();e.stopPropagation();
   run(async()=>{
    const files=Array.from(form.elements.files.files);
    let count=0;
    try{
     for(const file of files){
      status.textContent='Uploading '+file.name+'…';
      if(file.size>15*1024*1024||!file.size)throw Error('Choose a nonempty file up to 15 MiB.');
      const info={name:file.name,category:form.elements.category.value,ref:form.elements.ref.value};
      await shipmentResponse(await fetch(base,{method:'POST',headers:{'X-Logistics-Request':'1','X-File-Info':encodeURIComponent(JSON.stringify(info))},body:file}),'Upload document');
      count++;
     }
     status.textContent=count+' file(s) uploaded.';form.reset();
    }catch(err){
     status.textContent=count+' file(s) confirmed. Stopped at '+files[count]?.name+'. '+err.message+' Check the list before retrying remaining files.';
     form.elements.files.value='';
    }
    await refresh();
   });
  };
  list.onclick=e=>{
   const b=e.target.closest('[data-file-op]');if(!b)return;
   const op=b.dataset.fileOp;
   if(op==='archive'&&!confirm('Move this file to Archived files? Staff can restore it later.'))return;
   run(async()=>{
    try{
     await shipmentResponse(await fetch(base+'/'+b.dataset.id+'/'+op,{method:'POST',headers:{'X-Logistics-Request':'1'}}),'Update document');
     status.textContent=op==='archive'?'File archived.':'File restored.';
    }catch(err){status.textContent=err.message}
    await refresh();
   });
  };
 }
}
