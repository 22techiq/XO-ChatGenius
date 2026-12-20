# ChatGenius by McOwino — v3.0

A multi-tenant AI customer-support SaaS application. The browser talks only to Vercel. Vercel owns the public API boundary, email delivery, IntaSend calls and scheduled jobs. Apps Script is a signed, server-to-server business/data service for Google Sheets and OpenAI.

## v3 features

### Customer support
- Workspace dashboard and monthly AI reply usage meter.
- OpenAI Responses API assistant grounded in each workspace's knowledge articles.
- Knowledge-base create, list and archive.
- Embeddable website widget with visitor identity, conversation persistence, AI answers, human handoff and agent-reply polling.
- Human inbox with conversation history, agent replies and assignment validation.
- Customer ticket creation, ticket listing and status updates.
- Website domain allowlist for the public widget and ticket intake.

### Identity and account security
- Workspace registration with email verification. Verification links expire after 24 hours.
- Password recovery email and one-use, 30-minute reset token.
- Passwords require at least 12 characters; salted, iterated SHA-256 hashes are stored, never plaintext passwords.
- Six-hour server-side sessions, session-version revocation on password reset or role change, login throttling, basic widget/ticket abuse throttles and one-time gateway HMAC replay protection. Existing v2 users can use the resend-verification flow; their legacy 3,000-round password hashes are transparently upgraded after a successful sign-in.
- Email delivery is server-side through Resend. Tokens are hashed in Sheets; raw tokens are only returned internally to Vercel to construct the email.

### Team and permissions
- Email invitations expire after seven days. One email address can currently belong to one workspace; multi-workspace account switching is not implemented.
- Roles: Owner, Admin, Manager, Supervisor, Agent and Viewer.
- Every protected operation is authorized in Apps Script; hiding a button in the browser is not the security boundary.
- Role changes revoke the member's existing sessions. Owner accounts cannot be removed or demoted by team controls.

| Capability | Owner | Admin | Manager | Supervisor | Agent | Viewer |
|---|---:|---:|---:|---:|---:|---:|
| Workspace read | Yes | Yes | Yes | Yes | Yes | Yes |
| Workspace settings | Yes | Yes | No | No | No | No |
| Knowledge read | Yes | Yes | Yes | Yes | Yes | Yes |
| Knowledge edit | Yes | Yes | Yes | No | No | No |
| AI assistant | Yes | Yes | Yes | Yes | Yes | No |
| Inbox read | Yes | Yes | Yes | Yes | Yes | Yes |
| Agent replies | Yes | Yes | Yes | Yes | Yes | No |
| Assign conversations | Yes | Yes | Yes | Yes | No | No |
| Tickets read | Yes | Yes | Yes | Yes | Yes | Yes |
| Ticket management | Yes | Yes | Yes | Yes | No | No |
| Analytics read | Yes | Yes | Yes | Yes | No | Yes |
| Team management | Yes | Yes | No | No | No | No |
| Billing management | Yes | Yes | No | No | No | No |

### Billing and entitlement
- Fixed monthly plans: Starter KSh 1,499; Growth KSh 3,499; Scale KSh 7,999.
- Automatic monthly card billing using IntaSend Subscriptions API. Customer, plan and subscription creation all happen in Vercel serverless functions; secret keys are never sent to the browser.
- Recurring subscriptions are **card-only** according to IntaSend's subscription product. M-Pesa is supported by hosted one-time checkout, but M-Pesa does not automatically renew through this recurring-card flow. Customers must be told this before they consent.
- Explicit recurring-billing consent is required in the UI and again in the serverless endpoint.
- IntaSend `subscription_event` webhooks are confirmed by fetching the current subscription directly from IntaSend before Apps Script updates entitlement.
- Daily Vercel Cron jobs run both the expiry sweep and a provider reconciliation sweep. Entitlement is also checked on every authenticated business operation and on public widget/ticket operations, so enforcement does not depend only on the cron job. Reconciliation checks a rolling batch of local subscriptions and pending invoices against IntaSend in case a webhook delivery fails.
- Failed renewals receive a three-day grace period. After the paid period and grace period, the workspace is blocked until payment is restored.
- Cancellation stops future IntaSend renewals; the workspace remains available through the paid period. The subscription plan is configured for 120 monthly billing cycles (10 years), not unlimited lifetime cycles.
- One-time hosted checkout remains available for manual M-Pesa/card renewals. A confirmed one-time payment adds 30 days to the later of today or the existing expiry; it does not create recurring billing. A browser redirect is never accepted as proof of payment; the webhook path verifies the invoice with IntaSend.

