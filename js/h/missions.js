export const MISSIONS = [
  { event: 'plant', title: '种下第一批菜', hint: '选中种子，走到空菜地按 E 播种。', target: 1, reward: 1 },
  { event: 'water', title: '给菜浇水', hint: '选中浇水桶，给已经种了菜的地浇一次水。', target: 1, reward: 1 },
  { event: 'shoo', title: '赶走一只虫', hint: '到菜地找一只虫，选中手套按 E 赶走它。', target: 1, reward: 1 },
  { event: 'harvest', title: '第一次收成', hint: '等蔬菜成熟，选手套收获 5 个蔬菜。', target: 5, reward: 2 },
  { event: 'water', distinct: 'bed', title: '照料三块菜地', hint: '给 3 块不同的、已经种了菜的地浇水。', target: 3, reward: 2 },
  { event: 'harvest', distinct: 'crop', title: '尝试不同蔬菜', hint: '分别收获 3 种不同的蔬菜。', target: 3, reward: 3 },
  { event: 'harvest', title: '满载而归', hint: '累计收获 30 个蔬菜。', target: 30, reward: 4 },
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
