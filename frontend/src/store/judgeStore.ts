import { create } from 'zustand';

interface JudgeState {
  knownPosterIds: Set<number> | null;
  setKnownPosterIds: (ids: Set<number>) => void;
  resetKnownPosterIds: () => void;
}

export const useJudgeStore = create<JudgeState>()((set) => ({
  knownPosterIds: null,
  setKnownPosterIds: (ids) => set({ knownPosterIds: ids }),
  resetKnownPosterIds: () => set({ knownPosterIds: null }),
}));
