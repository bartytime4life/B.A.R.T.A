# Production Demand Desk

A dependency-free Node.js buyer/planner portfolio demo. Read a weekly production forecast, translate planned builds into component requirements, spot shortages before the build date, and record the decision you would make. The bundled plan is fictional; it is not employer or customer data.

## Run locally

Node 22 or newer:

```sh
npm test
npm start
```

Open http://localhost:3000. No database, package install, account, or API key. The server binds to loopback. Plan imports, buyer choices and sensitivity changes stay in the page; only the CSV you download persists. This is not a hosted multiuser app.

## Walk through it in 90 seconds

1. **Read the forecast.** Week of January 11: Frame forecast is 45, but firm orders are 50. Build 50, not 95. Review the Demand Drivers table.
2. **Find the gap.** Mounting bracket stock ends at 74 after week one. The next week has 120 due and needs 240, leaving a **46-unit shortage**.
3. **Take action.** With a 40-unit buffer, the bracket action needs 86 units and rounds to 100 in lots of 50. Release by January 4 for January 11 delivery. Record “Plan PO” or “Confirm inbound” and export the queue. The app doesn't contact anyone or place an order.
4. **Stress-test it.** Delay receipts by two weeks. When the normal lead-time window is already missed, investigate expediting or resequencing. Verify supplier dates and units before committing.

**Interview framing:** “I built a demo that reads a production forecast, turns it into material requirements, and shows which shortages I would act on first.” It demonstrates decision logic, not prior use of an employer's forecasting system or measured accuracy.

## How the plan works

- Gross build is the greater of uplifted forecast (rounded up) and firm orders per product/week. Never add the two in this demo. Component demand sums each build times its single-level BOM quantity.
- Scheduled receipts are counted at the start of each week. Baseline stock can go negative and keeps the backlog; it excludes proposed orders. A separate planning pass assumes earlier suggestions arrive as needed when sizing subsequent suggestions. Later suggestions are conditional on those earlier arrivals.
- A safety-stock breach is displayed separately from unmet demand. Order suggestions restore the buffer in lot multiples. Release date = need week minus lead time; anything before the plan start is flagged. This doesn't guarantee vendor capacity, expedite availability or inventory accuracy.
- Scenario controls adjust the entered forecast and move receipts, not orders. Receipts beyond the horizon are excluded. A custom `demo.json`-shaped plan uses Monday start, 1–26 weekly buckets, integer quantities, unique uppercase IDs, and matching BOM material IDs. Stock means usable opening stock; receipt arrays mean already-scheduled inbound.
- This is demand interpretation and basic materials planning, not a model trained to predict demand. No multilevel BOM, scrap, substitutions, inter-site transfers, service-level optimization, actual supplier lead-time validation, history-based forecasting, or ERP integration.

## Put it on GitHub

Unzip the project, then use the commands below from the extracted project folder with Git and GitHub CLI installed. Skip the login step if `gh auth status` shows the intended account. The repo starts **private**. Review the files before making it public; do not commit real supplier or employer data.

```sh
gh auth login
git init -b main
git add .
git commit -m "Build production demand and shortage planning demo"
gh repo create production-demand-desk --private --source=. --push
```

GitHub Actions is configured to test on Node 22 and 24 after push. Local tests cover the planning math, validations, CSV and HTTP entry point; GitHub CI is not verified until it runs.
