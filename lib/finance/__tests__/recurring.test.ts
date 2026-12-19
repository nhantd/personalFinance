import { describe, expect, it } from "vitest";
import {
  annualisedSubscriptionCost,
  detectRecurringSeries,
} from "@/lib/finance/recurring";

describe("detectRecurringSeries", () => {
  it("detects a monthly subscription from stable amounts and ~30 day gaps", () => {
    const series = detectRecurringSeries([
      {
        date: "2026-01-05",
        amount: 15.99,
        description: "NETFLIX.COM",
        merchant_name: "Netflix",
        category: "subscriptions",
        currency: "GBP",
      },
      {
        date: "2026-02-04",
        amount: 15.99,
        description: "NETFLIX.COM",
        merchant_name: "Netflix",
        category: "subscriptions",
        currency: "GBP",
      },
      {
        date: "2026-03-06",
        amount: 15.99,
        description: "NETFLIX.COM",
        merchant_name: "Netflix",
        category: "subscriptions",
        currency: "GBP",
      },
    ]);

    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({
      cadence: "monthly",
      kind: "subscription",
      avgAmount: 15.99,
      lastAmount: 15.99,
      occurrenceCount: 3,
    });
    expect(series[0].nextExpectedDate).toBe("2026-04-05");
  });

  it("detects weekly and income cadences", () => {
    const weekly = detectRecurringSeries([
      { date: "2026-03-02", amount: 4.5, description: "Pret", merchant_name: "Pret" },
      { date: "2026-03-09", amount: 4.5, description: "Pret", merchant_name: "Pret" },
      { date: "2026-03-16", amount: 4.6, description: "Pret", merchant_name: "Pret" },
    ]);
    expect(weekly[0]?.cadence).toBe("weekly");

    const income = detectRecurringSeries([
      {
        date: "2026-01-28",
        amount: 3200,
        description: "ACME PAYROLL",
        is_income: true,
        category: "income",
      },
      {
        date: "2026-02-27",
        amount: 3200,
        description: "ACME PAYROLL",
        is_income: true,
        category: "income",
      },
      {
        date: "2026-03-28",
        amount: 3200,
        description: "ACME PAYROLL",
        is_income: true,
        category: "income",
      },
    ]);
    expect(income[0]?.kind).toBe("income");
    expect(income[0]?.cadence).toBe("monthly");
  });

  it("ignores unstable amounts, pending items, and internal transfers", () => {
    const unstable = detectRecurringSeries([
      { date: "2026-01-01", amount: 10, description: "Amazon" },
      { date: "2026-02-01", amount: 80, description: "Amazon" },
      { date: "2026-03-01", amount: 12, description: "Amazon" },
    ]);
    expect(unstable).toHaveLength(0);

    const skipped = detectRecurringSeries([
      {
        date: "2026-01-05",
        amount: 9.99,
        description: "Spotify",
        pending: true,
      },
      {
        date: "2026-02-05",
        amount: 9.99,
        description: "Spotify",
        is_internal_transfer: true,
      },
    ]);
    expect(skipped).toHaveLength(0);
  });
});

describe("annualisedSubscriptionCost", () => {
  it("annualises weekly and monthly subscriptions and ignores bills", () => {
    const total = annualisedSubscriptionCost([
      { kind: "subscription", avgAmount: 10, cadence: "monthly" },
      { kind: "subscription", avgAmount: 5, cadence: "weekly" },
      { kind: "bill", avgAmount: 100, cadence: "monthly" },
    ]);
    expect(total).toBe(10 * 12 + 5 * 52);
  });
});
