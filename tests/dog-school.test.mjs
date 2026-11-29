import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASS_PRICE, classDay, enrollSwimming, finishSwimmingClass, settleSwimmingDays } from '../js/h/dog-school.js';

const day = 86400000;
const start = Date.parse('2026-11-29T09:00:00+08:00');
const wallet = { spend: n => n === CLASS_PRICE };

test('a missed day uses one booked class without adding progress', () => {
  const dog = { has: true };
  assert.ok(enrollSwimming(dog, start, wallet, () => .5));
  assert.equal(dog.swimGoal, 10);
  assert.equal(enrollSwimming(dog, start, wallet), false);
  finishSwimmingClass(dog, true);
  settleSwimmingDays(dog, start + 2 * day, start);
  assert.equal(dog.swimPack.day, classDay(start + 2 * day));
  assert.equal(dog.swimPack.left, 3);
  assert.equal(dog.swimClasses, 1);
  settleSwimmingDays(dog, start + 5 * day, start);
  assert.equal(dog.swimPack, null);
  assert.ok(enrollSwimming(dog, start + 5 * day, wallet));
  assert.equal(dog.swimClasses, 1);
});

test('boarding covers only eligible dates, even while offline', () => {
  const dog = { has: true, boarding: { since: start + day, until: start + 3 * day } };
  enrollSwimming(dog, start, wallet, () => 0);
  settleSwimmingDays(dog, start + 5 * day, start);
  assert.equal(dog.swimClasses, 3);
  assert.equal(dog.swimPack, null);
  enrollSwimming(dog, start + 5 * day, wallet);
  for (let i = 0; i < 5; i++) finishSwimmingClass(dog, true);
  assert.equal(dog.swimClasses, 8);
  assert.equal(dog.swims, true);
  assert.equal(dog.swimPack, null);
});

test('a second package cannot add another class on the same day', () => {
  const dog = { has: true };
  enrollSwimming(dog, start, wallet, () => .99);
  for (let i = 0; i < 5; i++) finishSwimmingClass(dog, true);
  assert.ok(enrollSwimming(dog, start + 4 * day, wallet));
  assert.equal(dog.swimPack.day, classDay(start + 5 * day));
  assert.equal(dog.swimGoal, 12);
});
