-- Read-only. Scopes use zero-based truck positions. A header covers all trucks.
WITH kinds(field,kind) AS (VALUES ('packingNo',1),('invoiceNo',2),('receiptNo',3)),
live AS (SELECT id,body FROM shipments WHERE json_extract(body,'$.deleted') IS NULL),
refs(kind,number,shipment,scope) AS (
 SELECT k.kind,trim(json_extract(s.body,'$.'||k.field)),s.id,
 coalesce((SELECT group_concat(key,',') FROM json_each(s.body,'$.trucks')),'header')
 FROM live s,kinds k
 UNION ALL
 SELECT k.kind,trim(json_extract(t.value,'$.'||k.field)),s.id,CAST(t.key AS TEXT)
 FROM live s,json_each(s.body,'$.trucks') t,kinds k
 UNION ALL
 SELECT kind,trim(number),shipment,scope FROM print_register
), owners AS (
 SELECT DISTINCT kind,upper(number) AS ref,shipment,scope FROM refs WHERE number<>''
)
SELECT CASE kind WHEN 1 THEN 'Packing list' WHEN 2 THEN 'Invoice' ELSE 'Receipt' END AS document,
 ref, count(*) AS owners, group_concat(shipment||' ['||scope||']',' / ') AS locations
FROM owners GROUP BY kind,ref HAVING count(*)>1 ORDER BY kind,ref;
