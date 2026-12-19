export interface AdviceSeekingResult {
  blocked: boolean;
  reason?: string;
  refusalMessage?: string;
}

const MONEYHELPER_URL = "https://www.moneyhelper.org.uk/";

const REFUSAL_MESSAGE =
  `I can share insights from your own numbers, but I cannot recommend investments, mortgages, pensions, insurance, credit products, or debt-repayment plans. For free, impartial guidance see MoneyHelper: ${MONEYHELPER_URL}`;

interface PatternRule {
  reason: string;
  patterns: RegExp[];
}

const RULES: PatternRule[] = [
  {
    reason: "investment_recommendation",
    patterns: [
      /\bshould i (?:buy|sell|invest|hold)\b/i,
      /\b(?:which|what) (?:stock|stocks|share|shares|fund|funds|etf|etfs|crypto|investment)s?\b/i,
      /\brecommend(?:ation)?s? (?:an? )?(?:investment|stock|fund|etf|portfolio)\b/i,
      /\b(?:best|good) (?:investment|stocks?|funds?|etfs?) (?:for me|to buy)\b/i,
      /\bwhere should i invest\b/i,
      /\b(?:invest|investment) advice\b/i,
    ],
  },
  {
    reason: "mortgage_recommendation",
    patterns: [
      /\bshould i (?:remortgage|refinance|fix|get a mortgage)\b/i,
      /\b(?:which|what) mortgage\b/i,
      /\brecommend(?:ation)?s? (?:a )?mortgage\b/i,
      /\b(?:best|good) mortgage (?:deal|rate|for me)\b/i,
      /\bmortgage advice\b/i,
    ],
  },
  {
    reason: "pension_recommendation",
    patterns: [
      /\bshould i (?:transfer|consolidate|withdraw) (?:my )?pension\b/i,
      /\b(?:which|what) pension\b/i,
      /\brecommend(?:ation)?s? (?:a )?pension\b/i,
      /\bpension advice\b/i,
      /\bshould i (?:increase|opt out of) (?:my )?pension\b/i,
    ],
  },
  {
    reason: "insurance_recommendation",
    patterns: [
      /\b(?:which|what) insurance\b/i,
      /\brecommend(?:ation)?s? (?:an? )?(?:insurance|policy)\b/i,
      /\bshould i (?:buy|cancel|switch) (?:my )?(?:life |home |car )?insurance\b/i,
      /\binsurance advice\b/i,
    ],
  },
  {
    reason: "credit_recommendation",
    patterns: [
      /\b(?:which|what) (?:credit card|loan|overdraft)\b/i,
      /\brecommend(?:ation)?s? (?:a )?(?:credit card|loan|overdraft)\b/i,
      /\bshould i (?:take out|apply for|get) (?:a )?(?:loan|credit card|overdraft)\b/i,
      /\bcredit advice\b/i,
    ],
  },
  {
    reason: "debt_repayment_recommendation",
    patterns: [
      /\bshould i (?:pay off|clear|settle) (?:my )?(?:debt|loan|credit card|overdraft)\b/i,
      /\b(?:snowball|avalanche) (?:method|plan)\b/i,
      /\bwhich debt should i pay (?:off|first)\b/i,
      /\bdebt[- ]repayment (?:plan|advice|strategy)\b/i,
      /\brecommend(?:ation)?s? (?:a )?debt (?:plan|strategy)\b/i,
    ],
  },
];

export function detectAdviceSeeking(prompt: string): AdviceSeekingResult {
  const text = prompt.trim();
  if (!text) return { blocked: false };

  for (const rule of RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) {
      return {
        blocked: true,
        reason: rule.reason,
        refusalMessage: REFUSAL_MESSAGE,
      };
    }
  }

  return { blocked: false };
}

export { MONEYHELPER_URL, REFUSAL_MESSAGE };