### Plan limits

| Plan | AI replies / month | Team seats |
|---|---:|---:|
| Free | 50 | 1 |
| Starter | 1,000 | 3 |
| Growth | 5,000 | 10 |
| Scale | 20,000 | 30 |

Usage is recorded in the `Usage` sheet by calendar month. Limits are enforced server-side before an AI response is requested.

## Architecture

```text
Customer browser / dashboard / embedded widget
                    |
                    v
        Vercel public serverless API
        - /api/gateway (allowlisted actions only)
        - /api/auth/email (verification + recovery)
        - /api/team/invite (email invitation)
        - /api/billing/subscribe (IntaSend recurring)
        - /api/billing/cancel
        - /api/billing/webhook (provider confirmation)
        - /api/cron/expire (scheduled enforcement)
                    |
           HMAC-SHA256 signed requests
                    |
                    v
       Google Apps Script data service
       - tenant isolation and RBAC
       - authentication and token validation
       - entitlement and usage enforcement
       - OpenAI Responses API
       - Sheets read/write and audit events
                    |
                    v
       Private Google Sheets database
```

### Important security boundary

The Apps Script deployment is technically reachable over the internet because Vercel must call it. It is not a browser-facing API: every POST must carry a fresh HMAC-SHA256 signature using a secret shared only between Apps Script Script Properties and Vercel Environment Variables. The gateway rejects actions that are not on its public allowlist. Internal actions such as payment confirmation, subscription state changes, email token creation and expiry sweeps are not exposed through `/api/gateway`.

Do not put `APPS_SCRIPT_URL`, `APPS_SCRIPT_SHARED_SECRET`, `OPENAI_API_KEY`, `INTASEND_SECRET_KEY`, `RESEND_API_KEY` or `CRON_SECRET` in HTML, JavaScript, GitHub Pages assets or a public repository.

## 1. Prepare Google Apps Script and Sheets

1. Create a Google Apps Script project.
2. Replace its `Code.gs` with `backend/Code.gs` from this project.
3. Under **Project Settings → Script Properties**, add:
   - `GATEWAY_SHARED_SECRET`: generate a random secret of at least 32 bytes (for example `openssl rand -hex 32`). Store it securely; the same exact value goes into Vercel as `APPS_SCRIPT_SHARED_SECRET`. Generate a different random value for `CRON_SECRET` and `INTASEND_WEBHOOK_CHALLENGE`; never reuse one secret across these systems.
   - `OPENAI_API_KEY`: your OpenAI API key.
   - `OPENAI_MODEL`: a model enabled for your API project, e.g. `gpt-4.1-mini`.
4. Run `setup()` once and authorize the requested Google permissions. It creates/migrates the database and stores `SPREADSHEET_ID`.
5. Deploy → **New deployment** → **Web app**. Execute as **Me** and access **Anyone**. The HMAC gateway, not Google's access setting, authenticates POST requests.
6. Copy the deployment `/exec` URL. Do not add it to frontend configuration.

The database sheets are: `Businesses`, `Users`, `Knowledge`, `Tickets`, `Conversations`, `Messages`, `Payments`, `VerificationTokens`, `PasswordResets`, `Invitations`, `Subscriptions`, `Usage` and `AuditLogs`.

## 2. Configure email delivery

1. Create a Resend account and verify a sender domain you control.
2. Create an API key with email-sending permission.
3. Use a sender such as `ChatGenius <no-reply@your-verified-domain.com>` for `EMAIL_FROM`.
4. Email verification, password recovery and team invitations will fail until the sender domain and API key are valid. If a registration email fails after the workspace record is created, configure Resend and use **Resend verification email** on the sign-in screen.

## 3. Configure Vercel

Import the project folder into Vercel (or push it to a private GitHub repository and import it). Use Node.js 20 or newer. Add these environment variables in **Project → Settings → Environment Variables**:

