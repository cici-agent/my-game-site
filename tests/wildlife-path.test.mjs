import test from 'node:test';
import assert from 'node:assert/strict';
import { wildlifePath } from '../js/h/wildlife-path.js';

test('a low flight detours around a house instead of flying through it', () => {
  const blocked = (x, z) => Math.abs(x) < 4 && Math.abs(z) < 4;
  const from = { x: -12, z: 0, y: 1 }, to = { x: 12, z: 0, y: 1 };
  const route = wildlifePath(from, to, blocked);
  assert.equal(route.length, 3);
  assert.equal(route.at(-1), to);
  const points = [from, ...route];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    for (let j = 0; j <= 40; j++) {
      const f = j / 40;
      assert.equal(blocked(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f), false);
    }
  }
});

test('the route rejects a landing point inside a house', () => {
  const blocked = (x, z) => Math.abs(x) < 4 && Math.abs(z) < 4;
  assert.deepEqual(wildlifePath({ x: -12, z: 0, y: 1 }, { x: 1, z: 1, y: 1 }, blocked), []);
});
