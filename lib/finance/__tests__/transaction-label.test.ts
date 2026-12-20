import { describe, expect, it } from "vitest";
import { transactionDisplayName } from "@/lib/finance/transaction-label";

describe("transactionDisplayName", () => {
  it("prefers merchant_name over description", () => {
    expect(
      transactionDisplayName({
        merchant_name: "Netflix",
        description: "NETFLIX.COM",
      })
    ).toBe("Netflix");
  });

  it("falls back to description, then Transaction", () => {
    expect(
      transactionDisplayName({
        merchant_name: null,
        description: "TESCO STORES",
      })
    ).toBe("TESCO STORES");
    expect(
      transactionDisplayName({
        merchant_name: "   ",
        description: "",
      })
    ).toBe("Transaction");
  });
});
