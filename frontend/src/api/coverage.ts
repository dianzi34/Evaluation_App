import { organizerApi } from './organizer';
import type { OrganizerCoverageDTO } from '../types/coverage';

/**
 * Live Monitor + Assignment dashboard: one GET /organizer/monitor/coverage (server aggregate).
 */
export async function fetchOrganizerCoverage(): Promise<OrganizerCoverageDTO> {
  return organizerApi.getMonitorCoverage();
}
