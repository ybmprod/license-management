# SME Comply — Business Compliance Simplified

A mobile-first Progressive Web App (PWA) for Zimbabwean Small and Medium Enterprises (SMEs) to manage cross-agency regulatory compliance, calculate statutory fees in **USD & ZiG**, store compliance certificates, and receive automated **30-day, 14-day, and 3-day WhatsApp reminders**.

## Key Capabilities

- **5-Question Onboarding Wizard**: Auto-generates an SME's tailored license checklist by Sector (`Retail`, `Manufacturing`, `Construction`, `ICT Services`, `Other`), City/Council, Employee Count, and Annual Turnover.
- **Multi-Agency Coverage**: Pre-configured for **ZIMRA** (`ITF263`), **NSSA**, **EMA**, **PRAZ**, **POTRAZ** (`Form DP1 Data Controller`), **NECs**, **CIPZ**, and **Local City Councils**.
- **Dynamic Statutory Fee & Penalty Calculator**: JSON-based rule tables in MySQL/PostgreSQL (`fee_rules`) supporting `flat`, `per_employee`, `tiered`, `turnover_percentage`, and `composite` formulas with grace periods and USD/ZiG conversion—plus an interactive **What-If Fee Simulator**.
- **Secure Document Vault**: Upload PDFs or mobile camera photos (`PDF`, `JPEG`, `PNG`, `WebP` up to 10 MB) validated via magic bytes, stored outside `public/`, and served via ownership-checked streaming endpoints.
- **WhatsApp-First Notification Engine**: Idempotent `30D`, `14D`, `3D`, and `EXPIRED` deadline alerts supporting `mock` (local log), **Meta WhatsApp Cloud API**, and **Twilio**.
- **Offline-Resilient PWA**: Includes `manifest.webmanifest` and a Service Worker (`public/sw.js`) for low-data mobile reliability.

## Local Setup (Laragon / MySQL + Node.js)

1. Copy `.env.example` to `.env` and verify `DATABASE_URL`:
   ```env
   DATABASE_URL="mysql://root:@127.0.0.1:3306/licensing_management"
   ```
2. Install dependencies and push the schema:
   ```bash
   npm install --legacy-peer-deps
   npx prisma db push
   npm run db:seed
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.

## Demo Accounts

- **SME Owner**: `owner@hararehardware.co.zw` / `DemoSme123!`
- **Regulatory Admin**: `admin@compliance.co.zw` / `Admin123!`

## WhatsApp Notification Providers

Set `WHATSAPP_PROVIDER` in `.env` to control reminder delivery:

- `mock` (default): logs reminders locally for demos and offline testing.
- `meta`: requires `META_WHATSAPP_TOKEN` and `META_WHATSAPP_PHONE_NUMBER_ID`.
- `twilio`: requires `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_WHATSAPP_FROM`.

Trigger the 30d / 14d / 3d / expired sweep from the Admin Console, or with the cron guard:

```bash
curl -X POST http://localhost:3000/api/cron/notifications \
  -H "Authorization: Bearer $CRON_SECRET"
```

Dispatched alerts are idempotent per license renewal cycle and appear in the SME dashboard and Admin Console history panels.

## Verification Commands

```bash
npm test          # Vitest unit tests
npx tsc --noEmit  # TypeScript typecheck
npm run lint      # ESLint
npm run build     # Production Next.js build
```
