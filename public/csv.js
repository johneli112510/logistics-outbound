export const columns=['ref','description','hs','origin','uom','qty','price'];
export function importLines(text){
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
  const names=rows.shift()||[];if(new Set(names).size!==names.length||columns.some(k=>!names.includes(k)))throw Error('CSV must include '+columns.join(', '));
  if(!rows.length||rows.length>200)throw Error('Import 1–200 lines');
  return rows.map((r,i)=>{if(r.length!==names.length)throw Error('Wrong number of fields on line '+(i+2));return Object.fromEntries(columns.map(k=>[k,r[names.indexOf(k)]]))})
}
