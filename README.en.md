# PC Önerici (PC Recommender) — v2

[Türkçe](README.md)

Made for the AII452 course (instructor: Amr Hoca).

A mobile app that helps people in Turkey choose a computer. It pulls live listings from **Trendyol** and
**Hepsiburada**, reads the hardware from each listing title, scores CPU/GPU/RAM/SSD against a benchmark table,
and recommends three machines for the user's budget: **🏆 the strongest**, **💰 the best value**, and
**⚖️ a balanced pick** — with a plain-language comparison ("~18% faster but 16,000 TL more expensive").

v2 adds accounts with **two-factor authentication**, a **Polar** subscription (Premium), real-time **payment
notifications**, and several analysis features.

## Features

| | Free | Premium |
|---|---|---|
| Live listings | Trendyol, 1 page per query | Trendyol + Hepsiburada, 3 pages |
| 3 recommendations + comparison | ✓ | ✓ |
| Bottleneck / warning analysis | ✓ | ✓ |
| Natural-language search ("50 bine oyun laptopu") | ✓ | ✓ |
| Estimated game FPS (CS2, GTA V, Cyberpunk 2077) | — | ✓ |
| Price history (trend over 30 days) | — | ✓ |
| Favorites | 3 | unlimited |

Analysis features:
- **Parser** for listing titles: Intel Core i/Ultra/Core 3-7, AMD Ryzen / Ryzen AI, Apple M1–M5, Snapdragon X,
  RTX/GTX/RX/Arc/MX GPUs, integrated GPUs (inferred from the CPU when not written), RAM vs. VRAM disambiguation,
  SSD, screen size, refresh rate, laptop GPU **TGP (watts)**.
- **Scoring** weighted by purpose (gaming, software, video, office, general).
- **Recommendation**: Pareto filtering (never recommend a cheaper machine that is beaten on both price and
  performance), "best value" must reach ≥70% of the top machine's performance.
- **Bottleneck warnings**: weak U-series CPU with a strong GPU, 8 GB RAM for gaming, 60 Hz screen on a gaming
  laptop, low-TGP GPUs, old CPU generations, refurbished items.
- **FPS estimate**: soft-minimum of a GPU-bound and a CPU-bound limit per game, calibrated on a desktop RTX 4060.
- **Accuracy check**: users can mark parsed listings as correct/incorrect; the app reports real-world parser
  accuracy from these labels.

## Architecture

```mermaid
flowchart LR
  subgraph Phone[Expo app on the phone]
    UI[Screens] --> Engine[Parser + scoring engine]
    UI --> Scraper[Scraper]
  end
  Scraper -->|HTTPS| TY[Trendyol] & HB[Hepsiburada]
  UI -->|Auth + TOTP 2FA, RLS queries, Realtime| SB[(Supabase)]
  UI -->|invoke| CC[Edge Function: create-checkout]
  CC -->|Checkout API| Polar[Polar sandbox]
  Polar -->|signed webhook| WH[Edge Function: polar-webhook]
  WH --> SB
  SB -->|Realtime: subscription + notification| UI
```

Payment flow:

```mermaid
sequenceDiagram
  participant U as User (app)
  participant F as create-checkout
  participant P as Polar (sandbox)
  participant W as polar-webhook
  participant DB as Supabase DB
  U->>F: invoke (JWT, must be aal2 = 2FA verified)
  F->>P: POST /v1/checkouts/ (product, external_customer_id = user id)
  P-->>U: hosted checkout page (test card 4242 4242 4242 4242)
  P->>W: order.paid / subscription.active (Standard Webhooks signature)
  W->>W: verify HMAC signature + timestamp, de-duplicate by webhook-id
  W->>DB: upsert subscriptions, insert notification
  DB-->>U: Realtime event → "Ödeme alındı ✓" banner, Premium unlocked
```

## Security

- **2FA is mandatory**: after sign-up the user must enrol a TOTP authenticator (Google/Microsoft Authenticator);
  every new session requires the 6-digit code. Checkout is refused unless the session is at assurance level `aal2`.
- **Row Level Security** on every table; users only read their own subscription, notifications and favorites.
  Subscriptions and notifications can only be written by the webhook (service role).
- **Webhook verification**: HMAC-SHA256 over `id.timestamp.body`, 5-minute timestamp window, constant-time
  comparison, idempotency table so retried deliveries are processed once.
- **Secrets stay on the server** (Polar token, webhook secret); the app only contains the public publishable key.
- Payments run in **Polar's sandbox**: no real money moves.

## Project structure

```
BASLAT.bat / server.js      PC version: one-click launcher + local server
server/                     PC backend: JSON store, passwords/sessions/TOTP, Polar client + polling, API + SSE
web/                        PC (browser) UI
App.js                      mobile root: auth state machine, tabs, realtime, toast notifications
src/config.js               Supabase URL/key, Free vs Premium plan
src/data/benchmarks.js      GPU tables, CPU formula constants, FPS model, brands
src/data/demo.js            sample listings for offline demos (clearly labelled as not real)
src/engine/parse.js         listing-title parser
src/engine/score.js         scoring, filters, recommendation, comparison, bottlenecks, FPS
src/engine/nlsearch.js      Turkish natural-language query → filters
src/services/scraper.js     Trendyol/Hepsiburada fetching + generic JSON/HTML product extraction
src/services/search.js      search pipeline
src/services/backend.js     Supabase: auth, TOTP, subscription, realtime, favorites, price history, feedback
src/ui/*.js                 screens and components
supabase/migrations/        database schema + RLS
supabase/functions/         create-checkout, polar-webhook (Deno)
scripts/bundle-snack.mjs    builds snack/App.js (single file for Expo Snack)
scripts/accuracy.mjs        parser accuracy report on a labelled set
tests/                      unit tests (node:test) + UI end-to-end test with mocks
```

