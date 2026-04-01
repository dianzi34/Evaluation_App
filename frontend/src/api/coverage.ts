import { organizerApi } from './organizer';
import type {
  CoverageJudgeDTO,
  CoveragePosterDTO,
  CoveragePosterStatus,
  OrganizerCoverageDTO,
} from '../types/coverage';

function toDisplayJudgeId(judgeType: 'external' | 'student', id: number): string {
  return `${judgeType === 'external' ? 'EJ' : 'SJ'}-${id}`;
}

function mapStatus(status: 'red' | 'yellow' | 'green'): CoveragePosterStatus {
  if (status === 'green') return 'complete';
  if (status === 'yellow') return 'partial';
  return 'empty';
}

/**
 * v1 adapter: compose monitor data from existing endpoints.
 * Later this can switch to a dedicated backend endpoint (/api/organizer/coverage) without changing page props.
 */
export async function fetchOrganizerCoverage(): Promise<OrganizerCoverageDTO> {
  const [progress, assignments, judges, stats] = await Promise.all([
    organizerApi.getProgress(),
    organizerApi.getAssignments(),
    organizerApi.getJudges(),
    organizerApi.getAssignmentStats(),
  ]);

  const slotCountByPoster = new Map<number, { ej: number; sj: number }>();
  const assignedCountByJudge = new Map<number, number>();

  for (const a of assignments) {
    const slotCounts = slotCountByPoster.get(a.poster_id) ?? { ej: 0, sj: 0 };
    if (a.slot_type === 'external') slotCounts.ej += 1;
    if (a.slot_type === 'student') slotCounts.sj += 1;
    slotCountByPoster.set(a.poster_id, slotCounts);

    assignedCountByJudge.set(a.judge_id, (assignedCountByJudge.get(a.judge_id) ?? 0) + 1);
  }

  const posters: CoveragePosterDTO[] = progress.map((p) => {
    const slotCounts = slotCountByPoster.get(p.poster_id) ?? { ej: 0, sj: 0 };
    return {
      poster_id: p.poster_id,
      title: p.poster_title,
      category: p.category,
      ej_filled: slotCounts.ej,
      sj_filled: slotCounts.sj,
      ej_target: 3,
      sj_target: 2,
      status: mapStatus(p.status),
      assigned_judges: p.assigned_judges,
      submitted_count: p.submitted_count,
    };
  });

  const judgesOut: CoverageJudgeDTO[] = judges
    .filter((j) => j.judge_type === 'external' || j.judge_type === 'student')
    .map((j) => ({
      id: j.id,
      display_id: toDisplayJudgeId(j.judge_type as 'external' | 'student', j.id),
      judge_type: j.judge_type as 'external' | 'student',
      name: j.name,
      assigned_count: assignedCountByJudge.get(j.id) ?? 0,
      submitted_count: null,
      draft_count: null,
      is_available_for_event: Boolean(j.is_available_for_event),
      account_status: j.account_status ?? null,
      avg_speed_mins: null,
      at_risk: null,
    }));

  const completeCount = posters.filter((p) => p.status === 'complete').length;
  const checkedInExternal = judgesOut.filter(
    (j) => j.judge_type === 'external' && j.is_available_for_event
  ).length;
  const checkedInStudent = judgesOut.filter(
    (j) => j.judge_type === 'student' && j.is_available_for_event
  ).length;

  return {
    posters,
    judges: judgesOut,
    summary: {
      total_posters: stats.total_posters,
      complete_posters: completeCount,
      checked_in_external: checkedInExternal,
      checked_in_student: checkedInStudent,
      assignment_slots_total: stats.assignments_made,
    },
    gap_pool_count: 0,
    source_meta: {
      mode: 'derived_v1',
      endpoints_used: [
        'GET /api/organizer/progress',
        'GET /api/organizer/assignments',
        'GET /api/organizer/judges',
        'GET /api/organizer/assignments/stats',
      ],
      limitations: [
        'No dedicated gap pool endpoint yet, so gap_pool_count is fixed to 0 in v1.',
        'Per-judge submitted_count/draft_count/avg_speed_mins/at_risk are null until backend exposes monitor-grade aggregates.',
        'ej_filled/sj_filled are derived from assigned slots, not submitted evaluations.',
      ],
    },
  };
}
