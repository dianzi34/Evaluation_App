# Current Workflows (As-Built on `xinyu-new-version`)

This document describes **what the code actually does today**, not the ideal product spec. Use it to spot gaps, double check-in, or pool vs. legacy judge mismatches.

---

## Shared: Authentication

|--------|----------------|
| **Organizer** | `POST /api/auth/login` with email + password → JWT with `role=organizer` |
| **Judge (legacy)** | Same `POST /api/auth/login` → JWT with `role=judge` |
| **Judge (on-site pool)** | See “Judge Path B” below — no password at login time for the human; pool account gets a short-lived QR token |

Frontend: unauthenticated users hitting `/` go to **`/login`**. Public pages: **`/checkin`**, **`/qr-login`**.

---

## Organizer (Admin) Workflow — As Built

### 1. Sign in
- Open app → **`/login`** → email/password → **`/organizer/dashboard`**.

### 2. Posters
- **List / create**: `GET/POST /api/organizer/posters`
- **CSV import**: `POST /api/organizer/posters/upload` — columns **`title`, `category`, `student_name`** (must match enum values exactly, e.g. `AI`, `Web Development`, `Research/Capstone`, …)
- **Update / delete**: `PATCH /api/organizer/posters/{id}`, `DELETE ...`

### 3. Judges
- **List**: `GET /api/organizer/judges` (UI shows extra fields like `account_status`, backup activation, etc.)
- **Create one**: `POST /api/organizer/judges`
- **CSV import**: `POST /api/organizer/judges/upload`
- **Edit / delete**: `PATCH /api/organizer/judges/{id}`, `DELETE ...`
- **Activate backup**: `POST /api/organizer/judges/{id}/activate` — bumps `token_version`, returns new QR URL story (per backend)

### 4. Assignments
- **List**: `GET /api/organizer/assignments`
- **Manual add** one judge–poster: `POST /api/organizer/assignments` (`assignment_type=manual`, `is_confirmed=false` initially)
- **Auto-generate**: `POST /api/organizer/assignments/generate`
  - **Deletes all existing assignments** then rebuilds.
  - Target: **3 external + 2 student per poster** (not 6 total in this branch).
  - Judge pool filter (as coded): `role=judge`, `judge_type` set, **`judge_role == "regular"`**, **`account_status == "assigned"`**.
- **Confirm all**: `POST /api/organizer/assignments/confirm` → sets `is_confirmed=True` on every assignment
- **Remove one**: `DELETE /api/organizer/assignments/{id}`
- **Stats**: `GET /api/organizer/assignments/stats`

### 5. Scoring window
- **Read / toggle**: `GET/PATCH /api/organizer/settings/evaluation-window`  
  When closed, judge **draft** and **submit** return **403** (“Scoring window is closed”).

### 6. Monitoring
- **Progress**: `GET /api/organizer/progress` (optional `category` query) — green/yellow/red style summary per poster
- **Leaderboard**: `GET /api/organizer/leaderboard`

### 7. Sign out
- Frontend clears JWT and returns to **`/login`**.

---

## Judge Workflow — As Built

There are **two parallel judge flows** in the same app.

### Path A — Legacy email/password judges (e.g. `ExternalJudge1@gmail.com`, password `1234`)

1. **`/login`** → `POST /api/auth/login` → JWT.
2. **`/judge/dashboard`**:
   - Loads **`GET /api/judge/me`**. If **`is_available_for_event`** is false, UI shows **“Event Check-in”** and **`POST /api/judge/checkin`** sets it true.
   - Loads assigned posters: **`GET /api/judge/posters`** (from `assignments` table).
   - Optional: **`GET /api/judge/tasks/summary`** for pending vs submitted counts.
3. **Evaluate**: open a poster → **`/judge/evaluation/:id`**
   - Read existing: **`GET /api/judge/evaluations/{poster_id}`**
   - Save draft: **`POST /api/judge/evaluations/{poster_id}/draft`** (blocked if scoring window closed)
   - Submit: **`POST /api/judge/evaluations/{poster_id}/submit`** (same)
4. **Review** (read-only after submit): **`/judge/review/:id`**

