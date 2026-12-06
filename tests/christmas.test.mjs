import test from 'node:test';
import assert from 'node:assert/strict';
import { christmasDate, visitSanta, deliverSantaGift } from '../js/h/christmas-calendar.js';
const at = s => christmasDate(Date.parse(s+'+08:00'));
const eve = at('2026-12-24T23:59:59'), christmas = at('2026-12-25T00:00:00');
test('real village midnight starts Christmas and ends visits',()=>{
  assert.equal(eve.eve,true); assert.equal(christmas.eve,false);
  assert.equal(eve.snow,true); assert.equal(christmas.snow,true);
  assert.equal(at('2026-12-26T00:00:00').snow,false);
  assert.equal(at('2027-01-01T00:00:00').festive,false);
});
test('visit survives reload; delivery is once only, with room in either inventory',()=>{
  let record={}; const slots=[];
  const bag={add:()=>false},chest={add:(key,n)=>{slots.push([key,n]);return true;}};
  assert.equal(deliverSantaGift(record,christmas,bag,chest),'');
  assert.equal(visitSanta(record,eve),true);assert.equal(visitSanta(record,eve),false);
  assert.equal(deliverSantaGift(record,eve,bag,chest),'');
  record=JSON.parse(JSON.stringify(record));
  assert.equal(deliverSantaGift(record,christmas,bag,bag),'');
  assert.equal(deliverSantaGift(record,at('2027-01-02T12:00:00'),bag,chest),'箱子');
  assert.equal(deliverSantaGift(record,christmas,bag,chest),'');
  assert.deepEqual(slots,[['christmas_star',1]]);
  assert.equal(visitSanta(record,at('2027-12-24T10:00:00')),true);
  assert.equal(deliverSantaGift(record,at('2027-12-25T10:00:00'),chest,bag),'背包');
});
