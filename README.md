<div align="center">

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/images/logos/tiu-logo-white.png"><img src="public/images/logos/tiu-logo-dark.png" alt="Techno India University" height="44"></picture>
  &nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/images/logos/vivarta-white.png"><img src="public/images/logos/vivarta-dark.png" alt="Vivarta" height="52"></picture>
  &nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/images/logos/mlh-logo-white.svg"><img src="public/images/logos/mlh-logo-color.svg" alt="Major League Hacking" height="40"></picture>
  &nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/images/logos/takshila-white.png"><img src="public/images/logos/takshila-dark.png" alt="Takshila" height="44"></picture>
  &nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/images/logos/cloudflare-white.svg"><img src="public/images/logos/cloudflare-color.svg" alt="Cloudflare" height="40"></picture>
</p>

<br />

![Vardaan landing page](docs/home.jpg)

<br />

**Call Vardaan, say what you need in your own language, and it gets done.**<br />
Quietly in the background, or live with you on the line. No apps, no screens, no typing.

![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38BDF8?logo=tailwindcss&logoColor=white)
![Sarvam](https://img.shields.io/badge/Voice-Sarvam_AI-6A55D8)
![Cloudflare](https://img.shields.io/badge/Deployed_on-Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)
![HackDay TIU](https://img.shields.io/badge/HackDay_TIU-Best_Use_of_Cloudflare-E73427)
![License](https://img.shields.io/badge/License-Apache_2.0-blue)

</div>

---

## Why Vardaan

Getting everyday things done still means switching between apps, typing on small screens and
waiting on hold. That shuts out people who aren't comfortable with apps, and wastes everyone
else's time.

Vardaan turns a phone call into a personal agent. You describe the task in plain speech, in
English, Hindi, Hinglish or another Indian language. Vardaan plans the steps, checks the details
with you and does the work. It never acts on anything that matters without your approval.

It works in two modes:

| Mode | What happens |
|---|---|
| **Call & Cut** | Say what you need and hang up. Vardaan works in the background and calls you back with the result. |
| **Talk & Help** | Stay on the line and work it out together: a confusing bill, a form, a decision or a reply to draft. |

---

## Contents

- [Why Vardaan](#why-vardaan)
- [HackDay TIU](#hackday-tiu)
- [Built on Cloudflare](#built-on-cloudflare)
- [What it can do](#what-it-can-do)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Phone calls and integrations](#phone-calls-and-integrations)
- [Project structure](#project-structure)
- [API reference](#api-reference)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Team](#team)
- [License](#license)

---

## HackDay TIU

Vardaan is **Team Fantastic 4**'s project for **HackDay TIU**, the hackathon at **Vivarta**, the
technical fest of **Techno India University, West Bengal**.

**Track: Best Use of Cloudflare**

---

## Built on Cloudflare

Vardaan uses Cloudflare in four places:

| Cloudflare product | How Vardaan uses it |
|---|---|
| **Cloudflare Workers** | Hosts the whole app (pages, API and the agent) on Cloudflare's global network, close to callers across India, built with OpenNext. |
| **Cloudflare D1** | Stores users, tasks, drafts, memories, reminders, calls and messages in a serverless SQL database (`migrations/0001_vardaan.sql`). |
| **Workers Builds** | Connected to this repository: every push builds and deploys automatically, with the result shown on the commit in GitHub. |
| **Cloudflare Tunnel** (`cloudflared`) | `npm run phone` opens a free quick tunnel, so Sarvam's voice agent can reach a laptop during development with no account and no port forwarding. |

---

## What it can do

**On a call or in the dashboard**

- **Reminders that call you.** "Remind me to call Maa on Sunday at 7." "Call me back in 5 minutes." When it's due, Vardaan rings you.
- **Reminders that call your family.** "Remind Maa every day to take her medicines." Vardaan phones her at each dose time, says whose assistant it is and names the medicine. On that call it has no tools and shares nothing else about you.
- **Knows your dashboard.** Ask "what are my tasks?" on a call and Vardaan answers from your task list, with or without Google connected.
- **Email, SMS and WhatsApp drafts.** Written in your words, sent only after you approve them.
- **Web research.** Prices, comparisons and how-tos, summarised and read back to you.
- **Google Calendar.** Check your schedule and book events, with a Meet link if you want one.
- **Gmail.** Search and read your inbox: "Any unread emails from my professor?"
- **AI usage you can see.** A ring on the dashboard shows the AI tokens Vardaan spent today against a daily budget, and every task and call shows its own count.
- **Coding tasks by phone.** "Fix the login bug while I'm out." Vardaan hands it to a coding agent in your GitHub repo, calls you when the pull request is ready, and merges only when you say yes.
- **Weather.** Today's weather or the forecast for any place.
- **Memory.** Remembers your city, contacts and preferences. You can see and delete everything it knows.
- **Emergency alerts.** "Alert my emergency contact" emails them straight away.

**Built for trust**

- Opens every call by saying it is an AI assistant.
- Pauses and asks when information is missing, instead of guessing.
- Every message waits for your approval before it is sent.
- Every call, transcript, task and draft is recorded in one dashboard.

**Ways to talk to it**

- **Phone:** Vardaan rings your mobile, or you call its number.
- **Browser:** a free hands-free voice call from the dashboard, in Chrome or Edge.
- **Dashboard:** type a task and follow its progress live.

---

## How it works

```mermaid
flowchart LR
    U([You]) -- speaks --> S[Sarvam voice agent<br/>speech to text, text to speech]
    S -- "ask_vardaan tool" --> T["/api/sarvam/turn"]
    T --> A[Vardaan agent<br/>LLM with tools]
    A --> TOOLS[Web search, Calendar, Gmail,<br/>weather, drafts, reminders, memory]
    A -- reply --> S
    S -- speaks --> U
    A -- "hand off" --> BG[Background task]
    BG -- "result ready" --> CALL[Calls you back]
    S -- "call ended" --> W["/api/sarvam/webhook"] --> D[(Call log and transcript)]
```

1. You press **Call me** in the dashboard, call Vardaan's number, or a reminder comes due.
2. Sarvam's voice agent handles the audio and passes each thing you say to `/api/sarvam/turn`.
3. Vardaan's agent decides what to do, calls its tools and replies. Sarvam speaks the reply.
4. Longer work is handed off as a background task, and Vardaan calls you back when it's done.
5. When the call ends, Sarvam posts the outcome and the full transcript to the webhook.

The agent tries several AI providers in order (**OpenAI, then Groq, then Gemini**) and falls back
automatically if one is out of credit or fails.

---

## Tech stack

| Area | Technology |
|---|---|
| Framework | Next.js 15 (App Router), with the frontend and backend in one app |
| UI | React 19, TypeScript, Tailwind CSS 4 |
| AI | Any OpenAI-compatible API: OpenAI, Groq and Gemini, with automatic fallback |
| Voice and telephony | Sarvam Voice Agents (speech in Indian languages, outbound and inbound calls, webhooks) |
| Web search | Tavily or Brave, with a DuckDuckGo fallback that needs no key |
| Integrations | Google Calendar and Gmail (OAuth), GitHub with the Claude Code GitHub Action, SMTP email |
| Auth | HMAC-signed session cookies, scrypt password hashing |
| Storage | Cloudflare D1 on Workers, JSON for local development (`data/db.json`) |
| Hosting | Cloudflare Workers via OpenNext, deployed by Workers Builds on every push |
| Tunnel | Cloudflare Tunnel (`cloudflared`) or ngrok, so Sarvam can reach your local machine |

---

## Getting started

### Requirements

- **Node.js 20+** and npm
- At least one AI key: [OpenAI](https://platform.openai.com), [Groq](https://console.groq.com) (free) or [Google AI Studio](https://aistudio.google.com) (free)
- For real phone calls: a [Sarvam](https://dashboard.sarvam.ai) account with credit and an active phone number

### 1. Clone and install

```bash
git clone https://github.com/pradhan-not-found/hackday-tiu.git
cd hackday-tiu
npm install
```

### 2. Add your keys

```bash
cp .env.example .env.local
```

The minimum to run the app:

```env
AUTH_SECRET=<random string>   # node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
GROQ_API_KEY=gsk_...          # or OPENAI_API_KEY / GEMINI_API_KEY
```

`.env.local` is git-ignored. Never commit real keys.

### 3. Run it

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, and give Vardaan its first task.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app at http://localhost:3000 |
| `npm run phone` | Starts the app **and** the tunnel, prints the URLs for Sarvam, and rings your phone when you press Enter |
| `npm run tunnel` | Starts only the ngrok tunnel, for use alongside `npm run dev` |
| `npm run build` | Production build |
| `npm run test:d1` / `test:github` / `test:reminders` / `test:worker` | D1 storage, the GitHub coding-task flow, reminder rules, and the packaged Worker |
| `npm start` | Runs the production build |

---

## Configuration

All settings live in `.env.local`. See [.env.example](.env.example) for the full template.

| Variable | Needed for | Purpose |
|---|---|---|
| `AUTH_SECRET` | Production | Signs session cookies (generated automatically in local development) |
| `OPENAI_API_KEY` | AI (one of three) | Tried first. Model set by `OPENAI_MODEL` |
| `GROQ_API_KEY` | AI (one of three) | Free tier. Used if OpenAI is missing or fails. Answers first on live calls (fastest) |
| `GROQ_API_KEY_2` | Optional | A second free Groq account, used when the first hits its per-minute limit |
| `GEMINI_API_KEY` | AI (one of three) | Free tier. Last fallback. Model set by `GEMINI_MODEL` |
| `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` | Optional | Any other OpenAI-compatible server, tried before the others |
| `TAVILY_API_KEY`, `BRAVE_API_KEY` | Optional | Better web search |
| `SARVAM_API_KEY`, `SARVAM_AGENT_API_KEY` | Phone calls | Sarvam API keys |
| `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID` | Phone calls | Your Sarvam organisation and workspace |
| `SARVAM_APP_ID`, `SARVAM_APP_VERSION` | Phone calls | Your published Vardaan voice agent and its version |
| `SARVAM_CONNECTION_ID`, `SARVAM_PHONE_NUMBER` | Phone calls | The telephony connection and Vardaan's number (E.164, e.g. `+9180XXXXXXXX`) |
| `SARVAM_WEBHOOK_SECRET` | Phone calls | Shared secret that proves requests come from Sarvam |
| `PUBLIC_URL` | Phone calls | Public HTTPS address Sarvam can reach (your ngrok static domain locally) |
| `NGROK_AUTHTOKEN` | Phone calls | Used by `npm run tunnel` and `npm run phone` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Google Calendar and Gmail |
| `DAILY_TOKEN_BUDGET` | Optional | What the dashboard's token ring fills up to each day (default `200000`; not a hard limit) |
| `GITHUB_WEBHOOK_SECRET` | Optional | Instant call-backs when the coding agent finishes (GitHub repository webhook) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional | Sending email over SMTP |
| `NEXT_PUBLIC_SITE_URL` | Production | Canonical site URL |
| `APP_TIMEZONE` | Optional | Time zone for reminders and calendar (default `Asia/Kolkata`) |

---

## Phone calls and integrations

### Real phone calls (Sarvam)

Step-by-step guide: **[docs/SARVAM_SETUP.md](docs/SARVAM_SETUP.md)**.

1. In Sarvam, add credit, get an active phone number and assign it to your voice agent.
2. Give the agent an `ask_vardaan` API tool pointing to `https://<PUBLIC_URL>/api/sarvam/turn`, and set the webhook to `https://<PUBLIC_URL>/api/sarvam/webhook?token=<SARVAM_WEBHOOK_SECRET>`.
3. Fill in the `SARVAM_*` variables, `PUBLIC_URL` and `NGROK_AUTHTOKEN`.
4. Run `npm run phone`, add your mobile number in **Settings**, and press **Call me**.

### Google Calendar and Gmail

Step-by-step guide: **[docs/GOOGLE_SETUP.md](docs/GOOGLE_SETUP.md)**.

Create a Google OAuth client, add the keys, then open **Settings → Apps → Connect Google**.

### GitHub coding tasks

Step-by-step guide: **[docs/GITHUB_SETUP.md](docs/GITHUB_SETUP.md)**.

1. Install the Claude Code GitHub Action in your repository.
2. Create a fine-grained token for that repository (Contents, Issues and Pull requests: read and write; Actions: read).
3. Open **Integrations → GitHub → Set up**, and paste the repository and the token.
4. Call Vardaan: "Add a dark mode toggle to the settings page, I'm heading out." It opens an issue for the agent, calls you back when the pull request is ready, and merges it when you say yes.

---

## Project structure

```text
app/
  page.tsx                 Landing page
  app/page.tsx             Dashboard (login required)
  login/, signup/          Account pages
  docs/, how-it-works/,    Public content pages
  use-cases/, faq/, team/
  api/                     Backend (see API reference)
components/
  dashboard/               Dashboard UI: tasks, calls, drafts, settings
  landing/                 Landing page sections
lib/
  agent.ts                 The agent: planning, tool calls, background tasks
  app-tools.ts             Calendar, Gmail, weather and emergency-alert tools
  voice.ts                 One conversational turn on a call
  phone.ts                 Placing and tracking calls
  sarvam-calls.ts          Sarvam Voice Agents client and webhook parsing
  call-script.ts           Opening line for each kind of call
  llm.ts                   OpenAI-compatible client with provider fallback
  search.ts                Web search (Tavily, Brave, DuckDuckGo)
  google.ts                Google OAuth, Calendar and Gmail
  scheduler.ts             Reminder calls and clean-up of stuck calls
  db.ts                    D1 queries and local JSON storage
  auth.ts                  Sessions and password hashing
  mail.ts, drafts.ts       Email sending and draft approval
scripts/
  phone.mjs                `npm run phone`
  tunnel.mjs               `npm run tunnel`
docs/                      Setup guides and screenshots
data/                      Created at runtime: db.json, auth-secret (git-ignored)
```

---

## API reference

All routes are under `/api` and need a signed-in session unless noted.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health check (public) |
| `GET` | `/api/status` | Which integrations are configured |
| `GET` | `/api/agent/status` | The agent's current state: idle, working or on a call |
| `POST` | `/api/agent/talk` | One turn of a browser voice or chat conversation |
| `GET` / `POST` | `/api/tasks` | Everything for the dashboard / create a background task |
| `GET` / `DELETE` | `/api/tasks/:id` | Get or cancel a task |
| `POST` | `/api/tasks/:id/answer` | Answer a question the agent asked |
| `POST` | `/api/tasks/:id/drafts/:draftId` | Approve, edit or discard a draft |
| `GET` | `/api/calls`, `/api/calls/:id` | Call history and transcripts |
| `POST` | `/api/voice/call-me` | Ring the signed-in user now |
| `POST` | `/api/calls/request` | Ring the user about a specific task |
| `POST` | `/api/sarvam/turn` | Sarvam tool endpoint (secured by the shared secret) |
| `POST` | `/api/sarvam/webhook` | Sarvam call result and transcript (secured by the shared secret) |
| `GET` / `POST` | `/api/memories`, `/api/reminders` | List or add memories and reminders |
| `PATCH` / `DELETE` | `/api/memories/:id`, `/api/reminders/:id` | Edit or delete one. Reminders take `callPhone`, `callName` and `repeat: "daily"` |
| `GET` / `POST` | `/api/profile` | Phone number, call language and emergency contact |
| `GET` | `/api/google/connect`, `/api/google/callback` | Connect Google (OAuth) |
| `POST` | `/api/google/disconnect` | Disconnect Google |
| `POST` | `/api/github/connect`, `/api/github/disconnect` | Link or unlink a GitHub repository |
| `POST` | `/api/github/webhook` | GitHub nudge when a coding job changes (signed with `GITHUB_WEBHOOK_SECRET`) |
| `POST` | `/api/tasks/:id/merge` | Approve and merge a coding task's pull request |
| `POST` | `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` | Accounts |

---

## Deployment

Vardaan is deployed on **Cloudflare Workers**, with its data in **Cloudflare D1**. The repository
is connected through **Workers Builds**, so every push builds and deploys the app.

### Cloudflare Workers and D1

The backend uses the `DB` binding for users, tasks, memories, reminders, calls and
messages. Demo records stay in memory. `npm run dev` and `npm start` still use
`data/db.json` on Node.js. Existing JSON data is never uploaded automatically.
The separate waitlist endpoint still uses its local file.

1. Install dependencies with `npm ci` using Node 24. Check the Worker name,
   self-reference and D1 database ID in `wrangler.jsonc` against the target account.
2. For local testing run `npm run test:d1`. To test the packaged Worker, run
   `npm run build:worker` followed by `npm run test:worker`. These tests use
   isolated local D1 databases. For interactive preview, set a local
   `AUTH_SECRET` in the ignored `.dev.vars` file, run
   `npx wrangler d1 migrations apply vardaan-db --local`, then `npm run preview`.
3. Apply the migrations in `migrations/` to the intended database. With Wrangler,
   use `npx wrangler d1 migrations apply vardaan-db --remote` after checking
   the account. The migration keeps existing tables and rows, adding missing
   tables and indexes. Check existing columns if you created tables manually.
   Resolve any duplicate phone numbers or Sarvam interaction IDs before creating
   their unique indexes.
4. In Worker settings, set a stable random `AUTH_SECRET` as a secret before
   signup. Configure the AI and telephony settings above for the services in
   use. Keep secrets out of source control. Set `PUBLIC_URL` to the Worker URL.
5. Workers Builds can use `npm run build` and `npx wrangler deploy`.
   The build script detects `WORKERS_CI=1` and generates the OpenNext bundle.
   Outside that environment use `npm run build:worker` to generate it.
6. After release, verify `/api/health` returns HTTP 200 with
   `services.storage` equal to `d1` and `services.auth` equal to `configured`.
   Register a test user, save a memory and verify it after logging in again.

D1 stores reminders. Timed phone calls still require a scheduled handler on
Workers. Only the local Node server starts the polling timer.

### Vercel

The app deploys to [Vercel](https://vercel.com) as-is: import the repository, add the environment
variables, and set `NEXT_PUBLIC_SITE_URL` and `PUBLIC_URL` to your domain. Then point the Sarvam
tool and webhook at that domain.

On Vercel, two pieces need production replacements:

- **Storage.** Serverless functions don't keep `data/db.json`. Use a hosted database instead.
- **Reminder calls.** `lib/scheduler.ts` runs on a timer inside a long-lived Node process. Run the same check from a scheduled job instead.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| "AI model is not configured" | Add `OPENAI_API_KEY`, `GROQ_API_KEY` or `GEMINI_API_KEY` and restart. |
| "Phone calls aren't set up yet" | Fill in every `SARVAM_*` variable and `PUBLIC_URL`, then restart. |
| A call shows "No answer" with a note about the tunnel | Sarvam never reported back. Start the tunnel with `npm run phone` and try again. |
| Call fails with "from number is not owned by this account" | Vardaan's number has expired or was released. Assign an active number in Sarvam and update `SARVAM_PHONE_NUMBER`. |
| Sarvam's tool gets "Forbidden" | The token Sarvam sends doesn't match `SARVAM_WEBHOOK_SECRET`. |
| "Add your phone number in Settings first" | Save your mobile number in E.164 format, e.g. `+919876543210`. |
| Google says "Access blocked" | Add your Gmail address as a test user in the Google Cloud consent screen. |

---

## Roadmap

- Vardaan calls a business on your behalf, for example to book a table or an appointment
- Results and approvals over SMS and WhatsApp
- Nearby places and directions
- Scheduled jobs for production

---

## Team

Built by **Fantastic 4**.

| Name | Role |
|---|---|
| Souradeep Pradhan | Frontend Developer |
| Sattwik Das | Database Manager |
| Soyuz Paul | Full Stack Engineer |

---

## License

Released under the [Apache License 2.0](LICENSE).
