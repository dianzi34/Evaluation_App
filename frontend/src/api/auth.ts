import axios from 'axios';
import { apiClient, API_BASE_URL_FULL } from './client';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user_id: number;
  role: 'judge' | 'organizer';
}

export interface CheckinRequest {
  name: string;
  phone: string;
  judge_type: 'external' | 'student';
  personal_email?: string;
}

export interface CheckinResponse {
  qr_url: string;
  judge_name: string;
}

// Public axios instance: no Bearer interceptor, no 401→logout side-effect
const publicClient = axios.create({
  baseURL: API_BASE_URL_FULL,
  headers: { 'Content-Type': 'application/json' },
});

export const authApi = {
  login: async (credentials: LoginRequest): Promise<LoginResponse> => {
    const response = await apiClient.post<LoginResponse>('/auth/login', credentials);
    return response.data;
  },

  checkin: async (data: CheckinRequest): Promise<CheckinResponse> => {
    const response = await publicClient.post<CheckinResponse>('/checkin', data);
    return response.data;
  },

  qrLogin: async (token: string): Promise<LoginResponse> => {
    const response = await publicClient.get<LoginResponse>(
      `/auth/qr-login?token=${encodeURIComponent(token)}`
    );
    return response.data;
  },
};
