# HANA: newsletter builder

A rebuild of app.hana.news. Pick a topic, and HANA researches the web for the best recent reads (weighted towards substantive long-form pieces), pulls each article's image and publication name, summarises everything with Claude, lets you edit and reorder, and sends to your list through Resend.

**Stack:** Next.js 15 · Tailwind · Tavily or Exa (search) · Claude or OpenAI (ranking + writing) · Resend (email) · SQLite (storage).

## The six steps

1. **Topic**: topic (the wand sharpens it into a research brief), 1–20 articles, 1–30 days back, custom URLs, tone, audience.
2. **Articles**: cards fill in as each summary finishes. Edit headline, publication, summary or image; drag (or keyboard: Space, arrows, Space) to reorder; delete; add by URL or "find 3 more". Long reads are badged.
3. **Customise**: title, style (HANA Blue / Bristol / Oxford / Media Morph), edition label, intro (AI draft optional), executive summary bullets.
4. **Preview**: desktop / tablet / mobile, plus the raw HTML to copy or download.
5. **Send**: subject, list (with subscriber counts), add recipients, **send a test first**, then a confirm dialog with the exact recipient count.
6. **Done**.

The dashboard lists drafts and sent editions. "New edition with these settings" copies last week's recipe (topic, counts, tone, style, list) and bumps "Edition 57" to "Edition 58".

## How research works (lib/research.ts)

1. Claude plans 5 searches: 2 news-angle, 3 depth-angle (analysis, features, interviews, long reads).
2. Tavily runs them with `start_date`/`end_date` for the window and returns full article text.
3. Filters: drop social/video/aggregator domains, homepages and tag pages, stubs under 250 words, anything dated before the window, and duplicate URLs (tracking parameters ignored) or headlines.
4. Claude ranks what's left on relevance → substance → length (over 1,200 words favoured) → variety (max 2 per publication, no two on the same story).
5. Each pick's own page is fetched for `og:image`, the publication name and the real publish date; anything that turns out to be out of window is dropped and the next pick is used.
6. Summaries run 3 at a time on the fast model, using the article's full text.

The search provider sits behind an interface in `lib/search.ts`. If Tavily's picks are still too news-heavy, implement `SearchProvider` for Exa and change one line.

## Run locally

```bash
cp .env.example .env.local   # fill in keys, or leave blank for demo mode
npm install
npm run dev                  # http://localhost:3000
```

With no keys it runs in **demo mode**: sample articles, and sends are logged instead of emailed. A banner shows which parts are in demo mode.

## Deploy on Render

Render runs HANA as an always-on server on a paid instance (Starter or above). Data lives on a Render **persistent disk** at `/var/data`. You don't need Turso.

**Easiest: the Blueprint.** In Render: **New → Blueprint**, pick this repo, and Render reads `render.yaml`. That creates the web service (Starter plan) with a 1 GB disk at `/var/data`, then asks you for each key. Fill them in and click **Apply**.

**Or by hand:** New → Web Service → this repo, then:
- Runtime **Node**, Build command `npm ci && npm run build`, Start command `npm start`, Health check path `/api/health`, instance type **Starter**.
- **Advanced → Add disk:** mount path **`/var/data`**, 1 GB.
- **Environment:** `TAVILY_API_KEY` (or `EXA_API_KEY`), `ANTHROPIC_API_KEY` (or `OPENAI_API_KEY`), `RESEND_API_KEY`, `EMAIL_FROM`, `APP_PASSWORD`, `SENDER_ADDRESS`, `TEST_EMAIL`, and `NODE_VERSION=22`.

You don't need `APP_URL` or `DATABASE_URL`: the app picks up Render's own address (`RENDER_EXTERNAL_URL`) and uses the disk. Without a disk at `/var/data` the app refuses to store data and says so. Then open **/setup**.

With a disk attached, deploys have a few seconds of downtime, and the service can't be scaled to multiple instances. That's fine for HANA.

## Deploy on Railway

Railway runs HANA as a normal always-on server, so long research requests are fine, and the database can live on a Railway **volume**. You don't need Turso.

