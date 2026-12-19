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

export function mapOpenBankingCategory(
  raw: string | undefined,
  isIncome: boolean
): string {
  if (isIncome) return "income";
  if (!raw) return "other";

  const key = raw.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (key.includes("GROCER")) return "groceries";
  if (key.includes("RENT") || key.includes("MORTGAGE")) return "rent-housing";
  if (key.includes("UTILIT")) return "utilities";
  if (key.includes("TRANSFER")) return "transfer";
  if (key.includes("SUBSCRIPTION") || key.includes("STREAMING")) {
    return "subscriptions";
  }

  return PFC_PRIMARY_TO_SLUG[key] ?? PFC_PRIMARY_TO_SLUG[raw] ?? "other";
}
