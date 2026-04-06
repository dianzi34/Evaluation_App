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
          _hasHydrated: true,
        }),
      logout: () =>
        set({
          token: null,
          userId: null,
          userRole: null,
          isAuthenticated: false,
          _hasHydrated: true,
        }),
      setHasHydrated: (state) => {
        set({
          _hasHydrated: state,
        });
      },
    }),
    {
      name: 'eval-app-auth',
      partialize: (state) => ({
        token: state.token,
        userId: state.userId,
        userRole: state.userRole,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

