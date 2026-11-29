export const POWER_RATE = .5;

// Store fractional credit so short sessions and simultaneous lights bill accurately.
export function spendElectricity(credit, bulbs, seconds) {
  return Math.max(0, credit - bulbs * POWER_RATE * Math.max(0, seconds) / 3600);
}
