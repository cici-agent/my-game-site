import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreMayorKey, visitMayor } from '../js/h/mayor.js';

function visit(overrides = {}) {
  const args = {
    state: { points: 0 }, day: 1, bag: { take: () => true, add: () => true },
    chest: { add: () => false }, random: () => 0,
    ...overrides,
  };
  return { state: args.state, result: visitMayor(args) };
}

test('chat and gift build friendship once per village day', () => {
  const { state } = visit();
  visit({ state });
  assert.equal(state.points, 1);
  const { result } = visit({ state, gift: 'egg' });
  assert.equal(result.seed, 'seed_radish');
  assert.equal(result.destination, '背包');
  assert.equal(state.points, 3);
  visit({ state, gift: 'egg', bag: { take: () => assert.fail('duplicate gift') } });
  assert.equal(visit({ state }).result.seed, undefined);
  visit({ state, day: 2, random: () => 0.9 });
  assert.equal(state.points, 4);
  assert.equal(visit({ state, day: 2 }).result.seed, undefined);
});

test('full inventory keeps the offer across reload and delivers it once', () => {
  const { state } = visit({ state: { points: 4 }, bag: { add: () => false } });
  const saved = JSON.parse(JSON.stringify(state));
  assert.equal(saved.pending, 'seed_radish');
  const { result } = visit({ state: saved, bag: { add: () => false }, chest: { add: (k, n) => k === 'seed_radish' && n === 2 } });
  assert.equal(result.destination, '菜园的箱子');
  assert.equal(saved.pending, undefined);
  assert.equal(visit({ state: saved }).result.seed, undefined);
});

test('ordinary items can be given, and missing items earn no friendship', () => {
  for (const gift of ['egg', 'leash', 'cagebird']) {
    const { result } = visit({ gift, bag: { take: (key, n) => key === gift && n === 1 } });
    assert.ok(result.accepted);
  }
  assert.deepEqual(visit({ gift: 'egg', bag: { take: () => false } }).state, { points: 0 });
});

test('mayor rejects a house key before consuming items or adding friendship', () => {
  const { state, result } = visit({
    gift: 'key',
    takeGift: () => assert.fail('key should stay with the player'),
  });
  assert.equal(result.accepted, false);
  assert.deepEqual(state, { points: 0 });
});

function legacyReturn(overrides = {}) {
  const empty = { count: () => 0, add: () => false };
  return {
    state: { points: 2, giftDay: 1 }, issued: true,
    bag: empty, chest: empty, houseStorage: [], ...overrides,
  };
}

test('the legacy key is returned once, with the garden chest as fallback', () => {
  const args = legacyReturn({ chest: { count: () => 0, add: (key, count) => key === 'key' && count === 1 } });
  assert.equal(restoreMayorKey(args).destination, '菜园的箱子');
  const reloaded = JSON.parse(JSON.stringify(args.state));
  assert.equal(restoreMayorKey({ ...args, state: reloaded }), null);
});

test('a pending key is kept until space is available', () => {
  const args = legacyReturn();
  assert.equal(restoreMayorKey(args).pending, true);
  assert.equal(args.state.keyReturnChecked, undefined);
  args.bag = { count: () => 0, add: (key, count) => key === 'key' && count === 1 };
  assert.equal(restoreMayorKey(args).destination, '背包');
});

test('keys in house storage and pending player gifts do not generate extra keys', () => {
  for (const args of [
    legacyReturn({ houseStorage: [{ count: key => key === 'key' ? 1 : 0 }] }),
    legacyReturn({ outgoing: { item: 'key' } }),
    legacyReturn({ state: { points: 0 } }),
  ]) {
    assert.deepEqual(restoreMayorKey(args), { destination: null });
    assert.equal(args.state.keyReturnChecked, true);
  }
});