## Run on a PC (no Expo, no Supabase)

Double-click **`BASLAT.bat`** (Windows) or `baslat.command` (macOS/Linux). It starts a local server
(`server.js`, Node.js 18+, no npm install) and opens the app at `http://localhost:5173`. If Node.js is missing,
`BASLAT.bat` installs it with `winget`; it also runs the app from `%LOCALAPPDATA%` because Node.js can fail on
OneDrive-synced folders.

The PC version is self-contained — the local server (`server/`) replaces Supabase:

- **Accounts**: scrypt password hashes, HttpOnly + SameSite=Strict session cookie, login rate limiting.
- **2FA**: RFC 6238 TOTP (verified against the RFC test vectors), QR code for Google/Microsoft Authenticator,
  ±30 s clock tolerance, a code cannot be reused.
- **Polar subscription**: the user pastes a Polar sandbox token in ⚙️ Settings; the server creates the
  "PC Önerici Premium" product automatically, opens a hosted checkout, and — because Polar cannot send webhooks
  to `localhost` — polls `GET /v1/checkouts/{id}` every 3 s until the status is `succeeded`.
- **Notifications**: pushed to the browser instantly over Server-Sent Events (plus a desktop notification).
- **Shop proxy**: fetches Trendyol/Hepsiburada on the browser's behalf (only those domains).
- Data is stored in `~/.pc-onerici/veri.json`; the server listens on 127.0.0.1 only and rejects cross-site requests.

The PC UI (`web/`) reuses the mobile version's engine (`src/engine`) and search pipeline unchanged.

### PC settings

All optional, set as environment variables:

| Variable | What it does | Default |
|---|---|---|
| `PORT` | first port to try; if it is busy, the next 20 are tried | `5173` |
| `NO_OPEN` | when set, the browser does not open by itself | empty |
| `PCO_DATA` | path of the data file | `~/.pc-onerici/veri.json` |
| `POLAR_API_URL` | Polar API address | `https://sandbox-api.polar.sh` |
| `PCO_FAKE_SHOP` | testing: use sample listings instead of the shops | empty |
| `PCO_FAKE_POLAR` | testing: open a local, fake payment page (use the token `polar_oat_test`) | empty |

The data file is not encrypted and also holds the Polar token entered in Settings, so do not share it.
Passwords are stored only as hashes.

## Setup

1. **Supabase**: create a project → SQL Editor → run `supabase/migrations/001_schema.sql`.
   For an easier demo, turn off *Authentication → Email → Confirm email*.
2. **Edge Functions**: Dashboard → Edge Functions → *Deploy a new function → Via Editor*, create
   `create-checkout` and `polar-webhook` from the files in `supabase/functions/`. In each function's settings
   turn **Verify JWT off** (both functions authenticate in code).
3. **Polar sandbox** (sandbox.polar.sh): create an organization, a monthly product, an Organization Access Token
   with `checkouts:write`, and a webhook endpoint
   `https://<project>.supabase.co/functions/v1/polar-webhook` (format *Raw*; events `order.paid`,
   `subscription.*`).
4. **Secrets** (Supabase → Edge Functions → Secrets): `POLAR_ACCESS_TOKEN`, `POLAR_PRODUCT_ID`,
   `POLAR_WEBHOOK_SECRET`.
5. **App**: put the project URL and publishable key in `src/config.js` (or in the config section of
   `snack/App.js`), then run with `npx expo start`, or paste `snack/App.js` into snack.expo.dev and open it in
   Expo Go. Snack dependencies: `@supabase/supabase-js`, `@react-native-async-storage/async-storage`.

Without step 5's keys the app still runs in guest mode (free plan, no account features).

## Tests

```
npm test                 # unit tests (Node.js 22.18+): parser, scoring, NL search, scraper, webhook signatures, TOTP (RFC 6238), local API + Polar flow
npm run test:ui          # UI end-to-end with mocked React Native + Supabase: sign-up → 2FA → search → checkout → notification
npm run test:web         # PC version in real Chromium (Playwright): guest search → sign-up → 2FA (real QR/TOTP) → Polar → payment → notification
npm run accuracy         # parser accuracy on tests/fixtures/titles.json (or pass your own labelled JSON)
```

`tests/fixtures/titles.json` is a curated regression set of 42 titles written in Trendyol/Hepsiburada style.
Real-world accuracy should be measured on live listings with the in-app **Doğruluk kontrolü** (accuracy check).

## Limitations

- CPU/GPU scores and FPS numbers are approximations (±25%), not live benchmark data.
- Scraping depends on the shops' page/API structure and can break or be blocked (Hepsiburada often blocks bots).
  The app shows per-source status and falls back to clearly labelled sample data.
- Premium gating is enforced in the client; a production app would also enforce it on the server.
