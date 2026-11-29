export const COURSE_DAYS = 5;
export const CLASS_PRICE = 18 * COURSE_DAYS;
const DAY = 86400000, ZONE = 8 * 3600000;
export const classDay = now => Math.floor((now + ZONE) / DAY);
const dayStart = day => day * DAY - ZONE;

export function enrollSwimming(st, now, wallet, random = Math.random) {
  if (!st.has || st.swims || st.swimPack || !wallet.spend(CLASS_PRICE)) return false;
  st.swimGoal ??= 8 + Math.floor(random() * 5);
  st.swimPack = { day: Math.max(classDay(now), (st.swimLastDay ?? -1) + 1), left: COURSE_DAYS, enrolled: now };
  return true;
}

export function finishSwimmingClass(st, attended) {
  const pack = st.swimPack;
  if (!pack) return;
  if (attended) {
    st.swimClasses = (st.swimClasses || 0) + 1;
    st.swims = st.swimClasses >= st.swimGoal;
  }
  st.swimLastDay = pack.day++;
  if (--pack.left === 0 || st.swims) st.swimPack = null;
}

export function settleSwimmingDays(st, now, lastSeen) {
  let changed = false;
  const today = classDay(now);
  while (st.swimPack && st.swimPack.day < today && !st.lesson) {
    const { day, enrolled } = st.swimPack;
    const booking = st.boarding;
    const start = Math.max(dayStart(day), enrolled, booking?.since ?? lastSeen);
    const end = Math.min(dayStart(day + 1), booking?.until || 0);
    finishSwimmingClass(st, end - start >= 60000);
    changed = true;
  }
  return changed;
}
