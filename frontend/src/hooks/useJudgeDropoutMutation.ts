import { useIonToast } from '@ionic/react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { organizerApi } from '../api/organizer';

export function invalidateQueriesAfterJudgeLeave(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['judges'] }),
    queryClient.invalidateQueries({ queryKey: ['organizer', 'assignments'] }),
    queryClient.invalidateQueries({ queryKey: ['organizer', 'coverage'] }),
    queryClient.invalidateQueries({ queryKey: ['organizer', 'monitor', 'judges'] }),
  ]);
}

/**
 * Organizer: judge left mid-event → gap pool + optional account deactivate (API uses deactivate_account: true).
 */
export function useJudgeDropoutMutation() {
  const queryClient = useQueryClient();
  const [present] = useIonToast();

  return useMutation({
    mutationFn: (judgeId: number) => organizerApi.judgeLeave(judgeId, { deactivate_account: true }),
    onSuccess: async (data) => {
      await invalidateQueriesAfterJudgeLeave(queryClient);
      await queryClient.refetchQueries({ queryKey: ['judges'] });
      const g = data.gaps_added ?? 0;
      const r = data.assignments_removed ?? 0;
      const f = data.assignments_filled_from_gaps ?? 0;
      present({
        message: `Marked left: +${g} gap slot(s), removed ${r} assignment(s), refilled ${f}. Account deactivated.`,
        duration: 4500,
        color: 'success',
      });
    },
    onError: (error: unknown) => {
      const err = error as { response?: { data?: { detail?: string } } };
      present({
        message: err.response?.data?.detail || 'Could not mark judge left',
        duration: 3500,
        color: 'danger',
      });
    },
  });
}