| Variable | Purpose |
|---|---|
| `APPS_SCRIPT_URL` | Apps Script `/exec` URL |
| `APPS_SCRIPT_SHARED_SECRET` | Exact match for `GATEWAY_SHARED_SECRET` |
| `APP_URL` | Canonical deployed HTTPS URL, e.g. `https://your-project.vercel.app` |
| `RESEND_API_KEY` | Resend server-side API key |
| `EMAIL_FROM` | Verified Resend sender identity |
| `INTASEND_SECRET_KEY` | IntaSend secret key (test key first) |
| `INTASEND_PUBLISHABLE_KEY` | Publishable key for the optional one-time checkout endpoint |
| `INTASEND_WEBHOOK_CHALLENGE` | Long random challenge configured identically in IntaSend |
| `CRON_SECRET` | Separate long random secret for the Vercel Cron endpoint |
| `CORS_ALLOWED_ORIGINS` | Optional comma-separated app and widget site origins |

If `CORS_ALLOWED_ORIGINS` is set, include the ChatGenius app origin and **every customer website origin** embedding the widget. If it is unset, the gateway reflects the request origin without credentialed cookies; Apps Script still validates each widget hostname against that business's domain allowlist. Never enable credentialed cross-origin cookies.

Redeploy after changing environment variables. Check `https://YOUR-DOMAIN/api/health`.

## 4. Configure IntaSend

1. Start with IntaSend **test/sandbox** credentials.
2. In the IntaSend dashboard, create a webhook pointing to:
   `https://YOUR-DOMAIN/api/billing/webhook`
3. Set the webhook challenge to exactly the value of `INTASEND_WEBHOOK_CHALLENGE`.
4. Subscribe to both `subscription_event` and `collection_event`.
5. Test a card subscription setup, activation, successful renewal, failed renewal and cancellation. IntaSend recurring subscriptions use card payments; hosted checkout can expose M-Pesa and other methods for one-time payments.
6. Switch to live credentials only after end-to-end tests and confirmation that recurring subscriptions are enabled on your IntaSend merchant account.

IntaSend webhooks do not carry an HMAC signature and failed deliveries are not automatically retried. The configured challenge is checked, and critical subscription/payment events are independently confirmed against IntaSend's authenticated API before the database is changed. The daily reconciliation job checks up to five due subscriptions and five pending invoices per run against the provider as a fallback; increase the batch size and schedule only after checking your Vercel execution limits and IntaSend API rate limits. Inspect and replay failed webhook deliveries in the IntaSend dashboard as well. Never trust a browser redirect or webhook body alone.

