import axios from 'axios';
import { useAuthStore } from '../store/authStore';

// In dev use relative /api so Vite proxy hits backend (avoids CORS/Network Error)
const envApi = (import.meta as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL;
const isDev = (import.meta as { env?: { DEV?: boolean } }).env?.DEV ?? false;
const API_BASE_URL =
  envApi !== undefined && envApi !== ''
    ? envApi
    : isDev
      ? ''
      : 'http://localhost:8000/api';
const baseURL = API_BASE_URL === '' ? '/api' : API_BASE_URL;
export const API_BASE_URL_FULL = baseURL;
export { API_BASE_URL };

export const apiClient = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: add auth token; for FormData, drop Content-Type so browser sets multipart boundary
apiClient.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Prevent multiple concurrent 401s from triggering multiple redirects
let _handlingExpiry = false;

// Response interceptor to handle errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url;
    if (status === 401 && url !== '/auth/login' && !_handlingExpiry) {
      _handlingExpiry = true;
      const wasJudge = useAuthStore.getState().userRole === 'judge';
      useAuthStore.getState().logout();
      window.location.href = wasJudge ? '/login?expired=1&role=judge' : '/login?expired=1';
    }
    return Promise.reject(error);
  }
);

