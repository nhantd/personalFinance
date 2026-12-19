export interface RunwayResult {
  cash: number;
  monthlySpend: number;
  months: number | null;
  days: number | null;
}

export function computeRunway(input: {
  cashBalance: number;
  monthlySpend: number;
}): RunwayResult {
  const cash = Number.isFinite(input.cashBalance) ? input.cashBalance : 0;
  const monthlySpend = Number.isFinite(input.monthlySpend) ? Math.max(0, input.monthlySpend) : 0;

  if (monthlySpend <= 0) {
    return { cash, monthlySpend, months: cash > 0 ? null : 0, days: cash > 0 ? null : 0 };
  }

  const months = cash / monthlySpend;
  return {
    cash,
    monthlySpend,
    months,
    days: months * 30.44,
  };
}

export function averageMonthlySpend(
  totalSpend: number,
  daysCovered: number
): number {
  if (daysCovered <= 0) return 0;
  return (totalSpend / daysCovered) * 30.44;
}
