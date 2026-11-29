import test from 'node:test';
import assert from 'node:assert/strict';
import { spendElectricity } from '../js/h/electricity.js';

test('prepaid electricity drains for each bulb lit and stops at zero', () => {
  assert.equal(spendElectricity(2, 1, 3600), 1.5);
  assert.equal(spendElectricity(2, 2, 3600), 1);
  assert.equal(spendElectricity(1, 2, 3900), 0);
});

test('an empty house with lights switched off uses no electricity', () => {
  assert.equal(spendElectricity(4, 0, 10 * 3600), 4);
  assert.equal(spendElectricity(4, 2, -120), 4);
});
