# Bob HQ: the BOBonajob app

One Next.js app with two sides on the same Supabase database:

- **Owner dashboard** (`/dashboard`) for Radin: Today, Sales pipeline, Clients, Approvals, Reports, Money.
- **Client portal** (`/portal`) for trades owners, installable on phones: Home, Leads, Approve, Reports, Account.

After sign-in, `/` sends owners to the dashboard and client members to the portal.
The full plan is in the roadmap doc (Phase 0 and Phase 1 are what this code covers).

## How it fits together

| Part | Where |
| --- | --- |
| Pages | `src/app/dashboard/*`, `src/app/portal/*` |
| Owner actions (save, send, invite, checkout link) | `src/app/dashboard/actions.ts` |
| Client actions (approve, rate leads, settings, billing) | `src/app/portal/actions.ts` |
| Stripe webhook | `src/app/api/stripe/webhook/route.ts` |
| Public checkout for the marketing site | `src/app/api/checkout/route.ts` |
| Sign-in (email code + Google) | `src/app/login`, `src/app/auth/callback` |
| Session refresh and sign-in redirect | `src/proxy.ts` |
| Database schema and access rules | `supabase/migrations/003_app.sql` |

Access is enforced twice: every server action checks the role, and Postgres row-level security
only lets a client read rows for their own business. The service role key is used only in
the webhook, invites and the few client actions that need it, always after a membership check.

## Setup, step by step

1. **Database.** In Supabase → SQL editor, run `supabase/migrations/003_app.sql` once.
   It only adds tables, columns, functions, policies and a private `drafts` storage bucket.
2. **Sign-in settings** (Supabase → Authentication):
   - URL configuration: Site URL `https://app.bobonajob.com`, redirect URL `https://app.bobonajob.com/auth/callback`
     (add `http://localhost:3000/auth/callback` for local work).
   - Email templates → Magic link: include `{{ .Token }}` so the email shows the 6-digit code.
   - Providers → Google: turn on and paste the Google OAuth client id and secret.
   - Before launch, set up custom SMTP (Resend works) so sign-in emails aren't rate-limited.
3. **Make yourself the owner.** Sign in once at `/login`, then run in the SQL editor:
   `update public.profiles set is_owner = true where email = 'your@email';`
4. **Netlify.** New site from this repo, then add the environment variables from `.env.example`
   and the custom domain `app.bobonajob.com`.
5. **Stripe.** Add a webhook endpoint `https://app.bobonajob.com/api/stripe/webhook` with the events
   `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`,
   `invoice.paid`, `invoice.payment_failed`. Turn on the Customer portal in Stripe settings.
   This replaces the old Netlify function webhook, so remove that endpoint once this one works.
6. **Email.** Create a Resend account, verify `bobonajob.com`, and set `RESEND_API_KEY`.
   Without it, emails are skipped and logged, and everything else still works.

## What happens when a client signs up

Pricing button or "Win this client" → Stripe Checkout → webhook creates the client and subscription,
marks the lead as won, and emails the client an invite. The first time they sign in with that
email, a database trigger links them to their business.

## Local development

```bash
cp .env.example .env.local   # fill in the keys
npm install
npm run dev
```

`npm run build` and `npm run lint` both pass.

## Not built yet (next phases)

Meta and Google syncing into `metrics_daily`, Meta lead forms into `client_leads`, phone push alerts,
automatic monthly reports, AI drafting, Twilio texts and the ElevenLabs phone agent.
The tables they need already exist.
