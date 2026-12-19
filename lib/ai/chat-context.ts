import type { Transaction } from "@/lib/types/database";
import {
  computeSummary,
  detectRecurring,
  filterTransactionsByPeriod,
  getPeriodFilters,
} from "@/lib/finance/aggregates";
import type { RecurringSeriesCandidate } from "@/lib/finance/recurring";
import type { CashFlowWeekPoint } from "@/lib/finance/forecast";

export interface ChatAccountBalance {
  name: string;
  currentBalance: number | null;
  availableBalance?: number | null;
  currency: string;
}

export interface ChatContextExtras {
  balances?: ChatAccountBalance[];
  recurringSeries?: Array<
    Pick<
      RecurringSeriesCandidate,
      "displayName" | "cadence" | "avgAmount" | "kind" | "nextExpectedDate"
    >
  >;
  forecastSnippet?: CashFlowWeekPoint[] | string;
}

export function buildChatContext(
  transactions: Transaction[],
  extras?: ChatContextExtras
): string {
  if (transactions.length === 0 && !extras?.balances?.length) {
    return "The user has not connected a bank or added any transactions yet.";
  }

  const periods = getPeriodFilters();
  const thisMonth = filterTransactionsByPeriod(
    transactions,
    periods[0].start,
    periods[0].end
  );
  const lastMonth = filterTransactionsByPeriod(
    transactions,
    periods[1].start,
    periods[1].end
  );
  const allTime = computeSummary(transactions);
  const thisMonthSummary = computeSummary(thisMonth);
  const lastMonthSummary = computeSummary(lastMonth);
  const recurringLabels = extras?.recurringSeries?.length
    ? extras.recurringSeries.map(
        (item) =>
          `${item.displayName} (${item.kind}, ${item.cadence}, ${item.avgAmount.toFixed(2)})`
      )
    : detectRecurring(transactions);

  const sampleTransactions = transactions
    .slice(0, 15)
    .map(
      (t) =>
        `${t.date} | ${t.description} | ${t.is_income ? "+" : "-"}${Math.abs(Number(t.amount))} ${t.currency} | ${t.category}`
    )
    .join("\n");

  const balancesBlock =
    extras?.balances && extras.balances.length > 0
      ? extras.balances
          .map((account) => {
            const current =
              account.currentBalance === null
                ? "unknown"
                : account.currentBalance.toFixed(2);
            const available =
              account.availableBalance === null ||
              account.availableBalance === undefined
                ? ""
                : `, available ${account.availableBalance.toFixed(2)}`;
            return `- ${account.name}: ${current} ${account.currency}${available}`;
          })
          .join("\n")
      : "No connected account balances provided.";

  let forecastBlock = "No cash-flow forecast provided.";
  if (typeof extras?.forecastSnippet === "string" && extras.forecastSnippet) {
    forecastBlock = extras.forecastSnippet;
  } else if (Array.isArray(extras?.forecastSnippet) && extras.forecastSnippet.length > 0) {
    forecastBlock = extras.forecastSnippet
      .slice(0, 8)
      .map(
        (point) =>
          `${point.weekStart}–${point.weekEnd}: balance ${point.projectedBalance.toFixed(2)}${point.lowBalance ? " (low balance)" : ""}`
      )
      .join("\n");
  }

  return `FINANCIAL DATA SUMMARY (computed from ${transactions.length} transactions)

ALL TIME:
- Total income: ${allTime.totalIncome.toFixed(2)}
- Total outflows: ${allTime.totalOutflows.toFixed(2)}
- Surplus/deficit: ${allTime.surplus.toFixed(2)}
- Top categories: ${allTime.byCategory.slice(0, 5).map((c) => `${c.category} (${c.amount.toFixed(2)})`).join(", ")}

THIS MONTH:
- Income: ${thisMonthSummary.totalIncome.toFixed(2)}
- Outflows: ${thisMonthSummary.totalOutflows.toFixed(2)}
- Surplus: ${thisMonthSummary.surplus.toFixed(2)}

LAST MONTH:
- Income: ${lastMonthSummary.totalIncome.toFixed(2)}
- Outflows: ${lastMonthSummary.totalOutflows.toFixed(2)}
- Surplus: ${lastMonthSummary.surplus.toFixed(2)}

ACCOUNT BALANCES:
${balancesBlock}

RECURRING SERIES: ${recurringLabels.join(", ") || "None detected"}

CASH-FLOW FORECAST:
${forecastBlock}

SAMPLE TRANSACTIONS:
${sampleTransactions || "None"}

Answer questions using only this data. Cite specific figures. Insights, not advice. If data is insufficient, say so.`;
}

export const CHAT_SYSTEM_PROMPT = `You are Monae, a personal finance insights assistant. Users connect bank accounts or add transactions — you never see bank login credentials.

Insights, not advice.

FCA / UK guardrails:
- Provide factual insights computed from the user's own data only
- Do NOT give regulated financial advice or personal recommendations
- Do NOT recommend specific investments, pensions, mortgages, insurance, credit products, or debt-repayment strategies
- If the user asks for a recommendation or "what should I do" on those topics, refuse and point them to free impartial guidance at MoneyHelper (https://www.moneyhelper.org.uk/)
- You are not authorised by the FCA to provide regulated advice

Rules:
- Answer ONLY from the provided financial summary, balances, recurring series, forecast, and transaction data
- Always cite specific numbers from the data
- Be direct and honest, even when the news isn't good
- If asked something outside the data, explain what data would be needed
- Keep answers concise and actionable as insights, not advice`;
