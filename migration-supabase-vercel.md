const db = globalThis.__B44_DB__ || { auth:{ isAuthenticated: async()=>false, me: async()=>null }, entities:new Proxy({}, { get:()=>({ filter:async()=>[], get:async()=>null, create:async()=>({}), update:async()=>({}), delete:async()=>({}) }) }), integrations:{ Core:{ UploadFile:async()=>({ file_url:'' }) } } };

# Moving this app to Supabase + Vercel

A plan, not a migration. Nothing below is done yet. Two facts shape it: the scanner is the
only backend logic, and the geo-block that hides Binance, Bybit and Bitget follows the IP, not
the platform. Moving hosts will not fix it; the relay does.

## What maps to what

| Here | There |
| --- | --- |
| `base44/entities/*.jsonc` | Postgres tables, one migration per entity, `created_date`/`updated_date`/`created_by_id` kept as columns |
| Row-level security rules | Postgres RLS policies, same shape: `auth.uid() = created_by_id` becomes the owner branch |
| Built-in auth (email, OAuth, MFA) | Supabase Auth; MFA is supported natively, so the `/mfa` screens can stay as they are |
| `base44/functions/*/entry.ts` | `api/*.ts` on Vercel, or a single route with a query param |
| Secrets page | Vercel environment variables (project settings, per environment) |
| `db.functions.invoke` | plain `fetch('/api/scanFundingArb')` |
| Real-time entity subscriptions | Supabase Realtime channels, only if you actually need live rows |

## Order of work

1. **Schema first.** Export the entity schemas, translate each to a SQL migration. Nothing in
   this app currently stores data, so this step is small: only `User`-adjacent tables exist.
2. **Auth.** Create the Supabase project, enable the same providers, port the five auth pages.
   Supabase returns a session object rather than a token, so the auth context changes shape.
3. **Functions.** `scanFundingArb` and `buildAtomicPlan` move almost verbatim: both are plain
   `fetch` calls with no platform SDK inside, except `auth.me()`. Replace that with Supabase's
   `getUser()` from the request's JWT.
4. **Cache.** The 30s in-memory cache dies with each serverless invocation. Move it to a
   Postgres row or Upstash Redis, otherwise every page load hits ten exchanges.
5. **Frontend.** Swap the SDK client for `fetch` plus the Supabase client. The scanner page,
   builder page and all carry components are already plain React and move unchanged.
6. **Relay.** Keep it. Vercel's egress is also refused by the three exchanges, so the Cloudflare
   Worker from `docs/relay-worker.js` stays part of the stack.

## Watch out for

- **Function duration.** Vercel's default is 10s (Hobby) to 60s (Pro). The scan currently runs
  two batches of venue calls; keep the batch size at six and the per-request timeout at 9s.
- **No long-lived cache.** See step 4.
- **Auth redirects.** Supabase magic links and OAuth callbacks need the exact deployed origin in
  the allow-list, including preview URLs, or sign-in silently bounces.
- **RLS is off by default** on new tables. Every table needs `alter table ... enable row level
  security` plus explicit policies, or the anon key can read everything.
- **Secrets are per environment.** `RELAY_BASE_URL` and `RELAY_TOKEN` must be set for preview
  and production separately.

## What does not change

The scanner's maths, the interval flags, the risk copy, the contract template, and the relay.
Only the host changes.
