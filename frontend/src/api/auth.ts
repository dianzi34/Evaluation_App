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
  username?: string;
}

export interface OrganizerLoginRequest {
  username: string;
  password: string;
}

export interface CheckinRequest {
  name: string;
  phone: string;
  personal_email?: string;
}

export interface CheckinResponse {
  qr_url: string;
  judge_name: string;
}

export interface RecoverRequest {
  account_number: number;
  checkin_phone: string;
}

export interface RecoverResponse {
  qr_url: string;
  judge_name: string;
  account_number: number;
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

  organizerLogin: async (credentials: OrganizerLoginRequest): Promise<LoginResponse> => {
    const response = await apiClient.post<LoginResponse>('/auth/organizer-login', credentials);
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

  recover: async (data: RecoverRequest): Promise<RecoverResponse> => {
    const response = await publicClient.post<RecoverResponse>('/auth/recover', data);
    return response.data;
  },
};
