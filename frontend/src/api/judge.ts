import { apiClient } from './client';
import { EvaluationCriteria } from '../store/evaluationStore';

export interface Poster {
  id: number;
  title: string;
  category: string;
  student_name: string;
  qr_code: string;
  created_at: string;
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
  created_at: string;
  /** May be null for older DB rows created before `updated_at` was set on insert */
  updated_at: string | null;
}

/** Response from POST .../submit (includes optional Phase2 gap assignment). */
export interface EvaluationSubmitResult extends Evaluation {
  gap_assigned_poster_id?: number | null;
}

export interface EvaluationRequest {
  criteria1: number;
  criteria2: number;
  criteria3: number;
  comments?: string;
}

export interface JudgeMe {
  id: number;
  email: string;
  name: string;
  judge_type: string | null;
  is_available_for_event: boolean;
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

  getEvaluation: async (posterId: number): Promise<Evaluation | null> => {
    const response = await apiClient.get<Evaluation | null>(`/judge/evaluations/${posterId}`);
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
};

