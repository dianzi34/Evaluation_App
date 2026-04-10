/**
 * Monitor/Coverage contract used by frontend.
 * v1 is derived from existing organizer endpoints, not a dedicated /coverage backend route.
 */

export type CoveragePosterStatus = 'empty' | 'partial' | 'complete';

export interface CoveragePosterDTO {
  poster_id: number;
  title: string;
  category: string;
  // v1 note: filled values are currently derived from assigned slots (not submitted evals)
  ej_filled: number;
  sj_filled: number;
  ej_target: number;
  sj_target: number;
  status: CoveragePosterStatus;
  assigned_judges: number;
  submitted_count: number;
  /** Derived from organizer assignments endpoint. */
  assigned_judge_ids?: number[];
  /** Per-judge scoring slots: display_id + submitted status. */
  judge_slots?: { display_id: string; submitted: boolean }[];
}

export interface CoverageJudgeDTO {
  id: number;
  display_id: string;
  judge_type: 'external' | 'student';
  name: string;
  assigned_count: number;
  // v1 limitation: backend does not expose per-judge submitted/draft counts in one endpoint yet
  submitted_count: number | null;
  draft_count: number | null;
  is_available_for_event: boolean;
  account_status: string | null;
  avg_speed_mins: number | null;
  at_risk: boolean | null;
}

export interface CoverageSummaryDTO {
  total_posters: number;
  complete_posters: number;
  checked_in_external: number;
  checked_in_student: number;
  assignment_slots_total: number;
  /** Pre-event planned external headcount (event_settings; not "checked in only"). */
  confirmed_external?: number | null;
  /** Pre-event planned student headcount. */
  confirmed_student?: number | null;
  /** Active judge rows, external type (regular + backup). */
  pool_external_judges?: number;
  /** Active judge rows, student type (regular + backup). */
  pool_student_judges?: number;
}

export interface CoverageSourceMeta {
  mode: 'derived_v1' | 'backend_coverage';
  endpoints_used: string[];
  limitations: string[];
}

export interface OrganizerCoverageDTO {
  posters: CoveragePosterDTO[];
  judges: CoverageJudgeDTO[];
  summary: CoverageSummaryDTO;
  gap_pool_count: number;
  source_meta: CoverageSourceMeta;
}
