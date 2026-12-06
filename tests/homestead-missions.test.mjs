import test from 'node:test';
import assert from 'node:assert/strict';
import { freshMissions, recordMission, restoreMissions, missionFarmReward, MISSIONS } from '../js/h/missions.js';

test('starter missions progress in order and watering empty soil does not count', () => {
  const state = freshMissions();
  assert.equal(recordMission(state, 'water', { crop: 'radish' }), false);
  assert.ok(recordMission(state, 'plant'));
  assert.equal(recordMission(state, 'water'), false);
  assert.ok(recordMission(state, 'water', { crop: 'radish' }));
  assert.ok(recordMission(state, 'shoo'));
  assert.equal(state.completed, 3);
  assert.equal(MISSIONS.slice(0, 3).reduce((sum, item) => sum + item.reward, 0), 3);
});

test('advanced watering and harvest tasks track distinct beds and crops', () => {
  const state = { ...freshMissions(), completed: 4 };
  const water = bed => recordMission(state, 'water', { crop: 'radish', bed });
  assert.ok(water(1)); assert.equal(water(1), false);
  assert.ok(water(2)); assert.ok(water(3));
  assert.equal(state.completed, 5);
  const harvest = crop => recordMission(state, 'harvest', { crop, amount: 5 });
  assert.ok(harvest('radish')); assert.equal(harvest('radish'), false);
  assert.ok(harvest('lettuce')); assert.ok(harvest('carrot'));
  assert.equal(state.completed, 6);
  assert.ok(recordMission(state, 'harvest', { amount: 30 }));
  assert.equal(state.completed, 7);
});

test('account claims restore missing local progress without rolling it back', () => {
  const state = freshMissions();
  assert.ok(restoreMissions(state, 3));
  assert.equal(restoreMissions(state, 2), false);
  assert.equal(state.completed, 3);
});


test('new epic missions follow the original seven with larger, one-time farm rewards', () => {
  assert.equal(MISSIONS.length, 16);
  assert.equal(MISSIONS.filter(task => task.epic).length, 4);
  assert.equal(MISSIONS.at(-1).reward, 14);
  assert.equal(MISSIONS.at(-1).farmCoins, 100);
  const state = freshMissions();
  assert.equal(missionFarmReward(state, 7), 46);
  assert.equal(missionFarmReward(state, 7), 0);
  assert.equal(missionFarmReward(state, 16), 404);
});
