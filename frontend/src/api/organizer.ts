import { apiClient, API_BASE_URL_FULL } from './client';
import { useAuthStore } from '../store/authStore';
import type { OrganizerCoverageDTO } from '../types/coverage';

export interface Judge {
  id: number;
  name: string;
  email: string;
  role: string;
  judge_type: 'external' | 'student' | null;
  is_active: boolean;
  is_available_for_event?: boolean;
  judge_role?: string | null;
  account_status?: string | null;
  account_number?: number | null;
  checkin_phone?: string | null;
  checkin_personal_email?: string | null;
  /** Event presence: active | left (after organizer "leave" / gap pool release). */
  judge_presence_status?: string | null;
  created_at: string;
}

export interface ActivateJudgeResponse {
  judge_id: number;
  judge_type: string | null;
  qr_url: string;
  message: string;
}

export interface Poster {
  id: number;
  title: string;
  category: string;
  student_name: string;
  instructor?: string | null;
  qr_code: string;
  created_at: string;
}

export interface GapPoolItem {
  id: number;
  poster_id: number;
  poster_title: string;
  slot_type: string;
  status: 'free' | 'reserved';
  reason: string;
}

/** GET /organizer/assignments row (with nested poster + judge summaries). */
export interface OrganizerAssignmentRow {
  id: number;
  poster_id: number;
  judge_id: number;
  slot_type: string;
  is_confirmed: boolean;
  assignment_type: string | null;
  poster: Pick<Poster, 'id' | 'title' | 'category' | 'student_name'>;
  judge: Pick<Judge, 'id' | 'name' | 'email' | 'judge_type'>;
}

/** Per assignment slot on the live Speed grid (ordered by assignment created_at). */
export type MonitorSlotState = 'not_started' | 'in_progress' | 'submitted';

/** Live monitor: per-judge workload + pace (GET /organizer/monitor/judges). */
export interface MonitorJudgeRow {
  id: number;
  display_id: string;
  name: string;
  email: string;
  judge_type: string;
  judge_role: string | null;
  assigned_count: number;
  done_count: number;
  pending_count: number;
  checked_in: boolean;
  checkin_at: string | null;
  status: 'not_arrived' | 'assigned' | 'slow';
  avg_minutes_per_score: number | null;
  minutes_since_last_submit: number | null;
  /** Padded to meta.slot_columns with trailing `not_started`. */
  slot_states: MonitorSlotState[];
  /** Rounded percent: submitted assignments / assigned_count. */
  progress_pct: number;
}

export type LiveSessionPhase = 'idle' | 'running' | 'ended';

export interface AssignmentPhaseState {
  assignment_phase: 1 | 2;
  phase2_triggered_at: string | null;
  suggest_trigger_phase2: boolean;
  suggest_reason: string;
  checked_in_external: number;
  checked_in_student: number;
  confirmed_external: number;
  confirmed_student: number;
  rate_external: number;
  rate_student: number;
  arrival_threshold: number;
}

export interface Phase2TriggerResponse {
  already_triggered: boolean;
  phase2_triggered_at: string | null;
  gaps_inserted_this_call: number;
  reserved_marked: number;
  assignments_filled_from_gaps: number;
  suggest_degrade: boolean;
}

export interface LiveSessionState {
  started_at: string | null;
  ends_at: string | null;
  duration_seconds: number;
  phase: LiveSessionPhase;
  unchanged?: boolean;
}

export type LeaderboardTrackParam = 'research' | 'discovery_seeds';

export interface JudgeScoreDetail {
  judge_label: string;
  criteria1: number;
  criteria2: number | null;
  criteria3: number;
  weighted_score: number;
}

export interface LeaderboardEntry {
  rank: number;
  poster_id: number;
  title: string;
  category: string;
  student_name: string;
  overall_score: number;
  evaluation_count: number;
  judge_scores: JudgeScoreDetail[];
}

export interface BpcJudgeScoreDetail {
  judge_label: string;
  criteria1: number;
  criteria2: number;
  criteria3: number;
  criteria4: number;
  weighted_score: number;
}

