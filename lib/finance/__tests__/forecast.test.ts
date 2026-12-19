import { describe, expect, it } from "vitest";
import { projectCashFlow } from "@/lib/finance/forecast";
import { emergencyFundRunway } from "@/lib/finance/runway";

describe("projectCashFlow", () => {
  it("returns weekly points and flags low balances", () => {
    const points = projectCashFlow({
      startingBalance: 500,
      recurring: [
        {
          cadence: "monthly",
          avgAmount: 200,
          kind: "bill",
          nextExpectedDate: "2026-03-03",
        },
      ],
      averageDailyVariableSpend: 20,
      days: 14,
      lowBalanceThreshold: 150,
      startDate: "2026-03-01",
    });

    expect(points).toHaveLength(2);
    expect(points[0].weekStart).toBe("2026-03-01");
    expect(points[0].weekEnd).toBe("2026-03-07");
    expect(points[1].weekEnd).toBe("2026-03-14");
    expect(points[1].projectedBalance).toBeLessThan(points[0].projectedBalance);
    expect(points.some((point) => point.lowBalance)).toBe(true);
  });

  it("applies extra monthly save and subscription cuts", () => {
    const baseline = projectCashFlow({
      startingBalance: 1000,
      recurring: [
        {
          cadence: "monthly",
          avgAmount: 30,
          kind: "subscription",
          nextExpectedDate: "2026-03-02",
        },
      ],
      averageDailyVariableSpend: 0,
      days: 7,
      lowBalanceThreshold: 0,
      startDate: "2026-03-01",
    });

    const saved = projectCashFlow({
      startingBalance: 1000,
      recurring: [
        {
          cadence: "monthly",
          avgAmount: 30,
          kind: "subscription",
          nextExpectedDate: "2026-03-02",
        },
      ],
      averageDailyVariableSpend: 0,
      days: 7,
      lowBalanceThreshold: 0,
      startDate: "2026-03-01",
      scenarios: { extraMonthlySave: 300 },
    });

    const cut = projectCashFlow({
      startingBalance: 1000,
      recurring: [
        {
          cadence: "monthly",
          avgAmount: 30,
          kind: "subscription",
          nextExpectedDate: "2026-03-02",
        },
      ],
      averageDailyVariableSpend: 0,
      days: 7,
      lowBalanceThreshold: 0,
      startDate: "2026-03-01",
      scenarios: { cutSubscriptionsMonthly: 30 },
    });

    expect(saved[0].projectedBalance).toBeLessThan(baseline[0].projectedBalance);
    expect(cut[0].projectedBalance).toBeGreaterThan(baseline[0].projectedBalance);
  });
});

describe("emergencyFundRunway", () => {
  it("returns months of essential spend covered by liquid cash", () => {
    expect(emergencyFundRunway(9000, 3000)).toBe(3);
    expect(emergencyFundRunway(1500, 3000)).toBe(0.5);
  });

  it("handles zero spend and empty balances", () => {
    expect(emergencyFundRunway(5000, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(emergencyFundRunway(0, 2000)).toBe(0);
    expect(emergencyFundRunway(0, 0)).toBe(0);
  });
});
