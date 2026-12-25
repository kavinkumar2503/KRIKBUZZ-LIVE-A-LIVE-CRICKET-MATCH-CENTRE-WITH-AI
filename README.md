# KRIKBUZZ LIVE — Real-Time Cricket Match Centre with AI

A full-stack, real-time cricket live-scoring web application built as a clean TypeScript monorepo with React, Vite, Tailwind CSS, Express.js, native WebSockets (`ws`), PostgreSQL, Prisma ORM, and Google Gemini AI.

## Live Demo

- **App:** https://krikbuzz-live-api-tp47.onrender.com
- **API health:** https://krikbuzz-live-api-tp47.onrender.com/api/health
- **WebSocket:** `wss://krikbuzz-live-api-tp47.onrender.com/ws?matchId=demo&since=0`
- **Test fan login:** `fan@krikbuzz.live` / `password123` (or sign up)

Hosting: Render (app, API, WebSocket), Supabase PostgreSQL, UptimeRobot ping.
AI commentary is batched and only requested while someone is watching; on free LLM limits some balls keep template text.
Only the 20 most recent match cycles of deliveries are kept.
Bonus: installable PWA with an offline scorecard (open the site once online, then it works without a network).
Not built: Redis scaling (G1), AI innings summary (G2), push notifications, voice Ask.
## Project Overview

KRIKBUZZ LIVE simulates and broadcasts an always-live T20 cricket match (`matchId: "demo"`) with:
- **Live Scoreboard & Ball-by-Ball Feed** powered by a backend cricket scoring engine and persisted PostgreSQL deliveries
- **Native WebSocket Streaming** (`/ws?matchId=<id>&since=<seq>`) with race-free missed-ball replay and automatic reconnect
- **JWT Authentication & Role Management** (`fan` and `admin`) with bcrypt hashing
- **Over Prediction Game & Live Leaderboard** with automatic over locking and bucket scoring (`0-5`, `6-10`, `11+`)
- **Real-Time Fan Chat** with per-user sliding-window rate limiting (5 msgs / 10s) and pre-publish moderation (HTTP `422` rejection)
- **Google Gemini AI Integration** (backend-only API key with honest deterministic fallbacks):
  - Asynchronous ball-by-ball commentary (never blocks scoreboard/WebSocket delivery)
  - DB-grounded **Ask the Match** Q&A that refuses unsupported questions
  - Chat safety moderation

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 6, TypeScript, Tailwind CSS v4, Lucide React, React Router 7, Axios, TanStack Query |
| **Backend** | Node.js 20+, Express 5, TypeScript, native WebSocket (`ws`), JWT, bcryptjs, Zod, Helmet, CORS, Express Rate Limit |
| **Database** | PostgreSQL 16, Prisma ORM (schema, migrations, seed script, transactions, indexes) |
| **AI** | Google Gemini REST API (`gemini-3.5-flash-lite` default) with explicit deterministic fallback mode |
| **Testing** | Vitest, Supertest, WebSocket (`ws`) integration tests, React Testing Library |

## Architecture Overview

See [ARCHITECTURE.md](./ARCHITECTURE.md) for full system diagrams, ER diagram, WebSocket replay/handoff design, simulator lifecycle, AI pipeline, prediction scoring rules, and scaling trade-offs.

```
krikbuzz-live/
├── client/                  # React + Vite + Tailwind CSS SPA
├── server/                  # Express + WebSocket + Prisma API
│   ├── prisma/
│   │   ├── schema.prisma    # PostgreSQL schema
│   │   ├── migrations/      # Prisma SQL migration
│   │   └── seed.ts          # Demo match + admin + fan seed
│   └── src/
│       ├── ai/              # Gemini client, commentary, moderation, askMatch
│       ├── config/          # Zod env validation & Prisma singleton
│       ├── controllers/     # Route handlers
│       ├── middleware/      # JWT auth, RBAC, Zod validation, rate limits, errors
│       ├── routes/          # REST API contract
│       ├── services/        # Scoring, match, auth, predictions, chat
│       ├── simulator/       # Always-live demo T20 simulator
│       ├── utils/           # Pure cricket scoring engine & logger
│       └── websocket/       # Native ws server with replay/live handoff
├── docker-compose.yml       # Local PostgreSQL 16 service
├── .env.example             # Safe placeholder env template
├── ARCHITECTURE.md
└── README.md
```

