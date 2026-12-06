// 家园的节日以北京时间零点为界，与游戏内加速的昼夜分开。
let previousMinute, cached;
export function christmasDate(now = Date.now()) {
  const minute = Math.floor(now / 60000);
  if (minute !== previousMinute) {
    const date = new Date(now + 8 * 3600000);
    const month = date.getUTCMonth() + 1, day = date.getUTCDate();
    cached = { year: date.getUTCFullYear(), month, day, festive: month === 12,
      eve: month === 12 && day === 24, snow: month === 12 && (day === 24 || day === 25) };
    previousMinute = minute;
  }
  return cached;
}
export function visitSanta(record, date) {
  if (!date.eve || record.visited === date.year) return false;
  record.visited = date.year;
  return true;
}
export function deliverSantaGift(record, date, bag, chest) {
  const year = record.visited;
  if (!year || record.delivered === year || date.year < year ||
      (date.year === year && !(date.month === 12 && date.day >= 25))) return '';
  const target = bag.add('christmas_star', 1) ? '背包' : chest.add('christmas_star', 1) ? '箱子' : '';
  if (target) record.delivered = year;
  return target;
}
