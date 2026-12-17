# Pocketwise · Two-minute demo

## Live login and AI

1. With internet connected, double-click **Start Pocketwise.command** on the configured Mac. Leave Terminal open. Choose **Create an account** with your Supabase organization email and a separate Pocketwise password. Open the verification link on this Mac, then sign in. Do this before class.
2. New accounts start empty. Add a ₹150 lunch under Food and a ₹60 bus ride under Transport with today’s date. Reload and point out that both are saved.
3. If the Gemini key is configured, open **AI assistant** and ask “How much did I spend on food today?” With just those two entries, the answer should be ₹150. Ask for the biggest expense or a category breakdown. Gemini interprets the question and Pocketwise calculates the totals.
4. For the sample receipt dated 5 November 2026, include the month and year in the question. The cloud AI interprets “this month” relative to today. Sign out after presenting.

## Offline fallback

Double-click **Pocketwise.html** and open it in Safari or Chrome. You can take this one file to another laptop. It includes the receipt scanner, sample receipt and fonts. No Terminal or internet connection is needed.

**Before presenting**, choose **Settings → Reset demo** and confirm. This replaces all demo changes in this browser, so export any data you want to keep first. You should see **₹2,089 spent**, **₹6,000 budget** and **₹3,911 left**.

## Walkthrough

1. **Overview** — “Pocketwise helps students see where their money goes and how much they can still spend.” Point out the daily chart and the category totals. Food starts at ₹565.
2. **Add expense** — Enter `College lunch`, ₹150 and Food. Keep the default date and save. Spending rises to **₹2,239** and Food rises to **₹715**.
3. **Budgets** — Set the monthly budget to ₹2,500. The warning appears because spending has crossed 80%. There is **₹261 left**.
4. **Ask Pocketwise** — Select “How much did I spend on food this month?” The answer is **₹715**. Select “How much do I have left?” to confirm **₹261**. The offline calculator uses the selected month and the saved entries.
5. **Expenses** — Search for `College lunch`. Export CSV to show how the selected records can go into a spreadsheet. Edit the entry or delete it and show the recalculated total.
6. **Scan receipt** — Click **Try sample receipt**. The browser reads the image. Show the detected text, check **CAMPUS CAFE**, **₹130** and **5 November 2026**, select Food and save. The app opens November 2026 and highlights the saved row. Switch back with the month picker or reset before the next run.

## If asked about the technology

- The interface uses HTML, CSS and JavaScript. It calculates totals in integer paise. The demo keeps expenses and budgets in browser storage. Moving the file to another computer does not transfer those records.
- Tesseract.js reads printed English receipts locally. The user checks the extracted fields. You can upload your own image, and manual entry is available if recognition fails.
- The portable demo answers supported questions with rules and arithmetic. The optional server version has separate integrations for Supabase accounts and Gemini question interpretation. The server requires a Supabase project and a Gemini API key for both features.
