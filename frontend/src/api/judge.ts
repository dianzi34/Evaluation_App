import { apiClient } from './client';
import { EvaluationCriteria } from '../store/evaluationStore';

/** Matches `Poster.leaderboard_track` — which award / leaderboard this poster competes in */
export type LeaderboardTrack = 'research' | 'discovery_seeds';

export interface Poster {
  id: number;
  title: string;
  category: string;
  student_name: string;
  instructor?: string | null;
  /** Defaults to research if omitted (older API responses). */
  leaderboard_track?: LeaderboardTrack;
  qr_code: string | null;
  created_at: string;
  bpc_submitted?: boolean;
}

export interface Evaluation {
  id: number;
  poster_id: number;
  judge_id: number;
  criteria1: number;
  criteria2: number | null;
  criteria3: number;
  comments?: string;
  submitted_at: string | null;
  submission_version?: number;
  created_at: string;
  /** May be null for older DB rows created before `updated_at` was set on insert */
  updated_at: string | null;
}

/** Response from POST .../submit (includes optional Phase2 gap assignment). */
export interface EvaluationSubmitResult extends Evaluation {
  gap_assigned_poster_id?: number | null;
}

/** GET /judge/evaluations/{poster_id} — always includes poster award track when assigned. */
export interface EvaluationDetailResponse {
  evaluation: Evaluation | null;
  poster_leaderboard_track: LeaderboardTrack;
}

export interface EvaluationRequest {
  criteria1: number;
  /** Omitted or null for Discovery & Seeds posters (Execution & Rigor not scored). */
  criteria2?: number | null;
  criteria3: number;
  comments?: string;
}

export interface BpcEvaluation {
  id: number;
  poster_id: number;
  judge_id: number;
  criteria1: number;
  criteria2: number;
  criteria3: number;
  criteria4: number;
  submitted_at: string | null;
  submission_version?: number;
  created_at: string;
  updated_at: string | null;
}

export interface BpcEvaluationRequest {
  criteria1: number;
  criteria2: number;
  criteria3: number;
  criteria4: number;
}

export interface BpcEvaluationDetailResponse {
  evaluation: BpcEvaluation | null;
}

export interface JudgeMe {
  id: number;
  email: string;
  name: string;
  judge_type: string | null;
  is_available_for_event: boolean;
  account_number: number | null;
}

export interface CheckinResponse {
  message: string;
  is_available_for_event: boolean;
}

export interface PendingTaskItem {
  poster_id: number;
  title: string;
  category: string;
}

export interface TasksSummary {
  assigned_count: number;
  submitted_count: number;
  pending: PendingTaskItem[];
}

export const judgeApi = {
  getMe: async (): Promise<JudgeMe> => {
    const response = await apiClient.get<JudgeMe>('/judge/me');
    return response.data;
  },

  checkin: async (): Promise<CheckinResponse> => {
    const response = await apiClient.post<CheckinResponse>('/judge/checkin');
    return response.data;
  },

  getTasksSummary: async (): Promise<TasksSummary> => {
    const response = await apiClient.get<TasksSummary>('/judge/tasks/summary');
    return response.data;
  },

  getAssignedPosters: async (): Promise<Poster[]> => {
    const response = await apiClient.get<Poster[]>('/judge/posters');
    return response.data;
  },

  getEvaluation: async (posterId: number): Promise<EvaluationDetailResponse> => {
    const response = await apiClient.get<EvaluationDetailResponse>(`/judge/evaluations/${posterId}`);
    return response.data;
  },

  saveDraft: async (posterId: number, criteria: EvaluationCriteria): Promise<void> => {
    await apiClient.post(`/judge/evaluations/${posterId}/draft`, criteria);
  },

  submitEvaluation: async (
    posterId: number,
    evaluation: EvaluationRequest
  ): Promise<EvaluationSubmitResult> => {
    const response = await apiClient.post<EvaluationSubmitResult>(
      `/judge/evaluations/${posterId}/submit`,
      evaluation
    );
    return response.data;
  },

  getBpcEvaluation: async (posterId: number): Promise<BpcEvaluationDetailResponse> => {
    const response = await apiClient.get<BpcEvaluationDetailResponse>(`/judge/bpc-evaluations/${posterId}`);
    return response.data;
  },

  saveBpcDraft: async (posterId: number, data: BpcEvaluationRequest): Promise<void> => {
    await apiClient.post(`/judge/bpc-evaluations/${posterId}/draft`, data);
  },

  submitBpcEvaluation: async (posterId: number, data: BpcEvaluationRequest): Promise<BpcEvaluation> => {
    const response = await apiClient.post<BpcEvaluation>(`/judge/bpc-evaluations/${posterId}/submit`, data);
    return response.data;
  },

  getUnreadMessages: async (): Promise<JudgeMessage[]> => {
    const response = await apiClient.get<JudgeMessage[]>('/judge/messages', { params: { unread_only: true } });
    return response.data;
  },

  ackMessage: async (receiptId: number): Promise<void> => {
    await apiClient.post(`/judge/messages/${receiptId}/ack`);
  },
};

export interface JudgeMessage {
  receipt_id: number;
  message_id: number;
  title: string;
  content: string;
  priority: string;
  is_read: boolean;
  is_acknowledged: boolean;
  created_at: string;
}

