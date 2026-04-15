/**
 * Monitor/Coverage contract used by frontend.
 */

export type CoveragePosterStatus = 'empty' | 'partial' | 'complete';

export interface CoveragePosterDTO {
  poster_id: number;
  title: string;
  category: string;
  target: number;
  status: CoveragePosterStatus;
  assigned_judges: number;
  submitted_count: number;
  assigned_judge_ids?: number[];
  /** Per-judge scoring slots: display_id + submitted status. */
  judge_slots?: { display_id: string; submitted: boolean }[];
  /** Per-judge BPC scoring slots: display_id + submitted status. */
  bpc_judge_slots?: { display_id: string; submitted: boolean }[];
}

export interface CoverageJudgeDTO {
  id: number;
  display_id: string;
  judge_type: 'external';
  name: string;
  assigned_count: number;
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
  assignment_slots_total: number;
  confirmed_external?: number | null;
  pool_external_judges?: number;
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
