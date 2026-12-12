// Develop by eligioardales.app
// Calendar dates are never shifted by the viewer's time zone.
export function displayDate(value){
 if(!value)return '';
 return String(value).replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3/$2/$1');
}
export function isoDate(value){
 if(!value)return '';
 const match=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
 if(!match)return null;
 const iso=match[3]+'-'+match[2]+'-'+match[1];
 const date=new Date(iso+'T00:00:00Z');
 return match[3]!=='0000'&&Number.isFinite(date.getTime())&&date.toISOString().startsWith(iso)?iso:null;
}
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dubai',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function dubaiTime(value){
 if(!value)return '';
 const d=new Date(value);
 if(!Number.isFinite(d.getTime()))return '';
 const p=Object.fromEntries(clock.formatToParts(d).map(({type,value})=>[type,value]));
 return p.day+'/'+p.month+'/'+p.year+' '+p.hour+':'+p.minute;
}
