import test from 'node:test';
import assert from 'node:assert/strict';
import { villageWalk } from '../js/h/dog-walk.js';

test('the village walk detours across the bridge and keeps off private plots', () => {
  const canWalk = (x, z) => {
    if (Math.abs(x) > 24 || Math.abs(z) > 24) return false;
    if (x >= 8 && x <= 12 && z >= 4 && z <= 10) return false;
    return Math.abs(x) > 3 || Math.abs(z - 14) <= 1;
  };
  const route = villageWalk({ x: -16, z: 0 }, { x: 16, z: 0 }, canWalk, (_, z) => z === 14);
  assert.deepEqual(route[0], { x: -16, z: 0 });
  assert.deepEqual(route.at(-1), { x: 16, z: 0 });
  assert.ok(route.some(({ x, z }) => x === 0 && z === 14));
  assert.ok(route.every(({ x, z }, i) => {
    const previous = route[i - 1];
    return canWalk(x, z) && (!previous || canWalk((x + previous.x) / 2, (z + previous.z) / 2));
  }));
});

test('the attendant stays put when no walkable crossing is available', () => {
  const canWalk = (x, z) => Math.abs(x) > 4 && Math.abs(x) < 20 && Math.abs(z) < 20;
  assert.deepEqual(villageWalk({ x: -12, z: 0 }, { x: 12, z: 0 }, canWalk, () => false), []);
});
