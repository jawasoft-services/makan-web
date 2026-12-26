<div align="center">

<img src="./public/makan-icon.svg" alt="Makan" width="72" height="72" />

# Makan — the website

**The app you open when you don't know what to order.**

Ten minutes with the menu and you still have no idea. So you order the safe thing.
Makan learns which dishes you'd choose again — from meals you actually ate.
Next menu, you'll know.

[makanofficial.com](https://www.makanofficial.com) · [Manifesto](https://www.makanofficial.com/en/manifesto) · [The standings](https://www.makanofficial.com/en/standings)

![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Firebase](https://img.shields.io/badge/Firestore-admin-FFCA28?logo=firebase&logoColor=black)
![i18n](https://img.shields.io/badge/languages-EN%20%C2%B7%20ID-FF9932)

</div>

---

## What this is

This is the **marketing + public web** for Makan — the food-diary app that helps you decide what to order. It is **not** the app itself (that's a separate React Native codebase). This repo is the front door: the story, the proof, and a public page for every restaurant people save meals at.

The whole site is built around one idea — **the minute before you order** — and everything on it earns its place against that.

### The pages that matter

| Route | What it does |
|---|---|
| `/` | The pitch, told as one meal: you sit down, the menu comes, you have no idea — and what Makan does about it. |
| `/places/[slug]` | **A public page for every restaurant on Makan** — its meals, its standing, and its 👑 Maître'D. This is what a shared restaurant link opens. |
| `/standings` | Live Eat-or-Yeet standings — restaurants ranked by real diner comparisons, by city. |
| `/manifesto` | Why Makan exists, in plain words. |
| `/story` · `/blog` | The origin, and the occasional real food story. |
| `/partner` | For restaurants — no cut of the bill, your name on every meal a guest saves. |
| `/privacy-policy` · `/tos` · `/*-deletion` | The honest legal surface. |

## The 👑 Maître'D

Every restaurant page has a Maître'D seat. The Maître'D is **whoever eats there most** — not who pays, not who follows. If nobody holds it yet, the page says so and invites you to claim it:

> *Be this restaurant's most loyal customer. Get treated like it.*

Hold the seat and you publish a tiny menu for strangers deciding what to order — *"Always order this / Try this if… / Good to know."* Restaurants **recognise** their regulars; they don't govern the app.

## Built with

- **[Next.js 16](https://nextjs.org)** (App Router) · **React 19** · **TypeScript** (strict)
- **[next-intl](https://next-intl.dev)** — every page in **English and Indonesian** (`/` and `/id`), because Makan is Indonesia-first, not Indonesia-translated
- **[Firebase Admin](https://firebase.google.com/docs/admin/setup)** — reads public aggregates and verifies live source records before exposing eligible public content
- **[Tailwind CSS](https://tailwindcss.com)** · **[Framer Motion](https://www.framer.com/motion/)** · **[Lenis](https://lenis.darkroom.engineering/)** — cream-and-saffron brand, scroll-driven scenes
- **[Leaflet](https://leafletjs.com)** + OpenStreetMap — the maps · **[Resend](https://resend.com)** + Google Sheets — the forms
- Deployed on **Firebase App Hosting**

## Getting started

```bash
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000).

You'll get the site, but the data-backed pages (`/places`, `/standings`) will show their empty states until Firebase credentials are set — they read live aggregates. To wire those up, copy the example env file and fill it in:

```bash
cp .env.local.example .env.local
# then set FIREBASE_* (a service account) and the rest
```

Local dev also falls back to `gcloud auth application-default login` if you'd rather not paste a service-account key.

To review the compiled draft against live Makan data with existing local Application Default Credentials:

```bash
MAKAN_WEBSITE_FIXTURES=0 FIREBASE_PROJECT_ID=munchies-expo ./node_modules/.bin/next build --webpack
MAKAN_WEBSITE_FIXTURES=0 FIREBASE_PROJECT_ID=munchies-expo ./node_modules/.bin/next start --hostname localhost --port 3471
```

This serves a local draft; it does not push or deploy. Live reads use `.next`, while `MAKAN_WEBSITE_FIXTURES=1` keeps automated checks in the separate `.next-fixtures` build. Run repeated browser checks with fixtures and use a bounded live check to confirm real content. Do not copy production keys into the repository. Email delivery remains unconfigured unless its separate environment variables are supplied.

### Credentials the deployed site needs

The site should run on a **least-privilege service account**, not the Firebase project's full admin key. Aggregates alone are insufficient: the live gallery, Maître d’ verification, venue claims and shared links also read their source records. Review the loaders in `lib/` when provisioning access; the cron writes aggregates and the photo loader writes its cache. A successful local ADC preview does not verify the deployed account's permissions. On Firebase App Hosting the forms use that existing website service account through ADC, with the leads Sheet shared to it as Editor and `GOOGLE_SHEET_ID` configured. No stored Sheets key or local impersonation setting belongs in the hosted runtime. `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` turn on the bot check for the contact and partner forms; without them the check is skipped and logged. Keep local credentials in ignored `.env.local`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Generate static images, then the production build |
| `npm run lint` | ESLint **+ the house checks** (see below) |
| `npm run check:i18n` | Every string exists in both EN and ID |
| `npm run check:contrast` | Brand colours meet contrast on the page |
| `npm run check:photo-credits` | Every photo has its credit |
| `npm run check:founder-decisions` | Locked copy/decisions haven't been quietly changed |
| `npm run venue-qr` | Mint a venue's QR landing page + print-ready card |

### The house checks 🏠

`npm run lint` runs more than ESLint. Because this is a small team shipping fast, a few **guardrails run on every lint** so mistakes can't sneak in: strings must exist in both languages, colours must pass contrast, photos must be credited, and copy the founder locked stays locked. If a check fails, it's usually telling you something true.

## How the data works

The **hourly Firebase Cloud Scheduler job** (`makan-web-aggregates`, project `munchies-expo`, region `us-central1`, `0 * * * *` in UTC) calls the existing bearer-protected `/api/cron/aggregates` endpoint to write the public venue, statistics and Eat-or-Yeet aggregates. Pages normally reuse these documents, but list/statistics readers can fall back to collection scans when the aggregate is missing or its heartbeat is over two hours old. The homepage also reads a live meal count and a bounded selection of public meal posts. Maître d’ identity and published orders use a separate five-minute verification window and read their current source records when that public aggregate is absent or stale; this fallback does not write an aggregate.

The directory also joins the app's current public restaurant projections, so new venues do not depend on the old city seed. Missing public venues, standings venues and eligible Maître d’ venues are recovered with exact-venue public-meal queries. Cards, venue pages, metadata and owner search share this recovery; arbitrary unknown IDs cannot trigger a meal scan. Restaurant metadata, total public-meal counts and venue content share successful hour-long caches and concurrent reads. Maître d’ eligibility retains its separate five-minute verification window. Test, retired and moved venue projections are excluded. Meal totals are separate from the gallery's 60-photo limit.

Index shards are checked against their manifest; a producer publishes the manifest only after content writes succeed, and the heartbeat last. Read failures are handled outside successful-result caches so a recovered provider can retry. Shared meal pages recheck public visibility per request and resolve current Makan handles. A missing live and persisted meal count is omitted rather than replaced with an invented number. None of these draft readers rewrites the live aggregates.

Restaurant photos reuse the existing Firestore photo cache. A missing or expired photo can call Google Places and update that cache, so opening a live-data page is not guaranteed to be free of paid calls or cache writes. Fixture mode bypasses these integrations. Public output is filtered by the loaders' visibility and moderation rules; credentials stay on the server.

## A note on the code being public

This is a marketing/content site — no secrets live in it (they're all environment variables). The app, its data, and its Firestore security rules live elsewhere. If you spot something that looks like a leak, please open an issue rather than a PR.

---

<div align="center">

*Made in Bali. Start with your next meal.* 🍜

</div>



### Local real-delivery review

Keep delivery credentials in ignored `.env.local`, never in source or screenshots. Firebase App Hosting uses its existing website service account automatically. For a local preview using the same identity, set `GOOGLE_SHEET_ID` and `GOOGLE_SHEETS_IMPERSONATE_SERVICE_ACCOUNT` to the approved spreadsheet and website service account. The signed-in local ADC user must have the explicitly approved Token Creator role on that service account; generated tokens are Sheets-scoped and last one hour. The spreadsheet must be shared with that service account as Editor. No service-account key is needed. This local configuration does not change the live site's environment.

The obsolete GitHub aggregate schedule and Vercel cron are retired. Standings/EOY snapshots share the existing one-hour reader cache and refresh on use; an already-open page needs navigation or reload. The two-hour heartbeat tolerance permits one missed hourly run before the live fallback. To inspect or exercise the existing job without deploying the website:

```bash
gcloud scheduler jobs describe makan-web-aggregates --project=munchies-expo --location=us-central1 --format='json(name,schedule,timeZone,state,lastAttemptTime,status)'
gcloud scheduler jobs run makan-web-aggregates --project=munchies-expo --location=us-central1
```

The run command writes the website aggregates through the deployed producer; it is an operational action, not a read-only check. Schedule changes should preserve the existing target, bearer credential, retry settings and deadline.


### Website measurement release condition

All website events now use the Firebase/Google Analytics adapter in `lib/website-analytics.ts`, independently of the hosting vendor. The existing web stream is `G-QM0LZQW7SZ`. `apphosting.yaml` sets `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` at BUILD time (Devon, 2 Dec 2026). Keep automatic/enhanced measurement, automatic user-provided data and Google signals disabled on that web stream; re-check them before each release. Besides page views and the named events, `lib/click-analytics.ts` records every button and link pressed as `element_clicked` with `kind`, `label` and `target` (internal path, outside host only, or `mailto`/`tel`). It never reads typed text or form values, and a link to a person's page keeps no label. A press on an App Store or Google Play link is counted once as `store_cta_clicked` (`platform`, the link's `data-surface`, `locale`); a control that sends its own named event carries `data-analytics-named` and is not counted twice. Event names use the app's snake_case scheme (Devon, 10 Dec 2026). The partner and contact forms send `partner_form_submitted` / `contact_form_submitted` with `outcome` (`success` or `error`) only.

Google reports nothing for visits sent with analytics storage denied (it only models them, and modelling needs 1,000 consenting users a day), so every allowed event is also sent to `/api/m`. That route checks origin, rate, a 1 KB size cap and the same name/field filter (`lib/web-event.ts`), drops crawlers, and writes one `makan_web_event` line to Cloud Logging: event, page path, allowed fields, device class and, on the first page view and every `store_cta_clicked`, the referring host, `utm_source`, `utm_medium` and `utm_campaign`. The install pop-up on `/id` (`components/home/InstallPopup.tsx`; phone visitors from Instagram, TikTok or our ads only) sends `homepage_section_viewed` with `section: install-popup` when it shows, and its button's `surface` is `home-popup`. App Hosting hands the route "Google" as every user agent, so the browser sends its own device class (phone, tablet or computer) and sends nothing at all from a crawler or automated browser; the header is only the fallback. Every event of a page load also carries the app's `src=` tag as `source` when it is one of `share`, `place`, `table`, `crown`, `email`, `whatsapp`, `qr` (anything else is dropped). The first page of a visit on a shared link's page sends `share_landing_viewed` (`link_kind`, `source`), and `/app` sends `app_redirect_opened` (`platform`, `source`) by beacon before it redirects. It never writes the IP address or user agent. Read it with `node scripts/website-traffic-report.mjs --days 7` (Cloud Logging keeps 30 days).

The adapter queues denied analytics/advertising storage before configuration, disables advertising signals, never runs Google on the share and handoff routes (`/invite`, `/taste`, `/claim`, `/u`, `/m`, `/p`; only our own count runs there, with the redacted path and no click labels), removes URL query/fragment data, and sends only the existing named event/field allowlist. It respects DNT/GPC and never starts in fixture mode. No cookie, browser storage or new client dependency is added. This is cookieless measurement, not a claim that Google processes no personal information. Provider receipt, stream settings and the behaviour of the actual hosted tag remain release checks; offline queue tests do not prove them.

Firebase local-source deployment uploads the working tree and rolls out the backend; a GitHub push alone does not do this for the currently archive-backed backend. `firebase.json` and `.gitignore` exclude local credentials and generated preview output. Keep the current production build for rollback and use the release packet before any deployment. Never use a production rollout as a preview.
