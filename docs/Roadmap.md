# SME Comply — Roadmap & Next Steps

Last Updated: 2026-12-03
Status: Core MVP Complete And Verified (40 Tests; Typecheck, Lint, And Production Build Pass).

## Completed Baseline

- 5-Question Onboarding With Sector/Council Licence Checklist Generation.
- Multi-Agency Licence Catalogue And Dynamic USD/ZiG Fee + Penalty Calculator With What-If Simulator.
- Organisation Profile Editing With Fee Recalculation And Licence Sync.
- Secure Document Vault (Magic-Byte Validation, Ownership Checks, Streaming Downloads).
- WhatsApp Reminder Engine (`mock` / Meta / Twilio), Idempotent Cron Sweep, Dashboard + Admin History.
- Offline PWA (Manifest + Service Worker) With Cache Clearing On Sign-Out.
- Admin Statutory Instrument Fee-Rule And Exchange-Rate Console.
- Unit And API Integration Tests Plus Project `Readme.md`.

## Next Steps (Priority Order)

### 1. Deployment & File Storage (Blocker) — High

- The vault currently stores files on local disk (`VAULT_STORAGE_DIR`), which breaks on serverless or multi-instance hosting.
- Decide the target: VPS with persistent disk, or S3/R2-compatible object storage.
- Abstract vault storage behind an interface, add signed or streamed access, and keep ownership checks.
- Acceptance: uploads survive deploys and are readable from any instance.

### 2. Security Hardening — High

- Rate limit `/api/auth/login`, `/api/auth/register`, and the notification sweep.
- Add security headers/CSP in `next.config.ts`.
- Add Origin/CSRF validation for cookie-authenticated mutations.
- Validate required environment variables at startup.
- Acceptance: rate-limit tests, header assertions, and fail-fast env misconfiguration.

### 3. Data Lifecycle & Scheduling — High

- Replace `prisma db push` with versioned migrations (`prisma migrate`).
- Run `/api/cron/notifications` on a guaranteed daily schedule (Vercel Cron, GitHub Actions, or host cron).
- Add retry/backoff for Meta/Twilio failures; consider milestone catch-up if a day is missed.
- Acceptance: migration baseline committed, scheduler documented, failures retried.

### 4. Test Depth — Medium

- Add Playwright E2E: onboarding → dashboard → upload → simulator → admin sweep.
- Add API tests for `PATCH /api/organization` (fee recalculation + licence sync) and `/api/admin/rules`.
- Acceptance: CI runs unit, integration, and E2E suites.

### 5. Field UX — Medium

- Offline banner and queued uploads.
- Replace/delete vault documents and renewal history.
- WhatsApp consent/preferences and opt-out.
- Accessibility pass on dialogs (focus restore, keyboard, reduced motion).
- Acceptance: documented WCAG 2.2 AA checks and clear offline failure states.

### 6. Operations — Medium

- Backups for MySQL and vault files.
- Error tracking/monitoring and request IDs.
- Audit trail for admin rule/rate changes.
- PDF compliance report export.
- Acceptance: restore drill documented and alerts on health failures.

## Open Decisions

- Deployment target (VPS vs serverless/cloud).
- Object storage provider (if cloud).
- Notification scheduler mechanism.

## Verification

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```
