import { describe, expect, it } from "vitest";
import {
  buildDedupeHash,
  flagInternalTransfers,
  normalizeAccount,
  normalizeMerchantName,
  normalizeTransaction,
} from "@/lib/openbanking/normalize";

describe("normalizeMerchantName", () => {
  it("strips card noise, dates, and extra whitespace", () => {
    expect(normalizeMerchantName("  VISA  TESCO STORES  12/03  ")).toBe(
      "TESCO STORES"
    );
  });

  it("returns empty string for missing values", () => {
    expect(normalizeMerchantName(null)).toBe("");
    expect(normalizeMerchantName("")).toBe("");
  });
});

describe("Plaid-like mapping", () => {
  it("maps a Plaid account into NormalizedAccount", () => {
    const account = normalizeAccount(
      {
        account_id: "acc_1",
        name: "Current",
        official_name: "Barclays Current",
        mask: "1234",
        type: "depository",
        subtype: "checking",
        balances: {
          current: 1500.5,
          available: 1400,
          iso_currency_code: "GBP",
        },
      },
      { id: "ins_1", name: "Barclays" }
    );

    expect(account).toMatchObject({
      providerAccountId: "acc_1",
      name: "Current",
      officialName: "Barclays Current",
      mask: "1234",
      type: "depository",
      subtype: "checking",
      currency: "GBP",
      currentBalance: 1500.5,
      availableBalance: 1400,
      institutionId: "ins_1",
      institutionName: "Barclays",
    });
  });

  it("maps a Plaid transaction into NormalizedTransaction", () => {
    const tx = normalizeTransaction({
      transaction_id: "tx_1",
      account_id: "acc_1",
      date: "2026-03-01",
      authorized_date: "2026-02-28",
      name: "NETFLIX.COM",
      merchant_name: "Netflix",
      amount: 15.99,
      iso_currency_code: "GBP",
      pending: false,
      category: ["Service", "Subscription"],
      personal_finance_category: {
        primary: "GENERAL_MERCHANDISE",
        detailed: "GENERAL_MERCHANDISE_ONLINE_MARKETPLACES",
      },
      payment_channel: "online",
    });

    expect(tx).toMatchObject({
      providerTransactionId: "tx_1",
      accountProviderId: "acc_1",
      date: "2026-03-01",
      authorizedDate: "2026-02-28",
      name: "NETFLIX.COM",
      merchantName: "Netflix",
      amount: 15.99,
      currency: "GBP",
      pending: false,
      category: "GENERAL_MERCHANDISE",
      detailedCategory: "GENERAL_MERCHANDISE_ONLINE_MARKETPLACES",
      paymentChannel: "online",
    });
  });

  it("keeps a usable name when merchant normalization empties the merchant field", () => {
    const tx = normalizeTransaction({
      transaction_id: "tx_2",
      account_id: "acc_1",
      date: "2026-03-02",
      name: "AUTOMATIC PAYMENT - THANK YOU",
      merchant_name: "VISA CARD",
      amount: 100,
      iso_currency_code: "GBP",
      pending: false,
    });

    expect(tx.name).toBe("AUTOMATIC PAYMENT - THANK YOU");
    expect(tx.merchantName).toBeUndefined();
  });
});

describe("buildDedupeHash", () => {
  it("is stable for the same account, date, amount, and description", () => {
    const a = buildDedupeHash("acc_1", "2026-03-01", 12.5, "Tesco Stores");
    const b = buildDedupeHash("acc_1", "2026-03-01", 12.5, "Tesco Stores");
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it("changes when amount or account changes", () => {
    const base = buildDedupeHash("acc_1", "2026-03-01", 12.5, "Tesco");
    expect(buildDedupeHash("acc_2", "2026-03-01", 12.5, "Tesco")).not.toBe(base);
    expect(buildDedupeHash("acc_1", "2026-03-01", 12.51, "Tesco")).not.toBe(base);
  });

  it("treats merchant-normalized descriptions as the same", () => {
    const a = buildDedupeHash("acc_1", "2026-03-01", 10, "VISA Tesco 12/03");
    const b = buildDedupeHash("acc_1", "2026-03-01", 10, "Tesco");
    expect(a).toBe(b);
  });
});

describe("flagInternalTransfers", () => {
  it("flags opposite amounts on the same day across accounts", () => {
    const result = flagInternalTransfers([
      { accountId: "current", date: "2026-03-02", amount: 200 },
      { accountId: "savings", date: "2026-03-02", amount: -200 },
      { accountId: "current", date: "2026-03-02", amount: 12.4 },
    ]);

    expect(result[0].isInternalTransfer).toBe(true);
    expect(result[1].isInternalTransfer).toBe(true);
    expect(result[2].isInternalTransfer).toBe(false);
  });

  it("matches within tolerance and ignores same-account pairs", () => {
    const result = flagInternalTransfers(
      [
        { accountId: "a", date: "2026-03-02", amount: 50 },
        { accountId: "b", date: "2026-03-02", amount: -50.009 },
        { accountId: "a", date: "2026-03-03", amount: 20 },
        { accountId: "a", date: "2026-03-03", amount: -20 },
      ],
      0.01
    );

    expect(result[0].isInternalTransfer).toBe(true);
    expect(result[1].isInternalTransfer).toBe(true);
    expect(result[2].isInternalTransfer).toBe(false);
    expect(result[3].isInternalTransfer).toBe(false);
  });
});
