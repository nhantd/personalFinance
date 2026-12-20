import { describe, expect, it } from "vitest";
import {
  mapOpenBankingCategory,
  resolveTransactionDescription,
  shouldFlagAsInternalTransfer,
} from "@/lib/openbanking/categories";

describe("mapOpenBankingCategory", () => {
  it("maps transfer and loan primary categories", () => {
    expect(mapOpenBankingCategory("TRANSFER_OUT", false)).toBe("transfer");
    expect(mapOpenBankingCategory("LOAN_PAYMENTS", false)).toBe("loan");
  });

  it("uses detailed PFC for credit card payments", () => {
    expect(
      mapOpenBankingCategory("LOAN_PAYMENTS", false, "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT")
    ).toBe("loan");
    expect(
      mapOpenBankingCategory("TRANSFER_OUT", false, "TRANSFER_OUT_ACCOUNT_TRANSFER")
    ).toBe("transfer");
  });

  it("forces income when the signed amount is inflow", () => {
    expect(mapOpenBankingCategory("TRANSFER_IN", true)).toBe("income");
  });
});

describe("shouldFlagAsInternalTransfer", () => {
  it("flags transfer/loan categories and repayment descriptions", () => {
    expect(
      shouldFlagAsInternalTransfer({
        category: "transfer",
        description: "Move to savings",
      })
    ).toBe(true);
    expect(
      shouldFlagAsInternalTransfer({
        category: "loan",
        description: "Card payment",
      })
    ).toBe(true);
    expect(
      shouldFlagAsInternalTransfer({
        category: "other",
        description: "AUTOMATIC PAYMENT - THANK YOU",
      })
    ).toBe(true);
    expect(
      shouldFlagAsInternalTransfer({
        category: "dining",
        description: "Cafe Nero",
      })
    ).toBe(false);
  });
});

describe("resolveTransactionDescription", () => {
  it("never returns an empty description", () => {
    expect(resolveTransactionDescription("Netflix", "NETFLIX.COM")).toBe("Netflix");
    expect(resolveTransactionDescription("", "TESCO")).toBe("TESCO");
    expect(resolveTransactionDescription(null, null)).toBe("Transaction");
  });
});
