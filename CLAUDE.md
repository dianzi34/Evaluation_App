# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

HCI course (CS5340) evaluation management system for research poster judging events. Judges evaluate posters on a 1-5 scale across 3 criteria; organizers manage posters, judges, assignments, and view real-time progress and leaderboards.

## Commands

### Backend
```bash
# Local DB (Docker)
docker-compose up -d db

# Setup
cd backend && python -m venv venv && source venv/bin/activate && pip install -r requirements.txt

# Migrations
cd backend && alembic upgrade head

# Run server
cd backend && uvicorn main:app --reload --host 0.0.0.0 --port 8000

# Seed test data
cd backend && python scripts/create_test_data.py

# Run tests
cd backend && python scripts/full_test.py        # full suite
cd backend && python scripts/run_api_smoke_tests.py  # quick smoke tests
```

### Frontend
```bash
cd frontend && npm install
npm run dev          # dev server on port 3000
npm run build        # tsc check + vite build → dist/
npm run preview      # preview production build

# Mobile (Capacitor)
npm run cap:sync     # sync web build to native
npm run cap:ios      # open Xcode
npm run cap:android  # open Android Studio
```

## Architecture

**Monorepo** with `frontend/` (React + Ionic + Capacitor) and `backend/` (FastAPI + PostgreSQL).

### Backend (`backend/`)
- `main.py` — FastAPI app, CORS, mounts three routers: `/api/auth`, `/api/judge`, `/api/organizer`; public endpoints (`POST /api/checkin`, `GET /api/auth/qr-login`) bypass the `get_current_user` dependency
- `app/api/auth.py` — email+password login + (new) QR login endpoint
- `app/api/judge.py` — judge-facing endpoints; draft/submit check `evaluation_open` before writing
- `app/api/organizer.py` — organizer CRUD, CSV upload, assignment generation, progress, leaderboard, export, backup activation
- `app/api/dependencies.py` — `get_current_user` JWT dependency (not applied to public checkin routes)
- `app/core/security.py` — JWT encode/decode + bcrypt; `token_version` claim used to invalidate old QR tokens
- `app/models/user.py` — `judge_type`, `judge_role`, `account_status`, `token_version`, `checkin_phone`, `is_available_for_event`
- `app/schemas/` — Pydantic v2; `UserCreate`/`User` include all new fields

Key rules:
- `evaluation.submitted_at=null` = draft; `event_settings.evaluation_open=False` blocks all draft/submit
- Auto-assignment: two independent pools — external (`judge_type='external'`, take 3/poster) and student (`judge_type='student'`, take 2/poster); both require `judge_role='regular'` AND `account_status='assigned'`; backup never enters auto pool
- **Two login flows** (both active, neither removed):
  - Old: `POST /api/auth/login` with email + password
  - New (on-site): `POST /api/checkin` (no auth) → assigns pool account by `judge_type` + increments `token_version` → returns QR URL → judge scans → `GET /api/auth/qr-login?token=` validates `token_version` → returns access_token
- Backup activation: `POST /api/organizer/judges/{id}/activate` sets `account_status='assigned'`, increments `token_version`, returns new QR URL; old QR auto-invalidated; backup enters manual assignment pool by its existing `judge_type`

### Frontend (`frontend/src/`)
- `main.tsx` → `App.tsx` — Ionic + React Query bootstrap, hydration check for Zustand persist
- `routes/AppRoutes.tsx` — public routes (`/checkin`, `/qr-login`) + `ProtectedRoute` for judge/organizer pages
- `api/client.ts` — Axios instance with JWT interceptors; 401 triggers auto-logout; checkin/qr-login calls skip the Bearer header
- `api/auth.ts` — login, checkin, qr-login; `judge.ts`, `organizer.ts` — remaining API calls
- `store/authStore.ts` — Zustand: `token`, `role`, `userId` (persisted to localStorage)
- `pages/auth/CheckinPage` — (new) name+phone+judge_type form, renders login QR on success
- `pages/auth/QrLoginPage` — (new) reads `?token=` param, calls qr-login, redirects to judge dashboard
- `pages/judge/` — `JudgeDashboard`, `JudgeEvaluation` (scoring form + offline cache), `JudgeReview` (read-only)
- `pages/organizer/` — Dashboard, Posters, Judges (+ account_status column + activate backup button), Assignments, Progress (5s polling), Leaderboard

### Data Flow
- Dev: Vite proxy `/api` → `http://localhost:8000`
- Prod: `VITE_API_BASE_URL` env var
- Authenticated requests: JWT attached via Axios interceptor; 401 → auto-logout
- Public requests (`/api/checkin`, `/api/auth/qr-login`): use plain `axios` or a separate client without the Bearer interceptor
- Scoring: per-judge weighted score = C1×30% + C2×40% + C3×30%; poster score = external avg×60% + student avg×40%
- Offline (PWA): draft scores cached in IndexedDB; auto-sync on reconnect; skip sync if evaluation window closed

### Database
- PostgreSQL 15, port 5434 (Docker), managed via Alembic migrations
- Key enums: `UserRole` (judge/organizer), `JudgeType` (external/student), `PosterCategory` (9 values), `JudgeRole` (regular/backup), `AccountStatus` (available/standby/assigned/disabled)
- Account pool: 60 pre-generated accounts — `externalJudge01-35@showcase.local` (35) + `studentJudge01-25@showcase.local` (25); initial state `account_status='available'`
- **Pending migration**: `judge_role`, `account_status`, `token_version`, `checkin_phone` fields not yet in Alembic — run migration before using new check-in flow

## Test Accounts (password: `1234`)
- `organizer@university.edu` — Organizer role
- `ExternalJudge1-4@gmail.com` — External judge (old flow)
- `StudentJudge1-4@gmail.com` — Student judge (old flow)
- New on-site flow uses pool accounts: `externalJudge01@showcase.local` / `studentJudge01@showcase.local` etc.

## PWA / Offline
Frontend configured as PWA. When offline, draft scores are cached locally (IndexedDB/Service Worker); on reconnect they auto-sync via `POST .../draft` or `POST .../submit`. Handle conflict when evaluation window has since closed.

## Deployment
- Frontend → Vercel (set `VITE_API_BASE_URL`)
- Backend → Railway (set `DATABASE_URL`, `SECRET_KEY`)

## 开发行为规范

### 1. 称呼规则（上下文过载检测器）
每次回复前必须以"请注意"开头。
如果某次回复没有以"请注意"开头，
说明当前会话上下文已过载，需要用 /new 开启新会话。

### 2. 决策确认（禁止自作主张）
遇到不确定的代码设计问题时，必须先列出选项询问，
不得自行决定后直接动手。
发现任务范围外的问题时，说明问题并询问是否处理，
不得自行修改。

### 3. 代码简洁性（拒绝冗余兼容代码）
不写以下内容：
- 兼容旧逻辑的 if 分支（除非明确要求）
- 用不到的备用逻辑
- TODO 占位但不实现的函数
只完成当前需求，不过度设计。
