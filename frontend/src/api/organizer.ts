import { apiClient, API_BASE_URL_FULL } from './client';
import { useAuthStore } from '../store/authStore';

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
  checkin_phone?: string | null;
  checkin_personal_email?: string | null;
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
  qr_code: string;
  created_at: string;
}

export interface Assignment {
  id: number;
  poster_id: number;
  judge_id: number;
  slot_type: 'external' | 'student';
  is_confirmed: boolean;
  assignment_type: 'auto' | 'manual';
  created_at: string;
  poster: Poster;
  judge: Judge;
}

export interface AssignmentStats {
  total_posters: number;
  total_judges: number;
  external_judges: number;
  student_judges: number;
  assignments_made: number;
  avg_judges_per_poster: number;
  avg_posters_per_judge: number;
}

export interface ProgressStatus {
  poster_id: number;
  poster_title: string;
  category: string;
  assigned_judges: number;
  submitted_count: number;
  status: 'red' | 'yellow' | 'green';
}

export type LeaderboardTrackParam = 'research' | 'discovery_seeds';

export interface LeaderboardEntry {
  rank: number;
  poster_id: number;
  title: string;
  category: string;
  student_name: string;
  overall_score: number;
  external_avg_score: number;
  student_avg_score: number;
  evaluation_count: number;
  external_evaluation_count: number;
  student_evaluation_count: number;
  is_eligible: boolean;
  status: 'completed' | 'in_progress';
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
  }>): Promise<Judge> => {
    const response = await apiClient.patch<Judge>(`/organizer/judges/${id}`, judge);
    return response.data;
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

  judgeLeave: async (judgeId: number): Promise<{ gaps_added: number; assignments_removed: number; assignments_filled_from_gaps: number }> => {
    const response = await apiClient.post(`/organizer/judges/${judgeId}/leave`);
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

  // Assignments
  getAssignments: async (): Promise<Assignment[]> => {
    const response = await apiClient.get<Assignment[]>('/organizer/assignments');
    return response.data;
  },

  getAssignmentStats: async (): Promise<AssignmentStats> => {
    const response = await apiClient.get<AssignmentStats>('/organizer/assignments/stats');
    return response.data;
  },

  generateAssignments: async (): Promise<{ generated: number; message: string }> => {
    const response = await apiClient.post<{ generated: number; message: string }>(
      '/organizer/assignments/generate'
    );
    return response.data;
  },

  confirmAssignments: async (): Promise<{ message: string; confirmed_count: number }> => {
    const response = await apiClient.post<{ message: string; confirmed_count: number }>(
      '/organizer/assignments/confirm'
    );
    return response.data;
  },

  createAssignment: async (posterId: number, judgeId: number): Promise<Assignment> => {
    const response = await apiClient.post<Assignment>('/organizer/assignments', {
      poster_id: posterId,
      judge_id: judgeId,
    });
    return response.data;
  },

  deleteAssignment: async (assignmentId: number): Promise<void> => {
    await apiClient.delete(`/organizer/assignments/${assignmentId}`);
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

  // Progress
  getProgress: async (category?: string): Promise<ProgressStatus[]> => {
    const params = category ? { category } : {};
    const response = await apiClient.get<ProgressStatus[]>('/organizer/progress', { params });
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
};