**Important mismatch risk (for you to verify):**  
Auto-assign **`/assignments/generate`** only includes judges with **`account_status == "assigned"`**. Legacy Gmail test judges may still have **`available`** (or other) status → they may **not** enter the auto pool even after dashboard check-in.

---

### Path B — On-site check-in + QR (pool accounts)

1. Judge goes to **`/checkin`** (no login).
2. Form: name, phone, judge type (external/student) → **`POST /api/checkin`** (public, no Bearer).
3. Backend picks first **`account_status == "available"`** user matching **`judge_type`**, sets:
   - `account_status = assigned`
   - `checkin_phone = phone`
   - `token_version += 1`
   - `is_available_for_event = True`
   - Returns **`qr_url`** like `/qr-login?token=...` (token is a **short-lived JWT**, ~15 minutes in code).
4. Judge scans QR → phone opens **`/qr-login?token=...`** → **`GET /api/auth/qr-login`** validates `token_version` → returns normal JWT → app stores token → **`/judge/dashboard`**.

**Note:** Public checkin **does not** set `User.name` from the form `name` field in `checkin.py` (only phone is stored). The greeting **`judge_name`** in the UI is the **pool account’s existing name**, not necessarily what they typed.

5. On dashboard, **`is_available_for_event`** is already true for this path → the **dashboard “Event Check-in”** card is usually **skipped**.
6. Same evaluation flow as Path A once assignments exist.

---

## Quick “Happy Path” Checklist (End-to-End)

**Organizer**
1. Login → import posters (CSV or manual) → import/create judges as needed  
2. Ensure enough **pool** judges are **`available`**, or legacy judges are in the state **`generate` expects** (`account_status`, `judge_role`, `judge_type`)  
3. **`POST /assignments/generate`** → **`POST /assignments/confirm`**  
4. Open scoring window if you want drafts/submits allowed  

**Judge (pool)**
1. `/checkin` → scan QR → `/judge/dashboard` → evaluate → submit  

**Judge (legacy)**
1. `/login` → dashboard check-in button → wait for assignments → evaluate → submit  

---

## Known Ambiguities / Problem Magnets (from code, not opinion)

- **Two “check-ins”**: public **`POST /api/checkin`** vs authenticated **`POST /api/judge/checkin`** — different triggers, same flag `is_available_for_event`.
- **Auto-assign eligibility** uses **`account_status == "assigned"`**, not only `is_available_for_event`.
- **Auto-assign counts**: **3 external + 2 student** per poster in current `organizer.py` (differs from older “6 judges” docs if any remain).
- **QR token** expires quickly; expired QR shows error suggesting check-in again.
- **`/login` is not linked from `/checkin`** in routes — users must know URLs or you add navigation.

---

## Mermaid Flowcharts（中英双语 Bilingual）

> 节点标签格式：**中文 / English**。在 GitHub、VS Code、Notion 等支持 Mermaid 的编辑器中可预览。

### 1. Organizer 管理员流程 / Organizer (admin) flow

```mermaid
flowchart TD
    subgraph ENTRY["入口 Entry"]
        O0["打开应用 / Open app"]
    end

    O0 --> O1["/login 登录页 / Login page"]
    O1 --> O2["POST /api/auth/login<br/>邮箱+密码 / email + password"]
    O2 --> O3["/organizer/dashboard<br/>组织者控制台 / Organizer dashboard"]

    O3 --> P["Posters 海报<br/>列表·创建·CSV·改删<br/>list · create · CSV · patch · delete"]
    O3 --> J["Judges 评委<br/>列表·创建·CSV·改删·激活替补<br/>list · create · CSV · patch · delete · activate backup"]
    O3 --> A["Assignments 分配<br/>列表·手动添加·自动生成·确认·删单条<br/>list · manual · generate · confirm · delete one"]

    A --> G["POST .../generate<br/>清空旧分配后重建 / clear & rebuild<br/>每海报 3外+2学 / 3 ext + 2 stu per poster"]
    A --> C["POST .../confirm<br/>全部确认 / confirm all"]

    O3 --> W["评分窗口 / Scoring window<br/>GET/PATCH .../evaluation-window"]
    O3 --> M["监控 / Monitoring<br/>Progress 进度 · Leaderboard 排行榜"]

    O3 --> L["Logout 登出 / Sign out"]
    L --> O1

    W -.->|"关闭时 / when closed"| X["评委 draft/submit → 403<br/>Judge draft/submit blocked"]
```