1. Install the CLI: `npm i -g @railway/cli` (or `brew install railway`), then `railway login`.
2. In this folder: `railway init` (creates the project), then `railway up` (builds and deploys).
3. In the Railway dashboard, on the project canvas:
   - **Volume:** right-click the canvas → *Volume* → attach it to the HANA service with mount path **`/app/data`**. The app finds it automatically through `RAILWAY_VOLUME_MOUNT_PATH`, and without it the app refuses to store data.
   - **Domain:** service → *Settings* → *Networking* → **Generate Domain** (or run `railway domain`).
   - **Variables:** service → *Variables*. Add `TAVILY_API_KEY` (or `EXA_API_KEY`), `ANTHROPIC_API_KEY` (or `OPENAI_API_KEY`), `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` (the domain you just generated, with https://), `APP_PASSWORD`, `SENDER_ADDRESS`, `TEST_EMAIL`. Do **not** set `DATABASE_URL`.
4. Railway redeploys when variables change. If it doesn't, run `railway up` again.
5. Open **/setup** on your site. Every "required" row should be ticked, and Database should say *Railway volume*.

`railway.json` sets the start command and a health check on `/api/health`. Research streams progress to the browser, so Railway's proxy never sees an idle connection.

**Backups:** the volume is a single disk. Every so often, download `hana.db` with `railway volume browse`, or export your lists.

## Other hosts

- **Vercel:** works. Set `DATABASE_URL`/`DATABASE_AUTH_TOKEN` to a Turso database (turso.tech → Create database → copy URL, Create token).
- **Netlify:** not recommended. Requests stop after 10s (26s on request) and research takes 30–60s.

Tables are created automatically on first request, so there are no migrations to run.

## Tavily or Exa

Set `TAVILY_API_KEY`, `EXA_API_KEY`, or both. With both, step 1 has a **Research engine** switch per newsletter; `SEARCH_PROVIDER` (tavily or exa) sets which one new newsletters start on; without it, Exa (recommended). Schedules made before 8 Dec 2026 without an engine were pinned to Tavily. Each article card says which engine found it.

- **Tavily:** keyword-style search, strongest on this week's news. 2 credits per search, 5 searches per edition.
- **Exa:** meaning-based search, better at features, analysis and long reads. When Exa is active, HANA phrases its searches as descriptions of the ideal article. Exa also returns each article's lead image, used when a publisher blocks HANA from reading the page.

/setup shows which search engine is active.

## Local editions: region and favourite sources

Step 1 has **Readers' region** (default United Kingdom) and **Favourite sources**.
- **Region:** sets Tavily's `country` (with a region set, all Tavily searches run as "general", since that's where the country setting applies) and Exa's `userLocation`. It also tells Claude where the readers are, so it writes unambiguous searches ("Bristol England", not "Bristol") and rejects same-named places abroad (Bristol, Connecticut) when picking articles. Rejected articles are never added back, even if that leaves fewer than you asked for.
- **Favourite sources:** one domain per line, e.g. bristolpost.co.uk. Tavily prefers them (`include_domains_mode: prefer`) without limiting the search to them. For Exa, HANA adds one extra search limited to those sites. The ranker is told to favour them when quality is otherwise equal.
- If Tavily ever rejects these options, HANA retries the search without them rather than failing.

## Claude or OpenAI

Set either `ANTHROPIC_API_KEY` or `OPENAI_API_KEY`. If both are set, Claude is used unless `LLM_PROVIDER=openai`. Default models:

| | Ranking, title, subject, summary bullets | Per-article summaries |
|---|---|---|
| Claude | `claude-sonnet-5-5` (`ANTHROPIC_MODEL`) | `claude-haiku-5-5` (`ANTHROPIC_FAST_MODEL`) |
| OpenAI | `gpt-6.2-sol` (`OPENAI_MODEL`) | `gpt-6-luna` (`OPENAI_FAST_MODEL`) |

/setup shows which provider and models are active.

## Publishing through beehiiv

On step 4 (Preview) and step 5 (Send), **Copy for beehiiv** copies the edition as content-only HTML: the edition bar, intro, "In this edition" summary and articles, all with inline styles. It leaves out HANA's masthead and footer, because each beehiiv publication's template adds its own header, branding and unsubscribe footer. In beehiiv, add an **HTML snippet** block to the post and paste. Set the post title and subject line in beehiiv.

## Cost meter

Every paid call is recorded with its estimated cost and the newsletter it was for: Tavily and Exa searches, Claude and OpenAI requests, and Resend emails.
- **In the wizard:** "API cost so far" above each step; click it for a breakdown by provider and purpose (plan, rank, summary, compose).
- **On the dashboard:** an API cost column per newsletter, and API spend this month.

Prices: Tavily uses the credits it reports at $0.008 each (`TAVILY_CREDIT_USD` to change). Exa uses the cost it returns with each response. Claude and OpenAI use token counts × list price; built in for Claude Sonnet/Haiku 5.5 and GPT-6 Luna. Add others with `MODEL_PRICES`, otherwise they show as "unpriced". These are estimates; the providers' dashboards are what you're billed from. Usage is kept even if a newsletter is deleted, so monthly totals stay accurate.

## Schedules