export interface BpcLeaderboardEntry {
  rank: number;
  poster_id: number;
  title: string;
  category: string;
  student_name: string;
  overall_score: number;
  evaluation_count: number;
  judge_scores: BpcJudgeScoreDetail[];
}

export const organizerApi = {
  // Posters
  getPosters: async (search?: string, category?: string): Promise<Poster[]> => {
    const params: any = {};
    if (search) params.search = search;
    if (category) params.category = category;
    const response = await apiClient.get<Poster[]>('/organizer/posters', { params });
    return response.data;
  },

  createPoster: async (poster: Omit<Poster, 'id' | 'created_at' | 'qr_code'>): Promise<Poster> => {
    const response = await apiClient.post<Poster>('/organizer/posters', poster);
    return response.data;
  },

  updatePoster: async (id: number, poster: Partial<Poster>): Promise<Poster> => {
    const response = await apiClient.patch<Poster>(`/organizer/posters/${id}`, poster);
    return response.data;
  },

  deletePoster: async (id: number): Promise<void> => {
    await apiClient.delete(`/organizer/posters/${id}`);
  },

  uploadPostersCSV: async (file: File): Promise<{ imported: number; errors: string[] }> => {
    const formData = new FormData();
    formData.append('file', file);
    const token = useAuthStore.getState().token;
    const res = await fetch(`${API_BASE_URL_FULL}/organizer/posters/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw Object.assign(new Error(err.detail || 'Upload failed'), { response: { data: err } });
    }
    return res.json();
  },

  // Judges
  getJudges: async (search?: string, judge_type?: string): Promise<Judge[]> => {
    const params: any = {};
    if (search) params.search = search;
    if (judge_type) params.judge_type = judge_type;
    const response = await apiClient.get<Judge[]>('/organizer/judges', { params });
    return response.data;
  },

  createJudge: async (judge: {
    email: string;
    name: string;
    password: string;
    role: 'judge';
    judge_type: 'external' | 'student';
  }): Promise<Judge> => {
    const response = await apiClient.post<Judge>('/organizer/judges', judge);
    return response.data;
  },

  updateJudge: async (id: number, judge: Partial<{
    name: string;
    password: string;
    judge_type: 'external' | 'student';
    is_active: boolean;
    is_available_for_event: boolean;
  }>): Promise<Judge> => {
    const response = await apiClient.patch<Judge>(`/organizer/judges/${id}`, judge);
    return response.data;
  },

  getAssignments: async (judgeId?: number): Promise<OrganizerAssignmentRow[]> => {
    const params = judgeId != null ? { judge_id: judgeId } : {};
    const response = await apiClient.get<OrganizerAssignmentRow[]>('/organizer/assignments', { params });
    return response.data;
  },

  getGapPool: async (): Promise<GapPoolItem[]> => {
    const response = await apiClient.get<GapPoolItem[]>('/organizer/assignments/gap-pool');
    return response.data;
  },

  assignFromGapPool: async (gapId: number, judgeId: number): Promise<void> => {
    await apiClient.post(`/organizer/assignments/gap-pool/${gapId}/assign`, { judge_id: judgeId });
  },

  deleteJudge: async (id: number): Promise<void> => {
    await apiClient.delete(`/organizer/judges/${id}`);
  },

  activateJudge: async (judgeId: number): Promise<ActivateJudgeResponse> => {
    const response = await apiClient.post<ActivateJudgeResponse>(
      `/organizer/judges/${judgeId}/activate`
    );
    return response.data;
  },

  regenerateQr: async (judgeId: number): Promise<ActivateJudgeResponse & { judge_name: string }> => {
    const response = await apiClient.post<ActivateJudgeResponse & { judge_name: string }>(
      `/organizer/judges/${judgeId}/regenerate-qr`
    );
    return response.data;
  },

  /** Judge left event: unsubmitted work → gap pool; optional deactivate account (debug). */
  judgeLeave: async (
    id: number,
    options?: { deactivate_account?: boolean }
  ): Promise<{
    gaps_added: number;
    assignments_removed: number;
    assignments_filled_from_gaps: number;
    account_deactivated?: boolean;
  }> => {
    const response = await apiClient.post(`/organizer/judges/${id}/leave`, {
      deactivate_account: Boolean(options?.deactivate_account),
    });
    return response.data;
  },

  uploadJudgesCSV: async (file: File): Promise<{
    imported: number;
    errors: Array<{ row?: number; message?: string }>;
    judges?: Judge[];
  }> => {
    const formData = new FormData();
    formData.append('file', file);
    const token = useAuthStore.getState().token;
    const res = await fetch(`${API_BASE_URL_FULL}/organizer/judges/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw Object.assign(new Error(err.detail || 'Upload failed'), { response: { data: err } });
    }
    return res.json();
  },

  // Settings: scoring window
  getEvaluationWindow: async (): Promise<{ evaluation_open: boolean }> => {
    const response = await apiClient.get<{ evaluation_open: boolean }>(
      '/organizer/settings/evaluation-window'
    );
    return response.data;
  },

  updateEvaluationWindow: async (evaluation_open: boolean): Promise<{ evaluation_open: boolean }> => {
    const response = await apiClient.patch<{ evaluation_open: boolean }>(
      '/organizer/settings/evaluation-window',
      { evaluation_open }
    );
    return response.data;
  },

  getLiveSession: async (): Promise<LiveSessionState> => {
    const response = await apiClient.get<LiveSessionState>('/organizer/settings/live-session');
    return response.data;
  },

  startLiveSession: async (): Promise<LiveSessionState> => {
    const response = await apiClient.post<LiveSessionState>('/organizer/settings/live-session/start');
    return response.data;
  },

  resetLiveSession: async (): Promise<LiveSessionState> => {
    const response = await apiClient.post<LiveSessionState>('/organizer/settings/live-session/reset');
    return response.data;
  },

  getMonitorCoverage: async (category?: string): Promise<OrganizerCoverageDTO> => {
    const params = category ? { category } : {};
    const response = await apiClient.get<OrganizerCoverageDTO>('/organizer/monitor/coverage', { params });
    return response.data;
  },

  getMonitorJudges: async (): Promise<{
    judges: MonitorJudgeRow[];
    meta: {
      slot_columns: number;
      slow_heuristics_minutes: Record<string, number>;
      note?: string;
    };
  }> => {
    const response = await apiClient.get('/organizer/monitor/judges');
    return response.data;
  },

  getAssignmentPhase: async (): Promise<AssignmentPhaseState> => {
    const response = await apiClient.get<AssignmentPhaseState>('/organizer/monitor/assignment-phase');
    return response.data;
  },

  triggerPhase2: async (): Promise<Phase2TriggerResponse> => {
    const response = await apiClient.post<Phase2TriggerResponse>('/organizer/phase2/trigger');
    return response.data;
  },

  // Leaderboard (required track per PRD dual leaderboards)
  getLeaderboard: async (
    track: LeaderboardTrackParam,
    category?: string
  ): Promise<LeaderboardEntry[]> => {
    const params: Record<string, string> = { track };
    if (category) params.category = category;
    const response = await apiClient.get<LeaderboardEntry[]>('/organizer/leaderboard', { params });
    return response.data;
  },

  // Export
  exportEvaluations: async (category?: string, poster_id?: number): Promise<Blob> => {
    const params: any = {};
    if (category) params.category = category;
    if (poster_id) params.poster_id = poster_id;
    const response = await apiClient.get('/organizer/export/evaluations', {
      params,
      responseType: 'blob',
    });
    return response.data;
  },

  exportLeaderboard: async (track: LeaderboardTrackParam, category?: string): Promise<Blob> => {
    const params: Record<string, string> = { track };
    if (category) params.category = category;
    const response = await apiClient.get('/organizer/export/leaderboard', {
      params,
      responseType: 'blob',
    });
    return response.data;
  },

  getBpcLeaderboard: async (category?: string): Promise<BpcLeaderboardEntry[]> => {
    const params: Record<string, string> = {};
    if (category) params.category = category;
    const response = await apiClient.get<BpcLeaderboardEntry[]>('/organizer/bpc-leaderboard', { params });
    return response.data;
  },

  broadcastMessage: async (title: string, content: string, priority = 'info'): Promise<{ id: number; recipient_count: number }> => {
    const response = await apiClient.post('/organizer/messages/broadcast', { title, content, priority });
    return response.data;
  },
};

