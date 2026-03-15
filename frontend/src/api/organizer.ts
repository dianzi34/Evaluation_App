import { apiClient } from './client';

export interface Judge {
  id: number;
  name: string;
  email: string;
  role?: string;
  judge_type?: string | null;
  is_active?: boolean;
  created_at?: string;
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
  is_confirmed?: boolean;
  assignment_type?: string | null;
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
  completed_evaluations: number;
  status: 'red' | 'yellow' | 'green';
}

export interface LeaderboardEntry {
  poster_id: number;
  title: string;
  category: string;
  student_name: string;
  external_score: number;
  student_score: number;
  total_score: number;
  rank: number;
}

export const organizerApi = {
  // Posters
  getPosters: async (): Promise<Poster[]> => {
    const response = await apiClient.get<Poster[]>('/organizer/posters');
    return response.data;
  },

  createPoster: async (poster: Omit<Poster, 'id' | 'created_at' | 'qr_code'>): Promise<Poster> => {
    const response = await apiClient.post<Poster>('/organizer/posters', poster);
    return response.data;
  },

  updatePoster: async (id: number, poster: Partial<Poster>): Promise<Poster> => {
    const response = await apiClient.put<Poster>(`/organizer/posters/${id}`, poster);
    return response.data;
  },

  deletePoster: async (id: number): Promise<void> => {
    await apiClient.delete(`/organizer/posters/${id}`);
  },

  uploadPostersCSV: async (file: File): Promise<{ imported: number; errors: string[] }> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post<{ imported: number; errors: string[] }>(
      '/organizer/posters/upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return response.data;
  },

  // Judges
  getJudges: async (): Promise<Judge[]> => {
    const response = await apiClient.get<Judge[]>('/organizer/judges');
    return response.data;
  },

  createJudge: async (judge: Omit<Judge, 'id' | 'created_at'>): Promise<Judge> => {
    const response = await apiClient.post<Judge>('/organizer/judges', judge);
    return response.data;
  },

  updateJudge: async (id: number, judge: Partial<Judge>): Promise<Judge> => {
    const response = await apiClient.put<Judge>(`/organizer/judges/${id}`, judge);
    return response.data;
  },

  deleteJudge: async (id: number): Promise<void> => {
    await apiClient.delete(`/organizer/judges/${id}`);
  },

  uploadJudgesCSV: async (file: File): Promise<{ imported: number; errors: string[] }> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post<{ imported: number; errors: string[] }>(
      '/organizer/judges/upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return response.data;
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

  // Progress
  getProgress: async (): Promise<ProgressStatus[]> => {
    const response = await apiClient.get<ProgressStatus[]>('/organizer/progress');
    return response.data;
  },

  // Leaderboard
  getLeaderboard: async (category?: string): Promise<LeaderboardEntry[]> => {
    const params = category ? { category } : {};
    const response = await apiClient.get<LeaderboardEntry[]>('/organizer/leaderboard', { params });
    return response.data;
  },
};

