# Monae — Personal CFO

Personal finance app for the UK. Connect your bank with read-only Open Banking, track net worth, review subscriptions, forecast cash flow, and ask questions grounded in your numbers. Insights, not advice.

## Stack

- **Next.js 16** (App Router) on Vercel
- **TypeScript** + Tailwind CSS + shadcn/ui
- **Supabase** — Auth, Postgres, Storage, RLS
- **Plaid** — UK Open Banking (sandbox-ready)
- **Anthropic Claude** — Chat and categorisation

## Getting started

### 1. Clone and install

```bash
npm install
```

### 2. Supabase setup

1. Create a project at [supabase.com](https://supabase.com)
2. Run every file in `supabase/migrations/` in timestamp order, including `20251219000000_openbanking_cfo_v1.sql`
3. Enable Email auth in Authentication → Providers
4. Add your site URL to Authentication → URL Configuration:
   - Site URL: `http://localhost:3000`
   - Redirect URLs: `http://localhost:3000/auth/callback`

### 3. Environment variables

Copy `.env.example` to `.env.local` and fill in Supabase, Anthropic, and:

```
PLAID_CLIENT_ID=
PLAID_SECRET=
PLAID_ENV=sandbox
OPENBANKING_TOKEN_ENCRYPTION_KEY=   # 64 hex chars or 32-byte base64
CRON_SECRET=
```

The Accounts page stays usable without Plaid keys and shows that Open Banking is not configured yet.

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 5. Test Plaid Sandbox

1. Sign in and open **Accounts**
2. Click **Connect your bank**
3. In Plaid Link, choose a UK sandbox institution
4. Use Plaid sandbox credentials (`user_good` / `pass_good`)
5. Confirm balances and transactions appear, then try **Sync now** and **Disconnect**

Previously uploaded statements remain readable in Transactions.

## Deploy to Vercel

1. Push to GitHub and import in Vercel
2. Add all env vars from `.env.example`
3. Run the new Supabase migration
4. Confirm the daily cron `/api/cron/sync` is enabled
5. Update Supabase redirect URLs with your production domain

## Features

- **Accounts** — Connect banks, sync, re-consent, disconnect
- **Dashboard** — Income, outflows, surplus, category chart
- **Net worth** — Live cash balances plus manual assets and liabilities
- **Subscriptions** — Recurring bills, subscriptions, and income
- **Forecast** — 30–90 day cash path with scenario sliders
- **Check-in** — Weekly and monthly CFO summary plus UK key dates
- **Ask Monae** — Chat grounded in your data, with FCA-safe refusals
- **Settings** — Currency preference, one-click data wipe

## Scripts

```bash
npm run dev
npm run lint
npm run test
npm run build
```

## Privacy

- Bank passwords stay with the bank
- Read-only Open Banking access, revocable anytime
- Provider tokens encrypted at rest
- Row-level security on user tables
- One-click delete all data in Settings
