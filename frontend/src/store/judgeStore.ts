import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface JudgeState {
  knownPosterIds: Set<number> | null;
  knownPosterUserId: number | null;
  setKnownPosterIds: (ids: Set<number>, userId: number) => void;
  resetKnownPosterIds: () => void;
}

export const useJudgeStore = create<JudgeState>()(
  persist(
    (set) => ({
      knownPosterIds: null,
      knownPosterUserId: null,
      setKnownPosterIds: (ids, userId) => set({ knownPosterIds: ids, knownPosterUserId: userId }),
      resetKnownPosterIds: () => set({ knownPosterIds: null, knownPosterUserId: null }),
    }),
    {
      name: 'eval-app-judge',
      storage: {
        getItem: (key) => {
          const raw = localStorage.getItem(key);
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (parsed?.state?.knownPosterIds != null) {
            parsed.state.knownPosterIds = new Set(parsed.state.knownPosterIds);
          }
          return parsed;
        },
        setItem: (key, value) => {
          const serializable = {
            ...value,
            state: {
              ...value.state,
              knownPosterIds: value.state.knownPosterIds != null
                ? Array.from(value.state.knownPosterIds)
                : null,
            },
          };
          localStorage.setItem(key, JSON.stringify(serializable));
        },
        removeItem: (key) => localStorage.removeItem(key),
      },
    }
  )
);
