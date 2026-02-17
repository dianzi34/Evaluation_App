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
  criteria2: number;
  criteria3: number;
  comments?: string;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EvaluationRequest {
  criteria1: number;
  criteria2: number;
  criteria3: number;
  comments?: string;
}

export const judgeApi = {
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

  submitEvaluation: async (posterId: number, evaluation: EvaluationRequest): Promise<Evaluation> => {
    const response = await apiClient.post<Evaluation>(
      `/judge/evaluations/${posterId}/submit`,
      evaluation
    );
    return response.data;
  },
};

