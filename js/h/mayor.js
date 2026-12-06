// 关系和背包一起保存在同一份家园存档里。
const SEEDS = ['seed_radish', 'seed_lettuce', 'seed_carrot'];
const ERRANDS = [
  { crop: 'radish', count: 3, reward: 9 },
  { crop: 'lettuce', count: 3, reward: 12 },
  { crop: 'carrot', count: 3, reward: 15 },
];

export function mayorErrand(state, day) {
  if (state.errandDoneDay === day) return null;
  return ERRANDS[(state.errandDay ?? day) % ERRANDS.length];
}

export function doMayorErrand({ state, day, bag, wallet }) {
  const errand = mayorErrand(state, day);
  if (!errand) return 'completed';
  if (state.errandDay == null) {
    state.errandDay = day;
    return 'accepted';
  }
  if (!bag.take(errand.crop, errand.count)) return 'missing';
  delete state.errandDay;
  state.errandDoneDay = day;
  state.points++;
  wallet.add(errand.reward);
  return 'delivered';
}

export const canGiveMayorItem = key => key !== 'key';

export function restoreMayorKey({ state, issued, bag, chest, houseStorage, outgoing }) {
  if (state.keyReturnChecked) return null;
  // 旧存档只记录赠礼日。已有钥匙或正在给别的玩家寄钥匙时无需补发。
  if (!issued || state.giftDay == null || outgoing?.item === 'key' ||
      [bag, chest, ...houseStorage].some(box => box.count('key') > 0)) {
    state.keyReturnChecked = true;
    return { destination: null };
  }
  const destination = bag.add('key', 1) ? '背包' : chest.add('key', 1) ? '菜园的箱子' : null;
  if (destination) state.keyReturnChecked = true;
  return { destination, pending: !destination };
}

export function visitMayor({ state, bag, chest, day, gift, takeGift = key => bag.take(key, 1), random = Math.random }) {
  let accepted = false;
  if (gift) {
    if (!canGiveMayorItem(gift)) return { accepted: false, message: '家门钥匙要自己留着，镇长不会收。' };
    if (state.giftDay === day) return { message: '今天已经收过你的心意啦，留些好东西给自己。' };
    if (!takeGift(gift)) return { message: '咦，这件礼物好像没带在身上。' };
    state.giftDay = day;
    accepted = true;
    state.points += 2;
  } else if (state.chatDay !== day) {
    state.chatDay = day;
    state.points++;
  }

  if (!state.pending && state.points >= 3 && state.rollDay !== day) {
    state.rollDay = day;
    if (random() < 0.4) state.pending = SEEDS[Math.floor(random() * SEEDS.length)];
  }
  if (state.pending) {
    const seed = state.pending;
    const destination = bag.add(seed, 2) ? '背包' : chest.add(seed, 2) ? '菜园的箱子' : '';
    if (destination) {
      delete state.pending;
      state.rollDay = day;
      return { accepted, seed, destination };
    }
    return { accepted, message: '我给你留了两包种子。背包和箱子都放不下，腾出地方再来拿吧。' };
  }
  return { accepted };
}
