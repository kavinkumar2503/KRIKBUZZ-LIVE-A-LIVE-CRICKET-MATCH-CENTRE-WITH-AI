# KRIKBUZZ LIVE — Architecture Documentation

## 1. System Architecture Diagram

```mermaid
flowchart LR
    subgraph Browser["Client (React + Vite + Tailwind)"]
        UI["11 Responsive Pages"]
        RQ["REST Client (Axios)"]
        WSClient["useLiveMatch WebSocket Hook"]
    end

    subgraph Backend["Server (Node.js + Express 5 + TS)"]
        REST["REST API (/api/*)"]
        MW["Auth / RBAC / Zod / Rate Limits"]
        WSS["Native WS Server (/ws)"]
        Engine["Cricket Scoring Engine & Service"]
        Sim["Match Simulator (3s interval)"]
        AI["AI Layer (Commentary / Moderation / Ask)"]
    end

    DB[("PostgreSQL (Prisma ORM)")]
    Gemini["Google Gemini API (Optional)"]

    UI --> RQ --> REST
    UI --> WSClient <--> WSS
    REST --> MW --> Engine
    Sim --> Engine
    Engine --> DB
    Engine --> WSS
    Engine -. async .-> AI
    REST --> AI
    AI -. HTTPS (x-goog-api-key) .-> Gemini
    WSS --> DB
```

## 2. Frontend / Backend Communication

- **Initial Hydration (REST)**: On mount, `useLiveMatch` fetches match metadata + scoreboard (`GET /api/matches/:id`), persisted ball history (`GET /api/matches/:id/balls?since=0`), recent chat (`GET /api/matches/:id/chat`), and leaderboard (`GET /api/matches/:id/leaderboard`).
- **Real-Time Streaming (WebSocket)**: After hydration, the browser connects to `/ws?matchId=demo&since=<lastSeq>`. Every delivery, async AI commentary upgrade, approved chat message, and leaderboard update is pushed immediately without page refreshes.
- **Vite Dev Proxy**: In development, Vite proxies `/api` to `http://localhost:4000` and upgrades `/ws` to `ws://localhost:4000`, avoiding CORS friction.
- **Mutations**: Login/signup, predictions, chat messages, Ask the Match, and admin simulation actions use authenticated Axios requests carrying `Authorization: Bearer <JWT>`.

