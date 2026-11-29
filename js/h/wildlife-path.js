const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function wildlifePath(from, to, blocked) {
  function clear(a, b) {
    const splits = Math.max(1, Math.ceil(distance(a, b) / 1.25));
    for (let step = 1; step <= splits; step++) {
      const f = step / splits;
      if (blocked(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f)) return false;
    }
    return true;
  }
  if (clear(from, to)) return [to];
  const span = distance(from, to);
  if (!span) return [];
  const nx = (to.z - from.z) / span, nz = (from.x - to.x) / span;
  for (const offset of [8, -8, 16, -16, 28, -28, 44, -44]) {
    const a = { x: from.x + nx * offset, z: from.z + nz * offset, y: from.y };
    const b = { x: to.x + nx * offset, z: to.z + nz * offset, y: to.y };
    if (clear(from, a) && clear(a, b) && clear(b, to)) return [a, b, to];
  }
  return [];
}
