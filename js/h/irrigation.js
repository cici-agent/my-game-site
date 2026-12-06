const DAILY_IRRIGATION_WATER = 8;
export const BUCKET_UPGRADES = {
  bucket_large: { name: '加大浇水桶', capacity: 20, price: 50 },
  bucket_extra: { name: '特大浇水桶', capacity: 32, price: 120 },
};
export const BUCKET_CAPACITY = 12;
export const bucketCapacity = key => BUCKET_UPGRADES[key]?.capacity ?? BUCKET_CAPACITY;
const DAY = 86400;
export const IRRIGATORS = {
  irrigation_basic: { name: '初级自动浇水', days: 3, price: 600, color: 0x897052, radius: .82 },
  irrigation_medium: { name: '中级自动浇水', days: 5, price: 1200, color: 0x397a85, radius: 1 },
  irrigation_advanced: { name: '高级自动浇水', days: 7, price: 2200, color: 0x584b8e, radius: 1.18 },
};

export const tankCapacity = key => IRRIGATORS[key].days * DAILY_IRRIGATION_WATER;

export function pourIntoTank(bucket, tankWater, capacity) {
  const poured = Math.min(bucket, Math.max(0, capacity - tankWater));
  return { poured, bucket: bucket - poured, tankWater: tankWater + poured };
}

export function drainTank(water, seconds) {
  const usePerSecond = DAILY_IRRIGATION_WATER / DAY;
  const remainingSeconds = water / usePerSecond;
  if (seconds >= remainingSeconds) return { wateredSeconds: remainingSeconds, water: 0 };
  return { wateredSeconds: seconds, water: water - seconds * usePerSecond };
}