## 3. Database Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Prediction : submits
    User ||--o{ ChatMessage : posts
    User ||--o{ AdminAuditLog : executes
    Match ||--o{ Ball : records
    Match ||--o{ Prediction : hosts
    Match ||--o{ ChatMessage : hosts
    Match ||--o{ AdminAuditLog : tracks

    User {
        string id PK
        string name
        string email UK
        string passwordHash
        enum role "fan | admin"
        datetime createdAt
    }

    Match {
        string id PK "e.g. demo"
        string name
        enum status "live | innings_break | completed"
        string format "T20"
        int oversPerInnings
        int currentCycle
        int currentInnings
        string teamA
        string teamB
        string battingTeam
        string bowlingTeam
        int target
        string result
    }

    Ball {
        string id PK
        string matchId FK
        int cycle
        int seq "UNIQUE per matchId"
        int innings
        int over
        int ball
        boolean isLegal
        int runs "Total team runs"
        int extras
        string extraType
        boolean wicket
        string dismissalType
        string batsman
        string nonStriker
        string bowler
        string commentary
        boolean aiGenerated
        datetime createdAt
    }

    Prediction {
        string id PK
        string userId FK
        string matchId FK
        int cycle
        int innings
        int over
        string bucket "0-5 | 6-10 | 11+"
        int points "10 | 3 | 0 | null"
        int actualRuns
        datetime scoredAt
    }

    ChatMessage {
        string id PK
        string userId FK
        string matchId FK
        string text
        string moderationStatus
        string moderationSource
        datetime createdAt
    }

    AdminAuditLog {
        string id PK
        string adminId FK
        string matchId FK
        string action
        string payload
        datetime createdAt
    }
```

### Key Constraints & Indexes
- `Ball`: `UNIQUE (matchId, seq)` guarantees strictly unique, monotonic delivery ordering. Indexed on `(matchId, seq)` for fast `since` replay queries and `(matchId, cycle, innings, over)` for over prediction locks/scoring.
- `Prediction`: `UNIQUE (userId, matchId, cycle, innings, over)` enforces one prediction per user per innings and over at the database layer.
- `User`: `UNIQUE (email)` prevents duplicate accounts.

## 4. WebSocket Architecture & Race-Free Replay/Live Handoff

A common bug in real-time replay systems is losing balls generated *while* the database replay query is still executing, or sending duplicate sequence numbers during handoff. KRIKBUZZ LIVE prevents both:

```mermaid
sequenceDiagram
    participant C as Client
    participant W as MatchWebSocketServer
    participant DB as PostgreSQL

    C->>W: Connect /ws?matchId=demo&since=42
    Note over W: Register session immediately<br/>state = "replaying", buffer = []
    W-->>C: { type: "connected", since: 42 }
    W->>DB: SELECT balls WHERE seq > 42 ORDER BY seq ASC
    Note over W: Live ball #45 generated mid-query<br/>-> pushed into session.buffer
    DB-->>W: Return balls [43, 44, 45]
    W-->>C: Send ball #43, #44, #45 (lastSentSeq = 45)
    Note over W: Synchronous drain (no await):<br/>Skip buffered #45 (<= lastSentSeq)<br/>Send any #46+ in order<br/>state = "live"
    W-->>C: { type: "replay_complete", lastSeq: 45 }
    W-->>C: Future live balls stream directly
```

- **Pagination**: Replay reads in batches of 500 balls so large match histories never truncate or exhaust memory.
- **Heartbeat**: Server sends WebSocket `ping` frames every 30 seconds and terminates unresponsive sockets to prevent leaked connections.
- **Client deduplication**: `useLiveMatch` also tracks seen sequence numbers in a `Set` and reconnects with exponential backoff passing its highest seen `seq`.

## 5. Always-Live Demo Simulator Design

- **Auto-start**: When `SIMULATOR_AUTO_START=true`, the backend starts `matchSimulator.start('demo', 3000)` on startup.
- **Single-process guard**: A `timers` map prevents duplicate interval loops for the same match, and an `inFlight` mutex guarantees consecutive ticks never race on `seq`.
- **Stateless crease reconstruction**: On every tick, striker, non-striker, and bowler are derived from persisted `Ball` rows for the current cycle, making the simulator resilient to server restarts.
- **Continuous operation**: When Innings 2 ends (target chased, 10 wickets, or max overs), the match displays its result briefly (~9 seconds) and then advances `currentCycle` by 1 to start a fresh T20 match with strictly increasing `seq` (old cycles are pruned, see Data retention).

## 6. AI Integration Flow

```mermaid
flowchart TD
    subgraph Commentary["Async Ball Commentary"]
        B1["Ball persisted & broadcast immediately"] --> B2["Background call to generateBallCommentary()"]
        B2 --> B3{"GEMINI_API_KEY configured?"}
        B3 -- Yes --> B4["Gemini REST API (delivery JSON only)"]
        B3 -- No / Timeout --> B5["Deterministic fact-accurate fallback"]
        B4 --> B6["Update Ball.commentary + WS commentary event"]
    end

    subgraph Moderation["Pre-Publish Chat Moderation"]
        M1["POST /api/matches/:id/chat"] --> M2["Rate limit check (5 / 10s)"]
        M2 --> M3["Local hard-block safety rules"]
        M3 -- Blocked --> M4["HTTP 422 (not stored, not broadcast)"]
        M3 -- Clean --> M5{"Gemini configured?"}
        M5 -- Yes --> M6["Gemini JSON safety check"]
        M5 -- No --> M7["Approved (source: fallback_rules)"]
        M6 -- Unsafe --> M4
        M6 -- Safe --> M8["Persist & broadcast via WS"]
        M7 --> M8
    end

    subgraph Ask["Ask the Match (DB-Grounded)"]
        Q1["POST /api/matches/:id/ask"] --> Q2["Query real scoreboard & cycle balls from PostgreSQL"]
        Q2 --> Q3{"Out-of-scope question?"}
        Q3 -- Yes --> Q4["Refuse honestly (grounded: false)"]
        Q3 -- No --> Q5{"Exact stat match?"}
        Q5 -- Yes --> Q6["Backend formula calculation"]
        Q5 -- No --> Q7["Gemini with verified DB JSON context or refuse"]
    end
```

## 7. Authentication & Authorization Flow

1. `POST /api/auth/signup` validates input with Zod, hashes password with `bcryptjs` (cost 10), enforces `role: "fan"` (ignoring any client-supplied role), and returns a signed JWT.
2. `POST /api/auth/login` verifies password hash and returns JWT + user summary.
3. Protected routes use `authenticate` middleware to verify the Bearer token and fetch the current user from PostgreSQL (ensuring deleted users or changed roles take effect immediately).
4. Admin endpoints (`/api/matches/:id/simulate`, `/api/matches/:id/admin`) chain `requireRole('admin')` and reject fans with HTTP `403`. Every admin simulation action is persisted to `AdminAuditLog`.

## 8. Prediction Scoring Logic

- Allowed buckets (ordered): `["0-5", "6-10", "11+"]`.
- **Locking**: Predictions are rejected with HTTP `409` if any delivery exists for `(matchId, currentCycle, innings, over)`, or if the user already submitted a prediction for that over.
- **Scoring** (executed atomically inside `recordDelivery`'s Prisma transaction when the 6th legal ball of an over completes or the innings ends):
  - Exact bucket (`distance === 0`): **10 points**
  - Adjacent bucket (`distance === 1`): **3 points**
  - Non-adjacent bucket (`distance >= 2`): **0 points**
- Leaderboard aggregates `totalPoints`, `correctPredictions` (`points === 10`), and `totalPredictions` per user, then broadcasts the refreshed leaderboard over WebSocket.

## 9. Scaling Considerations & Trade-offs

| Area | Current Design | Production Multi-Instance Path |
| --- | --- | --- |
| **WebSockets** | In-process `ws` client map | Redis Pub/Sub adapter or NATS fan-out across pods |
| **Simulator** | In-process `setInterval` + mutex | Dedicated worker pod with PostgreSQL advisory lock / Redis lease |
| **Chat Rate Limiting** | In-memory sliding window per user | Redis sorted-set sliding window shared across API instances |
| **Sequence Generation** | Transactional `MAX(seq) + 1` with unique constraint | Dedicated PostgreSQL sequence per match or row-level `SELECT ... FOR UPDATE` lock on `Match` |
| **Ball History** | Paginated REST + 500-ball WS replay batches | Cursor pagination + read replica for historical replays |
| **Auth** | Stateless Bearer JWT with DB user lookup | Short-lived access JWT + HTTP-only refresh token rotation |

### Data retention

The demo match loops forever, so only the deliveries of the 20 most recent match cycles are kept. Older rows are deleted when a new cycle starts, to stay within the free database size limit. Sequence numbers keep increasing, but `since` replay cannot return deleted deliveries. Predictions, leaderboard points and chat are not deleted.
