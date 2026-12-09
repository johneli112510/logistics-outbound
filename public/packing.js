// Each allocation owns a single commercial quantity. Additional parts describe physical packages.
export function physicalParts(load) {
  return [load, ...(load.parts || [])];
}

export function packingBlocks(truck) {
  const blocks = [];
  let shared = new Map();
  for (const load of truck.loads) {
    if (load.parts?.length) {
      blocks.push({ multipart: true, rows: physicalParts(load).map(part => ({ load, part })) });
      shared = new Map();
      continue;
    }
    const key = load.pallet || Symbol();
    if (!shared.has(key)) {
      const block = { multipart: false, rows: [] };
      blocks.push(block);
      shared.set(key, block);
    }
    shared.get(key).rows.push({ load, part: load });
  }
  return blocks;
}
