import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerGifts } from '../js/h/player-gifts.js';

function fixture() {
  let stock = 4, backpackRoom = 0, chestRoom = 0, status = 'sent';
  const inbox = [], requests = [];
  const makeBag = (side, room) => ({
    room: () => room(),
    add(item, amount) {
      if (room() < amount) return false;
      requests.push([side, item, amount]);
      if (side === 'bag') stock += amount;
      return true;
    },
    take(item, amount) {
      if (stock < amount) return false;
      stock -= amount;
      return true;
    },
  });
  const garden = {
    playerGifts: { outgoing: null, receipts: {} },
    bag: makeBag('bag', () => backpackRoom), chest: makeBag('chest', () => chestRoom),
    saveVisit() {},
  };
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    limit() { return { data: inbox }; },
  };
  const client = {
    from() { return query; },
    rpc(name, args) {
      requests.push([name, args]);
      return name === 'send_homestead_player_gift' ? { data: status } : { data: true };
    },
  };
  const gifts = createPlayerGifts({
    client, userId: 'sender', garden, device: 'device',
    itemInfo: () => ({ name: '小萝卜', icon: '🌱' }),
    notify() {}, changed() {},
  });
  return {
    gifts, inbox, requests, garden, stock: () => stock, setStatus: v => { status = v; },
    setRoom: (bag, chest) => { backpackRoom = bag; chestRoom = chest; },
  };
}

test('outgoing item is reserved once and retries reuse the same gift ID', async () => {
  const f = fixture();
  assert.ok(f.gifts.stage('neighbor', 'radish', 2));
  assert.equal(f.stock(), 2);
  assert.equal(f.gifts.stage('neighbor', 'radish', 1), false);
  f.setStatus(null);
  await f.gifts.update();
  assert.ok(f.gifts.pending);
  f.setStatus('sent');
  await f.gifts.update();
  assert.equal(f.gifts.pending, false);
  assert.equal(f.requests[0][1].gift_id, f.requests[1][1].gift_id);
  assert.equal(f.stock(), 2);
});

test('incoming gifts wait for room, can go to the chest, and do not repeat after retry', async () => {
  const f = fixture();
  f.inbox.push({ id: 'incoming', item: 'radish', amount: 3, sender_name: 'Neighbor' });
  await f.gifts.update();
  assert.equal(f.requests.length, 0);
  f.setRoom(0, 10);
  await f.gifts.update();
  await f.gifts.update();
  assert.equal(f.requests.filter(r => r[0] === 'chest').length, 1);
  assert.ok(f.garden.playerGifts.receipts.incoming);
});

test('sending website coins does not take from the garden backpack', async () => {
  const f = fixture();
  assert.equal(f.gifts.stage('sender', null, 2), false);
  assert.ok(f.gifts.stage('neighbor', null, 2));
  await f.gifts.update();
  assert.equal(f.stock(), 4);
  assert.equal(f.requests[0][1].gift_item, null);
  assert.equal(f.requests[0][1].gift_amount, 2);
});
