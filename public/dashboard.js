// Develop by eligioardales.app
import {buildViews,labels,cells,headings,link,schedule} from './board-model.js';
import {esc} from './documents.js';
import {dubaiTime} from './dates.js';
import {sheet,excelBook} from './summary-excel.js';
const $=id=>document.getElementById(id);
const cards={openOut:'Open deliveries',main:'Main trucks',sample:'Sample trucks',openIn:'Open inbound',review:'Quote reviews',alerts:'Customs alerts'};
const tabs={focus:'Priorities',outbound:'All deliveries',inbound:'All inbound',providers:'All quotations',customs:'Customs cases'};
const names={...cards,...tabs};
let all=[],day='',view='focus',page=0,shown=[],loaded=false,stamp='';
const per=25;
function select(key){
 view=key;page=0;$('status').value='';$('period').value='';render();
}
function render(){
 if(!loaded)return;
 const v=buildViews(all,day,$('search').value);
 const projects=new Set(v.openOut.map(r=>r.root)).size;
 const notes={openOut:projects+(projects===1?' project':' projects'),main:v.main.filter(r=>r.stage==='Detained').length+' detained',sample:'Sample-only loads',openIn:v.openIn.filter(r=>r.flag==='Overdue').length+' overdue',review:'Submitted',alerts:'Individual reminders'};
 $('cards').innerHTML=Object.entries(cards).map(([k,title])=>'<button data-view="'+k+'" aria-pressed="'+(k===view)+'"><span>'+title+'</span><b>'+v[k].length+'</b><small>'+notes[k]+'</small></button>').join('');
 $('views').innerHTML=Object.entries(tabs).map(([k,title])=>'<button data-view="'+k+'" aria-pressed="'+(k===view)+'">'+title+' · '+v[k].length+'</button>').join('');
 const noDeadlines=['providers','review','customs'].includes(view);
 $('period').querySelector('option:nth-child(2)').disabled=noDeadlines;
 if(noDeadlines&&$('period').value==='Overdue')$('period').value='';
 const rows=v[view],status=$('status').value,period=$('period').value;
 const states=[...new Set(rows.map(r=>r.stage).filter(Boolean))].sort();
 $('status').replaceChildren(new Option('All statuses',''),...states.map(s=>new Option(s,s,false,s===status)));
 shown=rows.filter(r=>(!$('status').value||r.stage===$('status').value)&&(!period||(period==='Overdue'?r.date&&r.date<day&&r.flag!=='Closed'&&r.kind!=='providers'&&(r.kind!=='customs'||r.action==='Deadline'):schedule(r.date,day)===period)));
 const pages=Math.max(1,Math.ceil(shown.length/per));
 page=Math.min(page,pages-1);
 $('title').textContent=names[view];$('count').textContent=shown.length+' of '+rows.length+' records';
 $('hint').textContent=({focus:'Open deliveries and arrivals due within 7 days, overdue or missing dates, detained loads, submitted quotes and customs reminders.',main:'Undelivered main trucks, including mixed loads. Each row is a truck assigned to a delivery.',sample:'Undelivered sample trucks only. Numbering is separate from main trucks.',alerts:'One row per reminder. Multiple reminders may belong to one case.',customs:'Active cases only. Dates are movement dates. Open Customs alerts for task deadlines.',providers:'Quotation dates show the last update. Provider directory entries are excluded.',review:'Submitted quotations awaiting review. Dates show the last update.',inbound:'Shipment records only. Imported tracker entries remain separate.',openIn:'Expected and partially received shipments, by arrival date.'})[view]||'One row per delivery. Dates use earliest planned truck dispatch or expected arrival in transit.';
 $('rows').innerHTML=shown.slice(page*per,(page+1)*per).map(r=>{
  const [module,ref,project,detail,stage,action,date,flag,owner]=cells(r).map(esc);
  const tone=['Overdue','Detained','Rejected','On hold'].includes(flag)?'late':['Due today','Today','Review'].includes(flag)?'due':'';
  return '<tr><td><a href="'+esc(link(r))+'">'+ref+'</a><small>'+module+'</small></td><td>'+project+'<small>'+detail+'</small></td><td>'+stage+'</td><td>'+(date||'—')+'<small>'+action+'</small></td><td><span class="flag '+tone+'">'+flag+'</span></td><td>'+(owner||'—')+'</td></tr>';
 }).join('')||'<tr><td colspan="6">No matching records in this view.</td></tr>';
 $('prev').disabled=page===0;$('next').disabled=page>=pages-1;$('page').textContent='Page '+(page+1)+' of '+pages;
 $('download').disabled=!shown.length;
}
for(const id of ['cards','views'])$(id).onclick=e=>{const key=e.target.closest('button')?.dataset.view;if(key)select(key)};
$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};
for(const id of ['search','status','period'])$(id).oninput=()=>{page=0;render()};
$('reset').onclick=()=>{$('search').value='';select(view)};
$('download').onclick=()=>{
 try{
 const tab=sheet(names[view],'Dubai '+stamp+' · '+shown.length+' filtered records',headings,[18,26,36,38,21,18,18,22,26,22,24],shown.map(cells),headings.map(()=>0),2);
 const a=document.createElement('a');a.href=URL.createObjectURL(excelBook([[names[view],tab]]));a.download='Dashboard-'+view+'-'+day.split('-').reverse().join('-')+'.xlsx';
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }catch{$('error').textContent='Export failed. Reduce the selection and retry.'}
};
async function refresh(){
 if($('refresh').disabled)return;
 $('refresh').disabled=true;$('error').textContent='';$('stamp').textContent='Refreshing saved records…';
 try{
  const sets=await Promise.all(Object.keys(labels).map(async kind=>{
   const rows=[];let after='',date;
   do{
    const response=await fetch('/api/dashboard?module='+kind+'&after='+encodeURIComponent(after),{cache:'no-store'});
    if(!response.ok)throw Error(labels[kind]+' could not load.');
    const data=await response.json();if(date&&data.day!==date)throw Error('Dubai date changed.');
    date=data.day;rows.push(...data.rows);after=data.next;
   }while(after);
   return {rows,date};
  }));
  if(sets.some(s=>s.date!==sets[0].date))throw Error('Dubai date changed.');
  day=sets[0].date;all=sets.flatMap(s=>s.rows);stamp=dubaiTime(new Date());loaded=true;
  $('stamp').textContent='Updated '+stamp+' Dubai · Saved records only';render();
 }catch(e){$('stamp').textContent=loaded?'Showing previous results from '+stamp+' Dubai':'Dashboard unavailable';$('error').textContent=e.message+' Refresh to retry.'}
 finally{$('refresh').disabled=false}
}
$('refresh').onclick=refresh;refresh();
