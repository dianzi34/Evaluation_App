import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type UserRole = 'judge' | 'organizer';

interface AuthState {
  token: string | null;
  userId: number | null;
  userRole: UserRole | null;
  isAuthenticated: boolean;
  _hasHydrated: boolean;
  login: (token: string, userId: number, role: UserRole) => void;
  logout: () => void;
  setHasHydrated: (state: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      userId: null,
      userRole: null,
      isAuthenticated: false,
      _hasHydrated: false,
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
      setHasHydrated: (state) => {
        set({
          _hasHydrated: state,
        });
      },
    }),
    {
      name: 'auth-storage',
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

