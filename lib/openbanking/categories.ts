const PFC_PRIMARY_TO_SLUG: Record<string, string> = {
  INCOME: "income",
  TRANSFER_IN: "transfer",
  TRANSFER_OUT: "transfer",
  LOAN_PAYMENTS: "loan",
  BANK_FEES: "other",
  ENTERTAINMENT: "other",
  FOOD_AND_DRINK: "dining",
  GENERAL_MERCHANDISE: "shopping",
  HOME_IMPROVEMENT: "shopping",
  MEDICAL: "other",
  PERSONAL_CARE: "other",
  GENERAL_SERVICES: "other",
  GOVERNMENT_AND_NON_PROFIT: "other",
  TRANSPORTATION: "transport",
  TRAVEL: "transport",
  RENT_AND_UTILITIES: "utilities",
};

/** Detailed PFC codes that are account-to-account / debt repayments, not spend. */
const NON_CASH_FLOW_DETAILED = [
  "ACCOUNT_TRANSFER",
  "CREDIT_CARD_PAYMENT",
  "LOAN_PAYMENT",
  "MORTGAGE_PAYMENT",
  "OVERDRAFT",
  "SAVINGS",
  "WITHDRAWAL",
  "DEPOSIT",
];

const REPAYMENT_DESCRIPTION =
  /\b(?:automatic payment|auto payment|payment thank|thank you|credit card payment|card payment|payment received|payment to|payment from|balance transfer)\b/i;

export function mapOpenBankingCategory(
  raw: string | undefined,
  isIncome: boolean,
  detailed?: string | null
): string {
  if (isIncome) return "income";

  const detailedKey = (detailed ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (detailedKey) {
    if (
      NON_CASH_FLOW_DETAILED.some((marker) => detailedKey.includes(marker)) ||
      detailedKey.includes("TRANSFER") ||
      detailedKey.includes("CREDIT_CARD_PAYMENT")
    ) {
      return detailedKey.includes("LOAN") ||
        detailedKey.includes("CREDIT_CARD") ||
        detailedKey.includes("MORTGAGE")
        ? "loan"
        : "transfer";
    }
  }

  if (!raw) return "other";

  const key = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (key.includes("GROCER")) return "groceries";
  if (key.includes("RENT") || key.includes("MORTGAGE")) return "rent-housing";
  if (key.includes("UTILIT")) return "utilities";
  if (key.includes("TRANSFER")) return "transfer";
  if (key.includes("LOAN") || key.includes("CREDIT_CARD_PAYMENT")) return "loan";
  if (key.includes("SUBSCRIPTION") || key.includes("STREAMING")) {
    return "subscriptions";
  }

  return PFC_PRIMARY_TO_SLUG[key] ?? PFC_PRIMARY_TO_SLUG[raw] ?? "other";
}

/** Flag transfer / loan / repayment descriptions as non-spend even without a paired leg. */
export function shouldFlagAsInternalTransfer(options: {
  category: string;
  description: string;
  detailedCategory?: string | null;
}): boolean {
  if (options.category === "transfer" || options.category === "loan") return true;

  const detailed = (options.detailedCategory ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (
    detailed &&
    NON_CASH_FLOW_DETAILED.some((marker) => detailed.includes(marker))
  ) {
    return true;
  }

  return REPAYMENT_DESCRIPTION.test(options.description);
}

export function resolveTransactionDescription(
  merchantName?: string | null,
  name?: string | null
): string {
  const merchant = merchantName?.trim();
  if (merchant) return merchant;
  const fallback = name?.trim();
  if (fallback) return fallback;
  return "Transaction";
}