Official references:
- [IntaSend subscriptions guide](https://developers.intasend.com/guides/subscriptions/)
- [IntaSend webhooks](https://developers.intasend.com/guides/webhooks/)
- [IntaSend API authentication](https://developers.intasend.com/guides/authentication/)
- [IntaSend checkout](https://developers.intasend.com/guides/collections/checkout/)

## 5. Set up Vercel Cron

`vercel.json` schedules `/api/cron/expire` daily at 00:15 UTC and `/api/cron/reconcile` daily at 00:45 UTC. Vercel sends `Authorization: Bearer <CRON_SECRET>` when the `CRON_SECRET` environment variable is configured. The endpoint rejects calls without the exact bearer secret. Entitlement checks are also performed inline, so a delayed cron run does not grant expired customers access.

## 6. Configure workspace and widget

1. Open the deployed app and create a workspace.
2. Verify the account through the email link.
3. Sign in and add the customer-facing site hostnames under Settings (for example `shop.example.com`, without a path).
4. Open Website Widget and paste the generated snippet before `</body>` on the authorized site.
5. Test from an authorized domain and then an unauthorized domain. The latter should be rejected.

## 7. Test checklist before live launch

### Authentication and account recovery
- Register a new workspace and verify the email.
- Try signing in before verification; it must be rejected.
- Use resend verification and confirm old/new links behave as expected.
- Request password reset; use the link within 30 minutes; verify the old password and old sessions no longer work.
- Try expired and reused verification/reset tokens.

### Team security
- Invite a user as Agent and accept the invitation.
- Confirm Agent can reply but cannot change workspace settings, manage billing or invite members.
- Test Viewer read-only access and verify write actions are denied by Apps Script.
- Change a member's role and verify the previous session is revoked.
- Revoke a member and verify their session no longer works.
- Test seat limits for each plan.

### Support
- Add knowledge and test the assistant.
- Install the widget on an allowed hostname; test AI replies, handoff and human reply polling.
- Refresh the customer page and verify conversation identity persists for the browser session.
- Create a support ticket and update its status in the dashboard.
- Test the widget from an unlisted hostname.

### Billing
- Confirm the recurring-consent checkbox is mandatory.
- Complete a sandbox card subscription setup and confirm `subscription_event` activates the plan only after IntaSend confirms it.
- Simulate a missed webhook and confirm the daily reconciliation job syncs the provider status.
- Confirm a renewal event extends the entitlement date.
- Simulate a failed renewal and verify the three-day grace period.
- Cancel and confirm IntaSend stops future renewals while access remains through the paid period.
- Run `/api/cron/expire` with the correct CRON_SECRET in a controlled test and verify expiry.
- Send a fake webhook with the wrong challenge; it must be rejected.
- Confirm browser return to the app never activates a plan by itself.

### Security
- Verify browser DevTools never contains Apps Script URL, OpenAI key, IntaSend secret or Resend key.
- Verify direct `/api/gateway` calls to internal billing/auth actions are rejected.
- Verify old/replayed signed gateway requests are rejected.
- Rotate secrets if any are exposed.

## 8. Public and internal API surface

Public dashboard gateway actions (Bearer session required except widget and invite acceptance):
- `auth.login`, `auth.logout`
- `dashboard.get`, `analytics.get`
- `knowledge.list`, `knowledge.add`, `knowledge.delete`
- `assistant.chat`
- `inbox.list`, `inbox.assignees`, `inbox.messages`, `inbox.reply`, `inbox.assign`
- `tickets.list`, `tickets.create`, `tickets.update`
- `settings.get`, `settings.save`
- `team.list`, `team.accept`, `team.updateRole`, `team.remove`
- `billing.summary` (owner/admin only; available even when the paid workspace has expired so it can be renewed)
- `widget.chat`, `widget.history`, `widget.handoff`

Dedicated serverless routes:
- `POST /api/auth/email` — register, verify, resend verification, request recovery, reset password.
- `POST /api/team/invite` — authenticated invitation and email delivery.
- `POST /api/billing/subscribe` — create recurring card subscription.
- `POST /api/billing/cancel` — cancel recurring subscription.
- `POST /api/billing/webhook` — IntaSend event receiver and provider-side verification.
- `GET /api/cron/expire` — protected scheduled entitlement sweep.
- `GET /api/cron/reconcile` — protected scheduled provider reconciliation for missed webhooks.
- `POST /api/billing/checkout` — optional one-time hosted checkout.

Internal Apps Script actions for Vercel only include account token creation, subscription reservation/saving, payment confirmation, subscription webhook state changes and expiry sweeps. The public gateway allowlist does not expose them.

## 9. Operational limits and production caveats

This is a deployable SaaS MVP with server-side access control, but it is not independently penetration-tested or certified. Important constraints:

- **Google Sheets is not a transactional database.** Script locks protect selected operations and usage counters, but larger workloads, concurrent writes and large tables need PostgreSQL/managed database migration.
- Password hashing is salted iterative SHA-256 because Apps Script does not provide native Argon2id. It is stronger than a single digest but is not a substitute for a dedicated identity provider using Argon2id/bcrypt, MFA, verified-device controls and hardened session management for a high-value commercial platform.
- Session records are held in Apps Script Cache and expire after six hours. Users must sign in again after expiry. Session version checks revoke sessions after password reset, role change or member removal.
- Add production-grade IP-based rate limiting/bot mitigation (for example a managed edge rate limiter) before public launch. Apps Script login, password-reset and widget throttles are basic safeguards, not a complete anti-abuse service.
- Email sending depends on a correctly verified Resend domain and sender. Deliverability, SPF, DKIM and DMARC are the operator's responsibility.
- Recurring billing is card-only and configured for 120 monthly cycles. M-Pesa customers must renew through a separate one-time payment flow; it is not silently auto-debited.
- Plan pricing and quotas are constants in source code. Change them deliberately in both the Vercel subscription route and Apps Script `planLimits_` before publishing different plans.
- AI answers can be wrong. Do not use it as the sole decision-maker for legal, financial, medical or other high-impact customer decisions. Provide escalation and review.
- Add privacy notices, consent, data export/deletion, backup retention and applicable tax/invoicing workflows before operating commercially.

## Local development

Requires Node.js 20+ and Vercel CLI:

```bash
npm install -g vercel
vercel dev
```

Use `vercel env pull .env.local` for local secrets. Never commit `.env.local`.
