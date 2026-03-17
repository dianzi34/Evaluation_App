import { apiClient } from './client';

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

export const authApi = {
  login: async (credentials: LoginRequest): Promise<LoginResponse> => {
    console.log('[authApi] POST /auth/login →', { email: credentials.email });
    const response = await apiClient.post<LoginResponse>('/auth/login', credentials);
    console.log('[authApi] Response status →', response.status, response.data);
    return response.data;
  },
};