### 2. Judge 路径 A：邮箱密码（旧流程）/ Path A: email + password (legacy)

```mermaid
flowchart TD
    A0["/login 登录页 / Login page"]
    A0 --> A1["POST /api/auth/login"]
    A1 --> A2["/judge/dashboard<br/>评委首页 / Judge home"]

    A2 --> A3["GET /api/judge/me<br/>是否已签到？/ checked in?"]

    A3 -->|"否 / No"| A4["显示「活动现场签到」卡片<br/>Show Event Check-in card"]
    A4 --> A5["POST /api/judge/checkin<br/>设置 is_available_for_event=true"]
    A5 --> A2

    A3 -->|"是 / Yes"| A6["GET /api/judge/posters<br/>已分配海报 / Assigned posters"]
    A6 --> A7["可选 / Optional: GET /api/judge/tasks/summary<br/>待办统计 / pending summary"]

    A6 --> A8["/judge/evaluation/:id<br/>打分页 / Scoring page"]
    A8 --> A9["GET /api/judge/evaluations/:id<br/>读已有评分 / load evaluation"]
    A8 --> A10["POST .../draft 草稿 / draft<br/>（评分窗口须开启 / window must be open）"]
    A8 --> A11["POST .../submit 提交 / submit"]

    A11 --> A12["/judge/review/:id<br/>只读查看 / Read-only review"]

    A2 --> A13["Logout 登出 / Sign out → /login"]
```

### 3. Judge 路径 B：现场签到 + QR（账号池）/ Path B: on-site check-in + QR (pool)

```mermaid
flowchart TD
    B0["/checkin 公开签到页 / Public check-in<br/>（无需登录 / no login）"]
    B0 --> B1["填写姓名·手机·类型 / name · phone · judge_type"]
    B1 --> B2["POST /api/checkin<br/>（无 Bearer / no Bearer）"]

    B2 --> B3{"池中有可用账号？<br/>Pool has available account?"}
    B3 -->|"否 / No"| BERR["503 池耗尽 / pool exhausted"]
    B3 -->|"是 / Yes"| B4["分配池账号 / Assign pool user<br/>status→assigned · phone · token_version++<br/>is_available_for_event=true"]

    B4 --> B5["返回 qr_url / Return qr_url<br/>含短时 JWT / short-lived JWT"]
    B5 --> B6["展示二维码 / Show QR<br/>（扫码用手机打开 / scan with phone）"]

    B6 --> B7["/qr-login?token=..."]
    B7 --> B8["GET /api/auth/qr-login<br/>校验 token_version / validate version"]
    B8 --> B9{"Token 有效？<br/>Valid?"}
    B9 -->|"否 / No"| B401["401 过期或作废 / expired or invalidated"]
    B9 -->|"是 / Yes"| B10["返回标准 JWT / Standard JWT<br/>写入前端状态 / store in frontend"]

    B10 --> B11["/judge/dashboard<br/>通常跳过再签到 / usually skip dashboard check-in"]
    B11 --> B12["GET /judge/posters 等<br/>同路径 A 后续打分 / same scoring as Path A"]
```

### 4. 角色入口总览 / High-level entry overview

```mermaid
flowchart LR
    subgraph PUBLIC["公开 / Public"]
        P1["/checkin"]
        P2["/qr-login"]
    end

    subgraph AUTH["需登录 / Authenticated"]
        L["/login"]
    end

    L --> O["Organizer 组织者"]
    L --> JA["Judge A 邮箱密码 / email pwd"]
    P1 --> B["POST /checkin"]
    B --> P2
    P2 --> JB["Judge B 池账号 / pool"]

    O --> OD["/organizer/*"]
    JA --> JD["/judge/*"]
    JB --> JD
```

---

*Generated from frontend `AppRoutes.tsx`, `pages/*`, and backend `auth.py`, `checkin.py`, `judge.py`, `organizer.py`.*
