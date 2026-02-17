import { create } from 'zustand';

export interface EvaluationCriteria {
  criteria1: number | null; // 1-5 scale
  criteria2: number | null;
  criteria3: number | null;
  comments?: string;
}

export interface DraftEvaluation {
  posterId: number;
  criteria: EvaluationCriteria;
  lastSaved: string;
}

interface EvaluationState {
  drafts: Map<number, DraftEvaluation>;
  saveDraft: (posterId: number, criteria: EvaluationCriteria) => void;
  getDraft: (posterId: number) => DraftEvaluation | undefined;
  clearDraft: (posterId: number) => void;
}

export const useEvaluationStore = create<EvaluationState>((set) => ({
  drafts: new Map(),
  saveDraft: (posterId, criteria) =>
    set((state) => {
      const newDrafts = new Map(state.drafts);
      newDrafts.set(posterId, {
        posterId,
        criteria,
        lastSaved: new Date().toISOString(),
      });
      return { drafts: newDrafts };
    }),
  getDraft: (posterId) => {
    const state = useEvaluationStore.getState();
    return state.drafts.get(posterId);
  },
  clearDraft: (posterId) =>
    set((state) => {
      const newDrafts = new Map(state.drafts);
      newDrafts.delete(posterId);
      return { drafts: newDrafts };
    }),
}));

