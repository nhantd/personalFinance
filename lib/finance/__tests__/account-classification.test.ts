import { describe, expect, it } from "vitest";
import {
  classifyAccountBucket,
  groupAccountsByBucket,
  isCashLikeAccount,
  isInvestmentAccount,
  isLiabilityAccount,
} from "@/lib/finance/account-classification";
import { consentNeedsAttention, daysUntil } from "@/lib/openbanking/connections";

describe("classifyAccountBucket", () => {
  it("classifies cash account types", () => {
    expect(classifyAccountBucket({ account_type: "checking" })).toBe("cash");
    expect(classifyAccountBucket({ account_type: "savings" })).toBe("cash");
    expect(classifyAccountBucket({ account_type: "Current" })).toBe("cash");
    expect(classifyAccountBucket({ account_type: "cash" })).toBe("cash");
  });

  it("classifies investment and pension account types", () => {
    expect(classifyAccountBucket({ account_type: "investment" })).toBe("investment");
    expect(classifyAccountBucket({ account_type: "isa" })).toBe("investment");
    expect(classifyAccountBucket({ account_type: "sipp" })).toBe("investment");
    expect(classifyAccountBucket({ account_type: "pension" })).toBe("investment");
    expect(classifyAccountBucket({ account_type: "brokerage" })).toBe("investment");
    expect(classifyAccountBucket({ account_type: "lisa" })).toBe("investment");
    expect(classifyAccountBucket({ account_type: "401k" })).toBe("investment");
    expect(classifyAccountBucket({ account_type: "ira" })).toBe("investment");
  });

  it("classifies credit and loan account types", () => {
    expect(classifyAccountBucket({ account_type: "credit" })).toBe("liability");
    expect(classifyAccountBucket({ account_type: "credit card" })).toBe("liability");
    expect(classifyAccountBucket({ account_type: "mortgage" })).toBe("liability");
    expect(classifyAccountBucket({ account_type: "loan" })).toBe("liability");
  });

  it("exposes helpers matching the bucket", () => {
    expect(isCashLikeAccount({ account_type: "savings" })).toBe(true);
    expect(isInvestmentAccount({ account_type: "isa" })).toBe(true);
    expect(isLiabilityAccount({ account_type: "mortgage" })).toBe(true);
    expect(isCashLikeAccount({ account_type: "isa" })).toBe(false);
  });

  it("groups mixed Vanguard-like accounts", () => {
    const groups = groupAccountsByBucket([
      { account_type: "checking" },
      { account_type: "savings" },
      { account_type: "isa" },
      { account_type: "sipp" },
      { account_type: "credit card" },
      { account_type: "mortgage" },
    ]);

    expect(groups.cash).toHaveLength(2);
    expect(groups.investment).toHaveLength(2);
    expect(groups.liability).toHaveLength(2);
  });
});

describe("consentNeedsAttention", () => {
  it("does not treat generic error or null consent as near-expiry", () => {
    expect(consentNeedsAttention(null, "error")).toBe(false);
    expect(consentNeedsAttention(null, "active")).toBe(false);
    expect(consentNeedsAttention(null, "pending")).toBe(false);
  });

  it("flags expired status and near-expiry dates", () => {
    expect(consentNeedsAttention(null, "expired")).toBe(true);

    const inSevenDays = new Date(Date.now() + 7 * 86_400_000).toISOString();
    expect(consentNeedsAttention(inSevenDays, "active")).toBe(true);
    expect(daysUntil(inSevenDays)).toBeLessThanOrEqual(7);

    const inThirtyDays = new Date(Date.now() + 30 * 86_400_000).toISOString();
    expect(consentNeedsAttention(inThirtyDays, "active")).toBe(false);
  });
});
