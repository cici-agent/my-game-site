export function createPlayerGifts({ client, userId, garden, birds, device, itemInfo, notify, changed }) {
  const state = garden.playerGifts;
  let syncing = false, syncAgain = false;
  const label = (item, amount) => item ? amount + ' 个' + itemInfo(item).name : amount + ' 枚金币';
  function stage(target, item, amount) {
    if (state.outgoing || !Number.isSafeInteger(amount) || amount < 1 || target === userId) return false;
    let details = null;
    if (item === 'cagebird') {
      details = birds.caged.slice(-amount).map(({kind, love, born}) => ({kind, love, born}));
      if (details.length !== amount) return false;
    }
    if (item && !garden.bag.take(item, amount)) return false;
    state.outgoing = { id: crypto.randomUUID(), target, item, amount, details };
    garden.saveVisit();
    changed();
    return true;
  }
  async function send() {
    const gift = state.outgoing;
    if (!gift) return;
    if (gift.details) birds.transferCaged('sent:' + gift.id, -gift.amount);
    const { data, error } = await client.rpc('send_homestead_player_gift', {
      gift_id: gift.id, target: gift.target, gift_item: gift.item, gift_amount: gift.amount, gift_details: gift.details,
    });
    if (error || !['sent', 'invalid', 'unavailable', 'insufficient'].includes(data)) return;
    if (data !== 'sent' && gift.item) {
      if (!garden.bag.add(gift.item, gift.amount) && !garden.chest.add(gift.item, gift.amount)) {
        notify('🎁 请腾出背包或箱子空间，以便退回未送出的礼物。');
        return;
      }
      if (gift.details) birds.transferCaged('refund:' + gift.id, gift.details);
    }
    state.outgoing = null;
    garden.saveVisit();
    changed();
    notify(data === 'sent' ? '🎁 已送出 ' + label(gift.item,gift.amount)
      : data === 'insufficient' ? '🪙 金币余额不足。' : '🎁 礼物未送出。');
  }
  async function mark(row, finish) {
    const { data, error } = await client.rpc('receive_homestead_player_gift', { gift_id: row.id, receiving_device: device, finish });
    return !error && data === true;
  }
  async function receive() {
    const { data, error } = await client.from('homestead_player_gifts')
      .select('id,sender_name,item,amount,details').eq('received', false).order('created_at').limit(30);
    if (error || !data) return;
    for (const gift of data) {
      const { item, amount, details, sender_name: sender } = gift;
      const id = gift.id;
      const previous = state.receipts[id];
      if (previous) {
        if (previous.birds) birds.transferCaged('received:' + id, previous.birds);
        await mark(gift, true);
        continue;
      }
      if (item && itemInfo(item).icon === '❓') continue;
      if (item === 'cagebird' && (!Array.isArray(details) || details.length !== amount ||
          details.some(b => !b || !Number.isSafeInteger(b.kind) || !birds.KINDS[b.kind] || !Number.isFinite(b.born) ||
            !Number.isFinite(b.love) || b.love < 0 || b.love > 100))) continue;
      if (item && Math.max(garden.bag.room(item), garden.chest.room(item)) < amount) continue;
      if (!await mark(gift, false)) continue;
      const place = item ? garden.bag.add(item, amount) ? '背包' : garden.chest.add(item, amount) ? '家里的箱子' : '' : '金币余额';
      if (!place) continue;
      state.receipts[id] = { birds: item === 'cagebird' ? details : null };
      garden.saveVisit();
      if (item === 'cagebird') birds.transferCaged('received:' + id, details);
      await mark(gift, true);
      changed();
      notify('🎁 ' + sender + '送来 ' + label(item, amount) + '，已放入' + place + '。');
    }
  }
  return {
    stage,
    get pending() { return !!state.outgoing; },
    async update() {
      if (syncing) { syncAgain = true; return; }
      syncing = true;
      try { await send(); await receive(); }
      catch { /* A saved gift can be retried after the connection returns. */ }
      finally {
        syncing = false;
        if (syncAgain) { syncAgain = false; void this.update(); }
      }
    },
  };
}
