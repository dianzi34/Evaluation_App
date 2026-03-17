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
      console.log('[client] Request →', config.method?.toUpperCase(), config.url, '| Token attached ✓');
    } else {
      console.log('[client] Request →', config.method?.toUpperCase(), config.url, '| No token (public route)');
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => {
    console.error('[client] Request interceptor error →', error);
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
apiClient.interceptors.response.use(
  (response) => {
    console.log('[client] Response ←', response.status, response.config.url);
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url;
    if (!error.response) {
      console.error('[client] Network error (no response) for', url, '→', error.message);
    } else {
      console.error('[client] Error response ←', status, url, error.response.data);
    }
    // Only auto-logout on 401 for authenticated requests (not during login itself)
    if (status === 401 && url !== '/auth/login') {
      console.warn('[client] 401 detected — clearing auth state and redirecting to /login');
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

