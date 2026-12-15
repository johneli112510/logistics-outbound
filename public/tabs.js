// Develop by eligioardales.app
// Panels stay mounted, including file inputs, form ownership and lazy-loading listeners.
const activatePanel=new WeakMap(),wired=new WeakSet();
let serial=0;
export function revealField(element){
 const path=[];
 for(let p=element;p;p=p.parentElement)path.unshift(p);
 for(const p of path){
  activatePanel.get(p)?.();
  if(p.tagName==='DETAILS')p.open=true;
 }
}
export function nextIndex(key,current,count){
 if(key==='Home')return 0;
 if(key==='End')return count-1;
 if(key==='ArrowLeft')return (current+count-1)%count;
 if(key==='ArrowRight')return (current+1)%count;
 return -1;
}
export function tabs(host,title,items,state={},key=title,anchor,onSelect){
 if(!host?.ownerDocument)return;
 const doc=host.ownerDocument;
 const rows=items.filter(row=>row?.[1]);
 if(!rows.length)return;
 const nav=doc.createElement('div');
 nav.className='section-tabs';
 nav.setAttribute('role','tablist');
 nav.setAttribute('aria-label',title);
 const before=anchor||rows[0][1];
 before.before(nav);
 const buttons=rows.map(([caption,panel,value],i)=>{
  const id='desk-tab-'+(++serial);
  const tab=doc.createElement('button');
  tab.type='button';tab.textContent=caption;tab.id=id;
  panel.id ||= id+'-panel';
  panel.classList.add('section-pane');
  panel.setAttribute('role','tabpanel');
  panel.tabIndex=0;
  panel.setAttribute('aria-labelledby',id);
  tab.setAttribute('role','tab');
  tab.setAttribute('aria-controls',panel.id);
  tab.onclick=()=>select(i);
  tab.onkeydown=event=>{
   const next=nextIndex(event.key,i,rows.length);
   if(next<0)return;
   event.preventDefault();select(next);buttons[next].focus();
  };
  activatePanel.set(panel,()=>select(i));
  if(!wired.has(panel)){
   wired.add(panel);
   panel.addEventListener('invalid',event=>{
    const form=event.target.form;
    if(!form||Array.from(form.elements).find(x=>x.willValidate&&!x.validity.valid)===event.target)revealField(event.target);
   },true);
  }
  nav.append(tab);
  return tab;
 });
 function select(index){
  state[key]=rows[index][2]??rows[index][0];
  rows.forEach(([,panel],i)=>{
   const active=index===i;
   buttons[i].setAttribute('aria-selected',String(active));
   buttons[i].tabIndex=active?0:-1;
   panel.hidden=!active;
   if(panel.tagName==='DETAILS')panel.open=active;
  });
  onSelect?.(rows[index][1]);
 }
 select(Math.max(0,rows.findIndex(([label,,value])=>(value??label)===state[key])));
}
export function labelOf(node){
 return node.querySelector('summary,legend,h2')?.textContent.trim().split(' · ')[0]||'Details';
}
export const direct=(host,selector)=>Array.from(host.children).filter(el=>el.matches(selector));
export function group(host,title,selector,state,key){
 if(!host?.ownerDocument)return;
 tabs(host,title,direct(host,selector).map(el=>[labelOf(el),el]),state,key);
}
