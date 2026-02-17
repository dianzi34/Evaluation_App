import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UserRole = 'judge' | 'organizer';

interface AuthState {
  token: string | null;
  userId: number | null;
  userRole: UserRole | null;
  isAuthenticated: boolean;
  login: (token: string, userId: number, role: UserRole) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      userId: null,
      userRole: null,
      isAuthenticated: false,
      login: (token, userId, role) =>
        set({
          token,
          userId,
          userRole: role,
          isAuthenticated: true,
        }),
      logout: () =>
        set({
          token: null,
          userId: null,
          userRole: null,
          isAuthenticated: false,
        }),
    }),
    {
      name: 'auth-storage',
    }
  )
);

