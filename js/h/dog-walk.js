const CELL = 2;
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
const gridKey = (x, z) => x * 1000 + z;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function villageWalk(start, destination, canWalk, onPath) {
  const allowed = new Map();
  function clear(x, z) {
    const key = gridKey(x, z);
    if (!allowed.has(key)) allowed.set(key, canWalk(x * CELL, z * CELL));
    return allowed.get(key);
  }
  function anchor(point) {
    const cx = Math.round(point.x / CELL), cz = Math.round(point.z / CELL);
    let best = Infinity, nearest = null;
    for (let x = cx - 4; x <= cx + 4; x++) {
      for (let z = cz - 4; z <= cz + 4; z++) {
        const d = Math.hypot(x * CELL - point.x, z * CELL - point.z);
        if (d < best && clear(x, z)) { best = d; nearest = { x, z }; }
      }
    }
    return nearest;
  }
  const from = anchor(start), to = anchor(destination);
  if (!from || !to) return [];
  const buckets = new Map();
  let priority = Infinity;
  function queue(node) {
    const rank = Math.ceil(node.cost + distance(node, to));
    if (!buckets.has(rank)) buckets.set(rank, []);
    buckets.get(rank).push(node);
    priority = Math.min(rank, priority);
  }
  const best = new Map([[gridKey(from.x, from.z), 0]]);
  queue({ ...from, cost: 0, prev: null });
  for (let i = 0; buckets.size && i < 18000; i++) {
    while (!buckets.has(priority)) priority++;
    const bucket = buckets.get(priority), node = bucket.pop();
    if (!bucket.length) buckets.delete(priority);
    if (node.cost > best.get(gridKey(node.x, node.z))) continue;
    if (node.x === to.x && node.z === to.z) {
      const path = [];
      for (let point = node; point; point = point.prev) path.push({ x: point.x * CELL, z: point.z * CELL });
      return path.reverse();
    }
    for (const [dx, dz] of DIRECTIONS) {
      const x = node.x + dx, z = node.z + dz, key = gridKey(x, z);
      const cost = node.cost + Math.hypot(dx, dz) * (onPath(x * CELL, z * CELL) ? 1 : 1.16);
      if ((best.get(key) ?? Infinity) <= cost || !clear(x, z)) continue;
      if (!canWalk((node.x + dx / 2) * CELL, (node.z + dz / 2) * CELL)) continue;
      best.set(key, cost);
      queue({ x, z, cost, prev: node });
    }
  }
  return [];
}
