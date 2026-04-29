# Students Research Showcase — Evaluation App

Poster judging system for the Northeastern University Silicon Valley Campus research showcase event (CS5340 HCI). Judges evaluate posters on a 1–5 scale; organizers manage posters, judges, live assignments, and leaderboards.

---

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | React + TypeScript, Ionic, Tailwind CSS, Zustand, React Query, Vite, Capacitor |
| Backend | FastAPI, PostgreSQL 15, SQLAlchemy, Alembic, JWT |
| Deployment | Vercel (frontend) · Railway (backend + database) |

---

## Project Structure

```
Evaluation_App/
├── frontend/
│   └── src/
│       ├── api/          # Axios API clients (auth, judge, organizer)
│       ├── components/   # Shared UI components
│       ├── pages/
│       │   ├── auth/     # CheckinPage, QrLoginPage, LoginPage, RecoverPage
│       │   ├── judge/    # Dashboard, Evaluation, BpcEvaluation, Review
│       │   └── organizer/# Monitor, Judges, Posters, Leaderboard
│       ├── store/        # Zustand stores (auth, judge, evaluation)
│       └── routes/       # AppRoutes with ProtectedRoute
└── backend/
    ├── app/
    │   ├── api/          # Routers: auth, judge, organizer/*, checkin
    │   ├── models/       # SQLAlchemy models
    │   ├── schemas/      # Pydantic v2 schemas
    │   ├── services/     # leaderboard, bpc_leaderboard, prd_allocation
    │   └── utils/        # judge_display, pool_account, leaderboard_track
    ├── alembic/          # DB migrations
    └── scripts/          # Seed, reset, test scripts
```

---

## Local Development

### Prerequisites
- Node.js 18+
- Python 3.10+
- Docker (for local PostgreSQL)

### Backend

```bash
# Start local DB
docker-compose up -d db

# Setup
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in DATABASE_URL and SECRET_KEY

# Migrate and run
alembic upgrade head
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:3000 (proxies /api → localhost:8000)
npm run build      # type-check + production build
```

---

## Deployment

### Environment Variables

**Railway (backend)**
| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `SECRET_KEY` | JWT signing secret |

**Vercel (frontend)**
| Variable | Description |
|----------|-------------|
| `VITE_API_BASE_URL` | Backend URL (e.g. `https://your-app.railway.app`) |

---

## Key Features

### Judge Flow
1. **On-site check-in** — enter name + phone → receive QR code
2. **QR scan** → auto-login, posters auto-assigned
3. **Evaluate** — score each poster (1–5) across criteria; drafts auto-saved
4. **Submit** — locked after submission; read-only review available
5. **BPC Award** — separate 4-criteria scoring form for BPC-nominated posters

### Organizer Flow
1. **Upload posters** via CSV
2. **Monitor live session** — real-time check-in count, assignment coverage, judge status
3. **Phase 1** — auto-assigned at check-in per judge type (external / student)
4. **Phase 2** — trigger gap-pool fill for uncovered poster slots
5. **Manage judges** — mark left mid-event, manually assign to gap pool
6. **Leaderboard** — unlocked after closing evaluation window; sorted by score, tie-broken by poster ID
7. **Export** — download results as CSV

### Scoring Rules
- **Research track**: per-judge = C1×30% + C2×40% + C3×30%
- **Discovery & Seeds track**: per-judge = C1×50% + C3×50% (C2 excluded)
- **Poster final score**: external avg × 70% + student avg × 30%
- **BPC Award**: simple avg of C1–C4 (0–3 scale), all judges equal weight

---

## Account Pool

Pre-generated accounts for on-site check-in:
- `externalJudge01–35@showcase.local` (35 external judge slots)
- `studentJudge01–25@showcase.local` (25 student judge slots)
- Password for all pool accounts: `1234`

Organizer account: `organizer@university.edu` / `1234`

---

## Pre-Event Reset (SQL)

Run against Railway PostgreSQL before each event:

```sql
-- Clear all event data
TRUNCATE assignments, evaluations, bpc_evaluations, gap_pool,
         messages, message_receipts, poster_scores
RESTART IDENTITY CASCADE;

-- Reset judge pool accounts
UPDATE users SET
  account_status         = 'available',
  is_available_for_event = false,
  judge_presence_status  = NULL,
  checkin_phone          = NULL,
  checkin_personal_email = NULL,
  checkin_at             = NULL,
  token_version          = token_version + 1
WHERE role = 'judge' AND email LIKE '%@showcase.local';

-- Reset event settings
UPDATE event_settings SET
  phase2_triggered_at = NULL,
  evaluation_open     = true
WHERE id = 1;
```

---

## Mobile (Capacitor)

```bash
cd frontend
npm run cap:sync    # sync web build to native
npm run cap:ios     # open Xcode
npm run cap:android # open Android Studio
```
