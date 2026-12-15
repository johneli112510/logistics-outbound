// Develop by eligioardales.app
// Prepare optional modules even on a fresh database before referencing their tables.
export async function ensureLinks(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS logistics_quotes (id TEXT PRIMARY KEY,kind TEXT,revision INTEGER,updated TEXT,body TEXT NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS customs_cases (id TEXT PRIMARY KEY,ref TEXT UNIQUE COLLATE NOCASE, revision INTEGER NOT NULL,updated TEXT,body TEXT NOT NULL)').run();
}
export function unlinked(direction,permanent=false){
 const active=permanent?'':" AND json_extract(body,'$.deleted') IS NULL";
 const relation=direction==='inbound'?"json_extract(body,'$.kind')='Inbound'":"json_extract(body,'$.kind') IN ('Outbound','Local')";
 return `NOT EXISTS(SELECT 1 FROM customs_cases WHERE json_extract(body,'$.link')=? AND ${relation}${active})
 AND NOT EXISTS(SELECT 1 FROM logistics_quotes WHERE kind='quote' AND json_extract(body,'$.${direction}')=?${active})`;
}
export function liveParent(r){
 const id=r.inbound||r.outbound||r.link;
 if(!id)return {sql:'1',args:[]};
 const table=r.inbound||r.kind==='Inbound'?'inbound_shipments':'shipments';
 return {sql:`EXISTS(SELECT 1 FROM ${table} WHERE id=? AND json_extract(body,'$.deleted') IS NULL)`,args:[id]};
}
