export const MISSIONS = [
  { event: 'plant', title: '种下第一批菜', hint: '选中种子，走到空菜地按 E 播种。', target: 1, reward: 1 },
  { event: 'water', title: '给菜浇水', hint: '选中浇水桶，给已经种了菜的地浇一次水。', target: 1, reward: 1 },
  { event: 'shoo', title: '赶走一只虫', hint: '到菜地找一只虫，选中手套按 E 赶走它。', target: 1, reward: 1 },
  { event: 'harvest', title: '第一次收成', hint: '等蔬菜成熟，选手套收获 5 个蔬菜。', target: 5, reward: 2, farmCoins: 6 },
  { event: 'water', distinct: 'bed', title: '照料三块菜地', hint: '给 3 块不同的、已经种了菜的地浇水。', target: 3, reward: 2, farmCoins: 8 },
  { event: 'harvest', distinct: 'crop', title: '尝试不同蔬菜', hint: '分别收获 3 种不同的蔬菜。', target: 3, reward: 3, farmCoins: 12 },
  { event: 'harvest', title: '满载而归', hint: '累计收获 30 个蔬菜。', target: 30, reward: 4, farmCoins: 20 },
  { event: 'refill', title: '小溪取水', hint: '消耗一点桶里的水，再到村西小溪装满。', target: 1, reward: 3, farmCoins: 10 },
  { event: 'catch', title: '河岸的收获', hint: '用鱼竿或渔网成功带回 3 只鱼、虾或螃蟹。', target: 3, reward: 4, farmCoins: 16 },
  { event: 'sell', title: '带菜去赶集', hint: '在商店卖出自己种的蔬菜，累计收入 60 菜币。', target: 60, reward: 5, farmCoins: 24 },
  { event: 'plant', distinct: 'crop', title: '四种种子', hint: '种下 4 种不同的蔬菜，小萝卜、生菜、胡萝卜和土豆都可以。', target: 4, reward: 5, farmCoins: 28 },
  { event: 'water', distinct: 'bed', title: '八块地都喝饱', hint: '给 8 块不同的、已经种了菜的地浇水。', target: 8, reward: 6, farmCoins: 36 },
  { epic: true, event: 'harvest', title: '丰收季', hint: '累计收获 60 个蔬菜。', target: 60, reward: 8, farmCoins: 50 },
  { epic: true, event: 'catch', title: '小河渔手', hint: '用鱼竿或渔网成功带回 10 只鱼、虾或螃蟹。', target: 10, reward: 9, farmCoins: 60 },
  { epic: true, event: 'sell', title: '畅销农户', hint: '在商店卖蔬菜，累计收入 180 菜币。', target: 180, reward: 11, farmCoins: 80 },
  { epic: true, event: 'harvest', title: '小镇大丰收', hint: '累计收获 120 个蔬菜。', target: 120, reward: 14, farmCoins: 100 },
];

export const freshMissions = () => ({ completed: 0, count: 0, seen: [] });

export function recordMission(state, event, details = {}) {
  const task = MISSIONS[state.completed];
  if (!task || event !== task.event || (event === 'water' && !details.crop)) return false;
  if (task.distinct) {
    const key = details[task.distinct];
    if (key == null || state.seen.includes(key)) return false;
    state.seen.push(key);
    state.count++;
  } else state.count += details.amount ?? 1;
  if (state.count >= task.target) {
    state.completed++;
    state.count = 0;
    state.seen = [];
  }
  return true;
}

export function restoreMissions(state, claimed) {
  if (!Number.isInteger(claimed) || claimed <= state.completed || claimed > MISSIONS.length) return false;
  Object.assign(state, { completed: claimed, count: 0, seen: [] });
  return true;
}


export function missionFarmReward(state, claimed) {
  const from = state.farmRewardedThrough || 0;
  if (!Number.isInteger(claimed) || claimed <= from || claimed > MISSIONS.length) return 0;
  state.farmRewardedThrough = claimed;
  return MISSIONS.slice(from, claimed).reduce((total, task) => total + (task.farmCoins || 0), 0);
}
