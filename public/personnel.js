// Share display names only. The Worker resolves addresses after the document is saved.
if(typeof document!=='undefined'&&document.body){
 const list=document.createElement('datalist');list.id='staff-choices';document.body.append(list);
 fetch('/api/automation?names=1').then(r=>r.ok?r.json():null).then(data=>{
  for(const name of data?.names||[]){const option=document.createElement('option');option.value=name;list.append(option)}
 }).catch(()=>{});
}