## Prerequisites

- **Node.js** >= 20.0.0 and **npm** >= 10
- **PostgreSQL** 14+ (local install, managed Postgres like Neon/Supabase, or Docker via `docker-compose.yml`)
- *(Optional)* **Google Gemini API key** — the app runs cleanly in documented fallback mode without one

## Installation & Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` with your PostgreSQL `DATABASE_URL`, a strong `JWT_SECRET` (min 16 chars, 32+ recommended), admin credentials, and optional `GEMINI_API_KEY`. Never commit `.env`.

3. **Start PostgreSQL (using Docker Compose):**
   ```bash
   docker compose up -d
   ```

4. **Generate Prisma client, run migrations, and seed the database:**
   ```bash
   npm run prisma:generate
   npm run prisma:deploy
   npm run prisma:seed
   ```
   *(For iterative schema changes during local development, use `npm run prisma:migrate`.)*

5. **Start both backend and frontend in development mode:**
   ```bash
   npm run dev
   ```
   - Backend API: `http://localhost:4000/api`
   - WebSocket endpoint: `ws://localhost:4000/ws?matchId=demo&since=0`
   - Frontend UI: `http://localhost:5173` (Vite proxies `/api` and `/ws` to port `4000`)

   Or start them separately:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

6. **Production build:**
   ```bash
   npm run build
   npm run start --workspace=server
   ```

## Environment Variables

See [.env.example](./.env.example) for the complete template:
- `PORT` (default `4000`), `CORS_ORIGIN` (default `http://localhost:5173`)
- `DATABASE_URL` — PostgreSQL connection string
- `JWT_SECRET`, `JWT_EXPIRES_IN` (default `7d`)
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` — used by `seed.ts`
- `DEMO_FAN_EMAIL`, `DEMO_FAN_PASSWORD`, `DEMO_FAN_NAME` — optional demo fan seed
- `GEMINI_API_KEY`, `GEMINI_MODEL` (backend only — never exposed to Vite/browser)
- `SIMULATOR_AUTO_START` (`true`), `SIMULATOR_INTERVAL_MS` (`3000`), `SIMULATOR_OVERS_PER_INNINGS` (`20`)

## Demo & Admin Accounts

After running `npm run prisma:seed`:
- **Demo Fan:** `fan@krikbuzz.live` / `password123` (or your `DEMO_FAN_EMAIL` / `DEMO_FAN_PASSWORD`)
- **Admin:** configured via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` (default fallback in local dev seed: `admin@krikbuzz.live` / `admin12345` — **always change this before deploying**)

## API Endpoints

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `GET` | `/api/status` | Public | Server & Gemini configuration status |
| `POST` | `/api/auth/signup` | Public | Create fan account (`role` always forced to `fan`) |
| `POST` | `/api/auth/login` | Public | Authenticate & receive JWT + user |
| `GET` | `/api/auth/me` | Bearer | Current user profile & stats |
| `GET` | `/api/matches` | Public | List matches with computed live scoreboards |
| `GET` | `/api/matches/:id` | Public | Match metadata & full innings scoreboards |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Deliveries with `seq > since` ordered ascending |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit over bucket prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/predictions/me` | Bearer | Authenticated user's predictions for current cycle |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked prediction leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent approved fan chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | Post chat message (5/10s limit, `422` on moderation block) |
| `POST` | `/api/matches/:id/ask` | Public | DB-grounded Ask the Match Q&A |
| `POST` | `/api/matches/:id/simulate` | Admin | Controlled simulator actions (`step`, `start`, `stop`, `new_cycle`) |
| `GET` | `/api/matches/:id/admin` | Admin | Simulator status, Gemini status, totals & audit logs |

## WebSocket Connection

Connect to:
```
ws://localhost:4000/ws?matchId=demo&since=<lastReceivedSeq>
```

Event types broadcast from the server:
- `connected`: initial ack `{ type: "connected", matchId, since }`
- `ball`: delivery payload `{ type: "ball", seq, matchId, innings, over, ball, runs, extras, extraType, wicket, dismissalType, batsman, bowler, commentary, aiGenerated, isLegal, createdAt, scoreboard? }`
- `replay_complete`: signals handoff from DB replay to live streaming `{ type: "replay_complete", matchId, lastSeq, replayedCount }`
- `commentary`: async AI commentary upgrade `{ type: "commentary", seq, matchId, commentary, aiGenerated }`
- `chat`: approved chat message `{ type: "chat", matchId, message }`
- `leaderboard`: updated standings after over completion `{ type: "leaderboard", matchId, leaderboard }`

## Running Tests

```bash
# All workspace tests
npm test

