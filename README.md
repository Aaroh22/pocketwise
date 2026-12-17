# Pocketwise — 5th Semester Mini Project for college.

A complete student expense-tracking web application with a responsive dashboard, monthly budgets, receipt OCR and expense-aware AI chat. Designed for Vercel, with no npm runtime dependencies or build step.

## Live version on the presentation Mac

Open **Start Pocketwise.command** from the configured project folder and leave its Terminal window open. The browser opens http://localhost:3000. If it is your first visit, use **Create an account**, confirm the email on this Mac, then sign in. Use the email linked to your Supabase organization for the built-in email service. [Supabase email restrictions](https://supabase.com/docs/guides/auth/auth-smtp) apply. Choose a new password specifically for Pocketwise.

Open **Save Gemini Key.command** to add or replace a [Google AI Studio key](https://aistudio.google.com/apikey). Paste it once and press Return. The prompt hides your input. Refresh the app and sign in to use **AI assistant**. The server sends the question and date to Gemini and calculates results using the signed-in account. Ask a question about an expense you have actually saved.

Keep .env.local private. Share only the prepared ZIP. The ZIP excludes this machine’s cloud settings.

## Presenting Pocketwise offline

Open **Pocketwise.html** in a browser for the offline demo. The file includes the English OCR engine, fonts, example image and application code. Use [the two-minute demo guide](DEMO.md) for the walkthrough and expected totals. A fresh demo has two months of sample expenses. Use Settings → Reset demo between presentations. Resetting replaces all demo edits.

Demo records are browser-local. Storage for local files depends on browser settings and file location. If storage is blocked, keep the tab open and export a CSV before closing. The exported CSV reflects the selected month, search and category filters.

## Running from source

Use Node.js 22.9 or newer from the project folder. There are no npm runtime dependencies.

```bash
npm start
```

Open http://localhost:3000. Without cloud credentials, this opens the same demo. With Supabase configured, choose **Explore offline demo** on the sign-in page to keep demo and cloud data separate. The standalone file always opens the demo and contains no runtime keys.

After changing the source, run `npm run build:demo` to regenerate Pocketwise.html. The server serves the original source files. Bundled third-party libraries, model, fonts and licenses are in `vendor/`. The portable builder adapts the embedded OCR worker to initialize the model by language code.

## Features

- Responsive dashboard, daily spending chart, category composition and month selection.
- Add, edit, delete, search and filter expenses. INR totals use integer paise calculations.
- Monthly budget editing, remaining balance and 80% / over-budget notices.
- Export filtered monthly expenses to CSV (spreadsheet-formula injection escaped).
- Browser OCR using Tesseract.js 6.0.1, English printed receipts, JPG/PNG/WebP up to 8 MB and 24 MP. Images remain in the browser. OCR runs with bundled assets, including on first use.
- Review extracted merchant, final amount and date before saving. Category is chosen by the user. Ambiguous/missing fields require human review; the date defaults to today if extraction fails. Receipt parser expects DD/MM/YYYY or DD-MM-YYYY; inspect other date formats manually.
- Email/password sign-up, confirmation, login, password-reset flow and sign-out through Supabase Auth.
- Supabase Postgres persistence with row-level security per account.
- Gemini interprets expense questions into a restricted query plan. Server validates the plan, fetches the authenticated user's records and computes exact results. Responses are deterministic text templates. No generated SQL is executed, and the model never calculates totals. It receives the question and current date, not the transaction ledger.
- Totals, category breakdowns, biggest expenses and comparison of two periods. Questions are independent, without conversational memory. No forecasting or financial advice.
- Database-backed chat quota: 30 attempts per account per India calendar day. Failed provider calls also consume a request.

## Optional cloud features

The next sections apply only to the server version. Only on a fresh installation, copy .env.example to .env.local. Preserve an existing .env.local file. Keep the private file out of submissions and archives.

## 1. Connect Supabase (required for real accounts)

1. Create a Supabase project at https://supabase.com/dashboard .
2. Open **SQL Editor**, paste the complete `supabase/schema.sql`, and run it once. The policies are creation statements; running the entire script a second time will report existing policies. Reuse the existing schema rather than disabling RLS.
3. Copy your project's URL and publishable / anon key from the API settings into `.env.local`:

```dotenv
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
GEMINI_API_KEY=YOUR_AI_STUDIO_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
```

**Never use a service-role or secret Supabase key here.** The public anon/publishable key is deliberately exposed by `/api/config`, because the browser needs it for Auth. RLS protects records. Keep the Gemini key server-only.

4. Enable email authentication. In Auth URL configuration, add `http://localhost:3000` to redirect URLs while developing. After deployment, set the Site URL to your Vercel domain and add that exact origin to redirect URLs. Email confirmations and password resets return there.
5. Restart `npm run dev` after environment edits. Sign up, confirm the email if enabled, and sign in. Empty cloud accounts begin with no sample data.
6. For public use, configure your own Supabase SMTP sender and Auth rate limits. Supabase's default email service is restricted. For CAPTCHA protection, first add the matching widget to the sign-up form, then enable it in Supabase; enabling it alone will block registration.

## 2. Connect Gemini (required for real AI chat)

Create a Gemini API key at https://aistudio.google.com/apikey and set `GEMINI_API_KEY`. Set `GEMINI_MODEL` to a model available to your account that supports `generateContent` JSON output. The default is `gemini-3.5-flash-lite`; model availability may change. Provider billing/quota is separate from the app. Keep the key out of browser JavaScript, Git and screenshots.

Example questions:
- How much did I spend on food last week?
- Show a category breakdown this month.
- What was my biggest expense yesterday?
- Compare my transport spending this month with last month.

Dates are interpreted using Asia/Kolkata. Weeks run Monday–Sunday. The dashboard month selector filters dashboard records, while cloud chat interprets the dates in your question relative to today. The offline calculator uses the selected month as “this month” and supports the previous month, comparisons and remaining budget. It is also available to cloud users when Gemini is unconfigured. Ambiguous/unsupported questions ask for clarification. Inspect the dates shown in every answer.

## 3. Upload to GitHub

Create an **empty** GitHub repository (no README or .gitignore), then inside this folder run:

```bash
git init
git add .
git commit -m "Build Pocketwise expense tracker with OCR and AI chat"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/pocketwise.git
git push -u origin main
```

Replace `YOUR_USERNAME`. GitHub may request authentication using its normal credential flow. `.env.local` is ignored. Confirm `git status` does not list a secret file before committing.

## 4. Deploy to Vercel

Changes pushed or merged into `main` deploy to the [live Pocketwise site](https://pocketwise-campus.vercel.app) once the Vercel build succeeds. Keep `.env.local` and presenter credentials out of Git.

### GitHub import (easiest)

1. Visit https://vercel.com/new and import the repository.
2. Framework preset: **Other**. Root directory: repository root (where `index.html` and `api/` live). Use the build settings in `vercel.json`. The build copies browser assets into `public/` and Vercel serves the functions from `api/`.
3. Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` to Production. Mark the Gemini key sensitive. Use separate credentials for previews.
4. Deploy. Add the resulting origin to Supabase Auth URL configuration.
5. Each later push to the main branch can trigger a production deployment through Vercel's Git integration.

### Terminal deployment

```bash
npx vercel login
npx vercel link
npx vercel env add SUPABASE_URL production
npx vercel env add SUPABASE_ANON_KEY production
npx vercel env add GEMINI_API_KEY production
npx vercel env add GEMINI_MODEL production
npx vercel --prod
```

Paste each value when prompted. If asked for a framework, select Other; use the build command and output directory in vercel.json. These commands upload the folder you're in, so run them inside `pocketwise`. Re-deploy after changing environment variables. For previews, add equivalent variables to the Preview environment. Vercel serves the UI statically and runs `api/*.js` as Node functions.

## Architecture

```
Browser interface → /api/data → Supabase Auth + Postgres/RLS
Receipt photo → Tesseract in browser → field parsing → user review → /api/data
Question → /api/chat → Gemini query plan → validation → user database → exact answer
```

## Files

- `index.html`, `style.css`, `app.js`: accessible responsive interface and workflows.
- `lib/domain.js`: validation, arithmetic, query execution and receipt field parsing.
- `lib/backend.js`: authenticated database access and server response utilities.
- `api/config.js`: public runtime configuration, never the Gemini key.
- `api/data.js`: authenticated expense CRUD and budget endpoints.
- `api/chat.js`: authenticated, quota-limited model interpretation and exact calculations.
- `supabase/schema.sql`: tables, ownership policies and atomic chat quota function.
- `server.mjs`: local development server; never serves .env files.
- `tests/`: domain and API tests.

## Validation and demo walkthrough

```bash
npm test
npm run check
```

Demo walkthrough: explore demo → add an expense → filter it in Expenses → edit it → set the monthly budget → ask a suggested demo question → export CSV → delete the expense → confirm totals update. Scan a clear printed receipt; review and correct its fields before saving.

Cloud acceptance checklist after adding your credentials:
1. Create two accounts. Each should see only its own expenses and budget.
2. Add a receipt-derived expense, reload and confirm it persists.
3. Ask the four example AI questions and compare the displayed dates and totals with the ledger.
4. Check invalid questions, an empty account, expired login and provider quota failures.
5. Test email confirmation/password reset on the final deployment domain.

The automated tests use mocked cloud responses. Separate live Supabase tests with two temporary accounts verified password login, logout, expense and budget persistence, account isolation and quota consumption. A live WebKit test verified the full signed-in Gemini workflow against a saved ₹135.25 food expense. The temporary accounts were removed. Confirm your own email before presenting.

## References

- https://vercel.com/docs/functions/runtimes/node-js
- https://vercel.com/docs/cli/deploy
- https://supabase.com/docs/guides/auth
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://ai.google.dev/gemini-api/docs/structured-output
- https://github.com/naptha/tesseract.js
- Huang et al. (2019), ICDAR2019 Competition on Scanned Receipt OCR and Information Extraction: https://arxiv.org/abs/2103.10213
- Yao et al. (ICLR 2023), ReAct: Synergizing Reasoning and Acting in Language Models: https://arxiv.org/abs/2210.03629

## Team

Shrusti Nayak · Valencia Rodrigues · Aaroh Bale · Praneel Patil

College mini-project, Gogte Institute of Technology. Guide: Prof. Girish Deshpande.

### Included receipt for a quick demonstration

Upload `examples/sample-receipt.png` in Scan receipt. Expected fields: CAMPUS CAFE, ₹130.00, 5 November 2026. Choose Food, review, and save. This is a generated demonstration receipt, not a real purchase.

### Verification

- 27 automated tests and the syntax checks passed.
- Headless WebKit and Chromium verified the portable demo offline and the local server. Checks covered expense creation, editing, deletion, reload, filters, CSV contents, budget thresholds, spending questions, month selection, reset and two OCR input methods.
- The included image was recognized as CAMPUS CAFE, ₹130 and 5 November 2026. Recognition on other images will depend on image quality and format.
