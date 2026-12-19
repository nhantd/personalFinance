import { BRAND } from "@/lib/brand";

export const MARKETING_COPY = {
  hero: {
    eyebrow: "Personal CFO · read-only Open Banking",
    headline: "See your whole financial picture.",
    headlineAccent: "Ask your Personal CFO.",
    subline:
      "Connect your bank in about 60 seconds with FCA-regulated, read-only Open Banking. We never see your bank password, and you can revoke access anytime.",
    ctaHelper: "Read-only · revocable anytime · your password stays with your bank",
  },
  wealth: {
    label: "Wealth",
    heading: "Every asset. Every debt. One clear picture.",
    subline:
      "Net worth, investments, property, and liabilities in one view. Cash and spending sync from your bank; investments, property, and debt can still be added as wealth snapshots.",
    pillars: [
      {
        id: "net-worth",
        title: "Net worth",
        subtitle: "Total assets minus liabilities",
        value: "$142,400",
        detail: "+4.2% vs last month",
      },
      {
        id: "investments",
        title: "Investments",
        subtitle: "Stocks, savings, liquid assets",
        value: "$68,200",
        detail: "Across 3 holdings",
      },
      {
        id: "property",
        title: "Property",
        subtitle: "Home equity and real estate",
        value: "$38,000",
        detail: "$210k value · $172k mortgage",
      },
      {
        id: "liabilities",
        title: "Liabilities",
        subtitle: "Credit cards, loans, mortgages",
        value: "$38,600",
        detail: "Total debt tracked",
      },
    ],
  },
  features: {
    label: "Features",
    heading: "Cash flow, wealth, and a Personal CFO",
    subline:
      "Bank sync powers spending, check-ins, forecasts, and subscriptions. Wealth snapshots complete investments, property, and debt.",
  },
  howItWorks: {
    label: "How it works",
    heading: "From bank connection to answers in three steps",
    subline:
      "Connect your bank with read-only Open Banking, sync balances and transactions, then ask in plain English.",
    steps: [
      {
        index: "01",
        title: "Connect",
        description:
          "Link your bank in about 60 seconds. Monae never sees your password, and access is read-only.",
      },
      {
        index: "02",
        title: "Sync",
        description: "Balances and transactions arrive automatically, ready for check-ins and forecasts.",
      },
      {
        index: "03",
        title: "Ask",
        description: "Plain-language answers from your real numbers. Insights, not advice.",
      },
    ],
  },
  featureItems: [
    {
      id: "net-worth",
      title: "Net worth",
      subtitle: "Cash, assets, liabilities, and wealth over time",
    },
    {
      id: "spending",
      title: "Spending",
      subtitle: "Category breakdowns and month-over-month trends",
    },
    {
      id: "budget",
      title: "Budget",
      subtitle: "Income, spending, and cash left over",
    },
    {
      id: "ask",
      title: "Ask Monae",
      subtitle: "Personal CFO that knows your numbers",
    },
  ],
  askSection: {
    label: "Ask Monae",
    heading: "Your Personal CFO, grounded in your numbers.",
    subline:
      "Plain-language questions over synced bank data and wealth snapshots — not generic advice. Every answer is computed from your real transactions, balances, net worth, and liabilities. Insights, not advice.",
    suggestedQuestions: [
      "What's my net worth right now?",
      "How much runway do I have?",
      "What's my largest spending category this month?",
      "Am I ahead or behind this month?",
    ],
    examples: [
      {
        question: "What's my net worth right now?",
        answerLead: "Net worth is",
        answerHighlight: "$142,400",
        answerTail: " — $181,000 in assets minus $38,600 in liabilities.",
      },
      {
        question: "What's my largest spending category this month?",
        answerLead: "Housing at",
        answerHighlight: "$1,920",
        answerTail: ", then groceries at $348.",
      },
      {
        question: "Am I ahead or behind this month?",
        answerLead: "Ahead by",
        answerHighlight: "$2,140",
        answerTail: " — income covers spending with room left over.",
      },
    ],
  },
  comparison: {
    label: "Compare",
    heading: "How Monae compares",
    subline:
      "Monae uses FCA-regulated, read-only Open Banking. We never see your bank password, access is revocable anytime, and wealth snapshots sit alongside synced cash.",
    columns: ["Monae", "Lumio", "Emma"] as const,
    rows: [
      {
        feature: "Bank connection",
        monae: "Read-only Open Banking",
        lumio: "Open Banking",
        emma: "Open Banking",
        monaeWins: true,
      },
      {
        feature: "Bank password stored by the app",
        monae: "Never — stays with your bank",
        lumio: "OAuth via your bank",
        emma: "OAuth via your bank",
        monaeWins: true,
      },
      {
        feature: "Access revocable",
        monae: "Anytime, from Accounts",
        lumio: "Yes",
        emma: "Yes",
        monaeWins: true,
      },
      {
        feature: "Setup time",
        monae: "~60 seconds",
        lumio: "Connect multiple accounts",
        emma: "Connect accounts first",
        monaeWins: true,
      },
      {
        feature: "Net worth tracking",
        monae: "Cash sync + wealth snapshots",
        lumio: "Open Banking sync",
        emma: "Paid tiers",
        monaeWins: true,
      },
      {
        feature: "AI Q&A from your data",
        monae: "Yes — insights, not advice",
        lumio: "Limited",
        emma: "Limited",
        monaeWins: true,
      },
      {
        feature: "Price",
        monae: "Free (beta)",
        lumio: "Free + paid plans",
        emma: "Free + paid plans",
        monaeWins: true,
      },
    ],
  },
  faq: {
    label: "FAQ",
    heading: "Common questions",
    subline: "Quick answers about how Monae works.",
    items: [
      {
        question: "Do I need to connect my bank account to use Monae?",
        answer:
          "Yes, for live balances and automatic transaction sync. Connection uses FCA-regulated, read-only Open Banking. You authenticate with your bank; Monae never sees your password, and you can revoke access anytime. Previously uploaded statements remain available in Transactions.",
      },
      {
        question: "Does Monae see my bank password?",
        answer:
          "No. You sign in with your bank through Open Banking. Monae receives a read-only connection, not your login details. Access can be disconnected from Accounts whenever you choose.",
      },
      {
        question: "Can Monae track my net worth and liabilities?",
        answer:
          "Yes. Cash balances sync from connected accounts. Add investments, property, and other assets as wealth snapshots, plus liabilities like credit cards, student loans, and mortgages. Monae calculates net worth and shows trends over time.",
      },
      {
        question: "What can I ask the Personal CFO?",
        answer:
          "Ask about spending, subscriptions, runway, check-ins, net worth, or cash flow. Answers are computed from your synced data and wealth snapshots. Insights, not advice.",
      },
      {
        question: "Is Monae free?",
        answer:
          "Monae is completely free while in beta. There is no credit card required and no paid tiers. Connect your bank, track your wealth, and ask questions at no cost during the beta period.",
      },
      {
        question: "How is Monae different from Emma or Lumio?",
        answer:
          "Emma, Lumio, and Monae can all use Open Banking. Monae is a Personal CFO: read-only access, no bank password stored, revocable anytime, plus wealth snapshots, check-ins, forecasts, and plain-language Q&A from your real numbers.",
      },
      {
        question: "Can I delete all my data?",
        answer:
          "Yes. Disconnect a bank from Accounts, or delete everything — synced data, transactions, net worth entries, and chat history — in Settings. Your data is encrypted at rest and never sold.",
      },
      {
        question: "What is an AI assistant that knows your numbers?",
        answer:
          "Monae is an AI assistant that answers questions using your synced bank data, net worth entries, and liabilities — not generic financial advice. Ask about spending, debt, net worth, or cash flow and get answers computed from your actual data. Insights, not advice.",
      },
    ],
  },
  preFooter: {
    headline: "Meet your Personal CFO,",
    headlineAccent: "today.",
    subline:
      "Completely free while in beta. Connect your bank in about 60 seconds and see your first insights.",
    ctaHelper: "No card · Read-only Open Banking · Revocable anytime",
    stats: [
      { label: "Setup time", value: "~60 sec" },
      { label: "Price", value: "$0.00", highlight: true, sublabel: "In beta" },
      { label: "Bank passwords stored", value: "Never" },
    ],
  },
  privacy: {
    tagline: "Read-only Open Banking · No passwords stored · Revocable anytime",
  },
  auth: {
    tagline: "Know every cent of your finances.",
    taglineAccent: "clarified.",
    bottomBar: `${BRAND.name} — your Personal CFO`,
    credentialBadge: "Read-only · password stays with your bank",
  },
  metadata: {
    title: `${BRAND.name} — Personal CFO | Read-only Open Banking`,
    description:
      "Personal CFO that knows your numbers. Connect your bank in 60 seconds with read-only Open Banking, track net worth, and ask about spending and runway. Free while in beta. Insights, not advice.",
    keywords: [
      "Personal CFO",
      "AI assistant that knows your numbers",
      "Open Banking personal finance",
      "read-only bank connection",
      "AI personal finance advisor",
      "net worth tracker",
      "personal finance app",
      "wealth tracker",
      "liability tracker",
      "privacy first finance",
      "alternative to Emma",
      "alternative to Lumio",
      "cash flow forecast",
      "subscription tracker",
    ],
  },
  footer: {
    tagline:
      "Personal CFO with read-only Open Banking — your password stays with your bank, and access is revocable anytime.",
    bottomBar: `${BRAND.name} — your Personal CFO`,
  },
} as const;
