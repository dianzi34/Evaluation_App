# Coverage / Assignment Dashboard — Backend notes (not implemented)

## Frontend step 1 (done)

- Route: `/organizer/coverage` — `OrganizerCoverage.tsx` + `PosterFairSimulator.tsx` (in-browser mock UI).
- Types: `frontend/src/types/coverage.ts`. Adapter: `frontend/src/api/coverage.ts` now composes v1 data from existing organizer endpoints (poll every 15s).
- Next steps: either add dedicated `GET /api/organizer/coverage` or keep adapter mode and gradually replace simulator internals with DTO-driven components.

Frontend may call a placeholder or mock until this exists. Implement later with FastAPI + SQLAlchemy + Alembic.

## Suggested endpoint

- `GET /api/organizer/coverage`  
- Auth: same as other organizer routes (`get_current_organizer`).  
- Optional query: `category` (same idea as `GET /organizer/progress`).

## Response shape (target for frontend contract)

Design JSON so the dashboard can swap mock → real without prop surgery. Sketch:

```json
{
  "posters": [
    {
      "poster_id": 1,
      "title": "...",
      "category": "...",
      "ej_filled": 2,
      "sj_filled": 1,
      "ej_target": 3,
      "sj_target": 2,
      "status": "partial"
    }
  ],
  "judges": [
    {
      "id": 12,
      "display_id": "EJ-12",
      "judge_type": "external",
      "name": "...",
      "assigned_count": 5,
      "submitted_count": 2,
      "draft_count": 1,
      "is_available_for_event": true,
      "account_status": "assigned",
      "avg_speed_mins": null,
      "at_risk": false
    }
  ],
  "summary": {
    "total_posters": 0,
    "complete_posters": 0,
    "checked_in_external": 0,
    "checked_in_student": 0
  },
  "gap_pool_count": 0
}
```

Adjust field names to match whatever the frontend mock uses; keep one source of truth TypeScript interface in the frontend.

## How to compute from **current** schema (v1, no new tables)

- **Per poster**  
  - Join `assignments` → `users` on `judge_id`.  
  - `ej_filled` = count of distinct judges with `judge_type == external` who have a **submitted** `evaluations` row for that poster (`submitted_at IS NOT NULL`).  
  - `sj_filled` = same for `student`.  
  - `ej_target` / `sj_target`: constants **3** and **2** to match `assignments/generate`, or read from settings if you add config later.  
  - `status`: `complete` if both targets met; `empty` if no submissions; else `partial`.

- **Per judge**  
  - `assigned_count` = count of `assignments` for that judge.  
  - `submitted_count` = evaluations for that judge with `submitted_at` set.  
  - `draft_count` = evaluations with `submitted_at` null (for assigned posters only, if you filter by assignment).  
  - `at_risk` / `avg_speed_mins`: optional v2 — derive from `(submitted_at - assignment.created_at)` or first draft time; needs event `start_time` / duration in settings.

- **`gap_pool_count`**  
  - With **no** `gap_pool_slots` table: return **0** or omit until Phase 2 logic exists.

## Later (if matching full simulator)

- New tables: `events` (stage, start_time), `gap_pool_slots`, possibly assignment-level `released` state — only if product confirms gap pool + phase transitions.  
- Do **not** reuse `POST /api/checkin` for a different body; add new paths under `/api/organizer/...` if needed.

## Related existing routes

- `GET /api/organizer/progress` — poster-only traffic light; coverage can supersede or complement.  
- `GET /api/organizer/assignments` — raw rows if the UI needs drill-down.