# Backend only (unit + Supertest/WebSocket integration tests when DATABASE_URL is reachable)
npm run test:server

# Frontend component tests
npm run test:client
```

## Feature Completion Status

- [x] Monorepo setup (`client/` + `server/`) with TypeScript & Vite proxy
- [x] PostgreSQL Prisma schema, SQL migration, and seed script
- [x] Signup/login with bcrypt hashing, JWT auth, RBAC (`fan`/`admin`)
- [x] Pure cricket scoring engine (wides, no-balls, byes, leg-byes, wickets, run-outs, overs, run rate, innings transitions)
- [x] Always-live demo match simulator (3s interval, duplicate-safe, persistent cycles)
- [x] Native WebSocket server with heartbeat & race-free replay/live handoff
- [x] Over prediction submission, locking, scoring (10/3/0), and leaderboard
- [x] Real-time fan chat with rate limiting (5/10s) and pre-publish moderation
- [x] Gemini AI commentary (async), Ask the Match (DB-grounded + refusal), and chat moderation with explicit fallbacks
- [x] Responsive dark-sports React frontend covering all 11 required pages
- [x] Unit & component automated tests (and PostgreSQL/WS integration test suite ready for any live Postgres instance)
- [x] Documentation (`README.md`, `ARCHITECTURE.md`, `.env.example`, `docker-compose.yml`)

## Known Limitations

- **Local PostgreSQL environment**: The development machine used to author this workspace did not have PostgreSQL or Docker pre-installed. Prisma is configured strictly for PostgreSQL (`provider = "postgresql"`) with a ready `docker-compose.yml` and SQL migration; the API/WebSocket integration test suite auto-runs whenever `DATABASE_URL` points to a reachable PostgreSQL instance.
- **Single-instance in-memory coordination**: The WebSocket client registry, chat sliding-window rate limiter, and simulator timers are stored in Node.js process memory. Multi-instance horizontal scaling requires Redis Pub/Sub and a distributed lock (documented in `ARCHITECTURE.md`).
- **Gemini AI fallback**: Without `GEMINI_API_KEY`, commentary uses deterministic fact-accurate templates, chat moderation uses documented rule-based checks (`moderationSource: "fallback_rules"`), and Ask the Match answers exact statistical questions via backend calculations while refusing unsupported queries.

## AI Usage Log

- **Google Antigravity:** generated the initial implementation from the project brief.
- **Claude:** reviewed the code, found and fixed bugs, wrote the commentary batching, data cleanup and hosting fixes, and guided deployment.
- **My part:** ran tests and manual checks, applied and committed changes, set up Supabase, Render and Vercel.
### AI features in the app

Gemini is called first; Groq (`openai/gpt-oss-20b`, then `120b`) is the backup when Gemini fails or is over quota. A moderation source of `gemini` means either model.

- **Commentary Generation** (`server/src/ai/commentary.ts`): Sends only structured single-delivery JSON to Gemini with a strict prompt prohibiting fabricated statistics. Runs asynchronously after the delivery is persisted and broadcast. Falls back to varied deterministic templates when Gemini is unconfigured or times out.
- **Ask the Match** (`server/src/ai/askMatch.ts`): Computes exact numerical stats (score, wickets, run rate, top scorer, top bowler, sixes, fours, extras, last over) in backend TypeScript directly from PostgreSQL rows. Refuses out-of-scope questions. Uses Gemini only for open-ended match questions with verified DB JSON as context.
- **Chat Moderation** (`server/src/ai/moderation.ts`): Checks messages before persistence or WebSocket broadcast. Applies hard safety regex rules immediately, then calls Gemini JSON classification when configured. Returns explicit `source: "gemini" | "fallback_rules"` so fallback moderation is never misrepresented as AI moderation.


## Live Site Check

`node scripts/check-live.mjs https://krikbuzz-live-api-tp47.onrender.com` tests the API contract, 50 WebSocket clients, reconnect replay, chat limits and role checks. It also runs from GitHub: Actions, then "Check live site". It creates test accounts and chat messages on the target site.
