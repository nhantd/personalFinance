import { describe, expect, it } from "vitest";
import { buildCheckinPayload } from "@/lib/cfo/checkin";

describe("buildCheckinPayload", () => {
  it("summarises income, spend vs prior, subscriptions, and runway", () => {
    const payload = buildCheckinPayload({
      transactions: [
        {
          date: "2026-03-01",
          amount: 3000,
          description: "Salary",
          is_income: true,
          category: "income",
        },
        {
          date: "2026-03-02",
          amount: 80,
          description: "Tesco",
          category: "groceries",
        },
        {
          date: "2026-03-03",
          amount: 40,
          description: "Transfer",
          is_internal_transfer: true,
        },
      ],
      recurring: [
        {
          displayName: "Netflix",
          avgAmount: 15.99,
          cadence: "monthly",
          kind: "subscription",
        },
      ],
      balances: { cash: 2400, currency: "GBP" },
      priorPeriod: {
        income: 3000,
        spend: 50,
        surplus: 2950,
        byCategory: [{ category: "groceries", amount: 50 }],
      },
      runway: 4.5,
      ukDates: [{ id: "isa-year-end", label: "ISA allowance year end", date: "2026-04-05" }],
    });

    expect(payload.income).toBe(3000);
    expect(payload.spend).toBe(80);
    expect(payload.surplus).toBe(2920);
    expect(payload.spendDelta).toBe(30);
    expect(payload.subscriptions).toHaveLength(1);
    expect(payload.runwayMonths).toBe(4.5);
    expect(payload.topChanges[0]?.category).toBe("groceries");
    expect(payload.headline).toContain("surplus");
  });
});