**Schedules** (in the header) makes HANA research, write and email you a fresh edition on a timetable: every day, every weekday, or weekly on a chosen day, at a set UK time. Clock changes are handled. Start one from scratch, or from any newsletter's clock icon on the dashboard to reuse its settings.

- **It only ever emails the schedule's recipient (you), never a list.** The email has an "Open in HANA" link, and the edition is saved as a draft (marked "Auto" on the dashboard), so you can edit it, copy it into beehiiv or send it on.
- **If fewer than 3 good articles turn up,** you get a short "no edition this time" note instead. If research fails, you get a "failed" note, and it tries again at the next scheduled time.
- **Run now** sends an edition straight away without changing the timetable. **Pause** and **Resume** are on the same row.
- **How it runs:** the server checks for due schedules every minute itself (Render Starter is always on, so there's nothing extra to set up). A run that was due while the server was restarting runs once straight after. Each run is locked, so it can't run twice at once.
- **Optional backup trigger:** set `CRON_SECRET` (at least 16 characters) and have an external cron, such as a Render Cron Job or cron-job.org, call `POST https://<your-site>/api/cron` with the header `Authorization: Bearer <CRON_SECRET>`.
- **Cost:** each run is recorded in the cost meter like a manual edition.
- **To turn the timer off,** set `DISABLE_SCHEDULER=1`.

## Moving your lists over from the old HANA

Export each list as CSV and paste it into **Email lists → Add subscribers**. `email,name` columns, `Name <email>` lines and plain addresses all work. List names must be unique.

## Safety rails

- A test send to yourself is offered on every send, and the confirm dialog warns if you skipped it.
- The send request must quote the recipient count you confirmed; if the list changed in between, it stops.
- A newsletter is locked while sending, so a double-click can't send twice. If a send fails partway, it records how many went out rather than letting you resend to everyone.
- Unsubscribe needs a button click (corporate link scanners like Microsoft Safe Links open every link and would otherwise unsubscribe people). Gmail/Apple one-click unsubscribe headers are included.
- People who unsubscribed are never re-added by an import.
- Every email has an unsubscribe link, a "view in browser" link and your postal address (`SENDER_ADDRESS`), as UK PECR and US CAN-SPAM require.
- The whole app sits behind `APP_PASSWORD` except the unsubscribe and browser-view pages.

## Known limits

- Images are hotlinked from the publisher. A few sites block that, so check the test email; swap or remove any broken image on step 2.
- Single shared password, no per-user accounts.
- No open or click tracking and no scheduling yet. Resend webhooks and a Vercel cron are the natural next steps.
- Paywalled sites (FT, some Telegraph) often return only a teaser. These are filtered out as stubs rather than summarised from a teaser.


## Accounts and teams

Without Clerk keys HANA is one shared workspace (behind `APP_PASSWORD` if set), as before. With them, people sign up and work in **teams**: everything (newsletters, lists, schedules, unsubscribes, costs) belongs to the active team, and every query is scoped to it (`lib/context.ts`, `lib/db.ts`).

**Turning it on**
1. Create an application at clerk.com. Sign-in options: **Email address** with **verification code** (not links: corporate email scanners open links), **Google**, **Microsoft**. Turn passwords off.
2. In Clerk, **Organizations**: enable, **Membership required**. Leave "create first organization automatically" off so new users name their team on HANA's "Set up your team" page.
3. In Render, add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and `ADMIN_EMAILS` (your address), then **Save, rebuild and deploy** (the publishable key is built into the page).
4. Sign in with your `ADMIN_EMAILS` address. Your first sign-in moves everything from before accounts into your team, which becomes HANA's own approved team: it keeps `EMAIL_FROM`, `SENDER_ADDRESS` and no limits.

A Clerk **development** instance works straight away with Clerk's shared Google and Microsoft credentials (it shows a "development mode" badge). For launch, create the **production** instance: it needs DNS records on your domain and your own Google and Microsoft OAuth apps (Clerk's dashboard walks through both).

**Guardrails for open sign-up** (`lib/team.ts`; change on the Admin page per team)
- New teams get `FREE_EDITIONS_PER_MONTH` (10) editions a month: a newsletter counts once when it's researched; "find more" and Exa top-ups don't count again. Unapproved teams also stop at `FREE_SPEND_USD_PER_MONTH` ($3) of usage, whatever it went on.
- Until approved, a team can email only its own members (people who've signed in to it).
- Other teams send as "Team name via HANA" <the EMAIL_FROM address>, with their reply-to and postal address from Team settings; a postal address is required before they email readers.
- `/admin` (HANA admins only): every team's editions and spend this month; approve, and set limits. `/setup` is admin-only too. `ADMIN_CONTACT` is the address shown to trial teams for approval requests.
