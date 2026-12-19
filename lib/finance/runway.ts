/**
 * Emergency-fund runway in months.
 * Returns 0 when there is no liquid balance and spend is positive.
 * Returns Infinity when essential spend is zero or negative and cash is positive.
 */
export function emergencyFundRunway(
  liquidBalance: number,
  monthlyEssentialSpend: number
): number {
  const cash = Number(liquidBalance) || 0;
  const spend = Number(monthlyEssentialSpend) || 0;

  if (spend <= 0) {
    return cash > 0 ? Number.POSITIVE_INFINITY : 0;
  }

  if (cash <= 0) return 0;

  return Math.round((cash / spend) * 100) / 100;
}
