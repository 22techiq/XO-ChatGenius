# Changelog

## 3.0.0 — Account, team and recurring billing release

- Added email verification, resend-verification, password reset and session revocation.
- Added owner/admin/manager/supervisor/agent/viewer server-enforced permissions.
- Added email team invitations, role changes, access revocation, assignment controls and seat limits.
- Added IntaSend monthly card subscriptions, cancellation and subscription event verification.
- Added payment ledger sync for recurring invoices and one-time checkout payments.
- Added subscription expiry enforcement, three-day failed-renewal grace period and scheduled reconciliation for missed webhooks.
- Added monthly AI reply quotas and team-seat limits by plan.
- Added widget visitor/conversation persistence, per-visitor and per-IP throttles, and assignment-aware agent access.
- Replaced the old catch-all gateway with a strict public action allowlist and separate internal Vercel routes.
- Added CSP, HSTS, no-referrer policy and other security headers.
- Added Apps Script schema migration for new sheets/columns.

## Migration from v2

1. Replace the existing Apps Script `Code.gs` with v3 and run `setup()` again to add the new sheets and columns.
2. Add the new Resend and Cron environment variables to Vercel.
3. Existing v2 accounts must use **Resend verification email** before signing in. Their previous 3,000-round hashes are recognized and upgraded to the new 10,000-round format after successful sign-in.
4. Existing sessions may continue until their six-hour cache expiry, but unverified accounts must verify before protected API calls work.
5. Reconfigure the IntaSend webhook to subscribe to both `collection_event` and `subscription_event`.
6. Re-test one-time checkout and subscription events in sandbox before switching to live credentials.
