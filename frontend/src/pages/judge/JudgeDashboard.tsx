import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonAlert,
} from '@ionic/react';
import { useMemo, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useHistory } from 'react-router-dom';
import { judgeApi, type Poster, type JudgeMessage } from '../../api/judge';
import { useAuthStore } from '../../store/authStore';
import { useJudgeStore } from '../../store/judgeStore';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const JudgeDashboard: React.FC = () => {
  const history = useHistory();
  const queryClient = useQueryClient();
  const { logout } = useAuthStore();
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);
  const [presentAlert] = useIonAlert();
  const { setKnownPosterIds } = useJudgeStore();

  const { data: me, isLoading: meLoading } = useQuery({
    queryKey: ['judge-me'],
    queryFn: judgeApi.getMe,
  });

  const { data: posters, isLoading: postersLoading } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!posters || !me) return;
    const currentIds = new Set(posters.map((p) => p.id));
    const { knownPosterIds: known, knownPosterUserId } = useJudgeStore.getState();
    // First load or different user: initialize without alerting
    if (known === null || knownPosterUserId !== me.id) {
      setKnownPosterIds(currentIds, me.id);
      return;
    }
    const newPosters = posters.filter((p) => !known.has(p.id));
    setKnownPosterIds(currentIds, me.id);
    if (newPosters.length > 0) {
      const names = newPosters.map((p) => p.title ?? `Poster #${p.id}`).join('\n');
      presentAlert({
        header: 'New Assignment',
        message: `You have been assigned ${newPosters.length} new poster(s):\n${names}`,
        buttons: [{ text: 'Got it', role: 'confirm' }],
      });
    }
  }, [posters, me, presentAlert, setKnownPosterIds]);

  const seenMessageIds = useRef<Set<number>>(new Set());
  const { data: unreadMessages } = useQuery({
    queryKey: ['judge-messages-unread'],
    queryFn: judgeApi.getUnreadMessages,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (!unreadMessages?.length) return;
    const unseen = unreadMessages.filter((m: JudgeMessage) => !seenMessageIds.current.has(m.receipt_id));
    if (unseen.length === 0) return;
    unseen.forEach((m: JudgeMessage) => seenMessageIds.current.add(m.receipt_id));
    // Show one at a time — chain alerts for multiple messages
    const showNext = (msgs: JudgeMessage[]) => {
      if (msgs.length === 0) return;
      const [first, ...rest] = msgs;
      presentAlert({
        header: `📢 ${first.title}`,
        message: first.content,
        backdropDismiss: false,
        buttons: [{
          text: 'Got it',
          role: 'confirm',
          handler: () => {
            judgeApi.ackMessage(first.receipt_id).catch(() => {});
            showNext(rest);
          },
        }],
      });
    };
    showNext(unseen);
  }, [unreadMessages, presentAlert]);

  const { data: tasksSummary, isLoading: tasksLoading } = useQuery({
    queryKey: ['judge-tasks-summary'],
    queryFn: judgeApi.getTasksSummary,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  const checkedIn = me?.is_available_for_event ?? false;
  const pendingCount = tasksSummary?.pending?.length ?? 0;

  /** Not submitted yet vs submitted at least once (same rules as /tasks/summary `pending`). */
  const posterGroups = useMemo(() => {
    const empty = { notEvaluated: [] as Poster[], evaluatedAtLeastOnce: [] as Poster[] };
    if (!posters?.length || !tasksSummary) return empty;
    const pendingIds = new Set(tasksSummary.pending.map((p) => p.poster_id));
    return {
      notEvaluated: posters.filter((p) => pendingIds.has(p.id)),
      evaluatedAtLeastOnce: posters.filter((p) => !pendingIds.has(p.id)),
    };
  }, [posters, tasksSummary]);

  const handleLogout = () => {
    presentAlert({
      header: 'Sign out?',
      message: 'You will need to scan the QR code again to log back in.',
      buttons: [
        { text: 'Cancel', role: 'cancel', cssClass: 'alert-button-primary' },
        { text: 'Sign out', role: 'destructive', cssClass: 'alert-button-secondary', handler: () => { logout(); queryClient.clear(); history.push('/login?role=judge'); } },
      ],
    });
  };

  const handleCheckin = async () => {
    setCheckingIn(true);
    setCheckinError(null);
    try {
      await judgeApi.checkin();
      await queryClient.invalidateQueries({ queryKey: ['judge-me'] });
    } catch (err: unknown) {
      const message = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail
        : 'Check-in failed';
      setCheckinError(String(message));
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <IonTitle>
            {me?.account_number != null ? `Hello, Judge${String(me.account_number).padStart(2, '0')}` : 'My Assigned Posters'}
          </IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {!meLoading && !checkedIn && (
          <IonCard color="primary" className="ion-margin-bottom">
            <IonCardHeader>
              <IonCardTitle>Event Check-in</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <p className="ion-margin-bottom">
                Please check in to confirm your attendance. Only checked-in judges will be assigned posters.
              </p>
              {checkinError && (
                <p className="ion-text-color-danger ion-margin-bottom">{checkinError}</p>
              )}
              <IonButton expand="block" onClick={handleCheckin} disabled={checkingIn}>
                {checkingIn ? 'Checking in...' : 'Check in'}
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}
        {checkedIn && (
          <IonCard color="success" className="ion-margin-bottom">
            <IonCardContent>
              <p className="ion-no-margin">You are checked in. You will see your assigned posters below once the organizer has run the assignment.</p>
            </IonCardContent>
          </IonCard>
        )}
        {pendingCount > 0 && (
          <IonCard color="warning" className="ion-margin-bottom">
            <IonCardContent>
              <p className="ion-no-margin">
                {pendingCount} poster{pendingCount === 1 ? '' : 's'} not yet submitted
              </p>
            </IonCardContent>
          </IonCard>
        )}
        {meLoading || postersLoading || tasksLoading ? (
          <p>Loading...</p>
        ) : (
          <div className="space-y-4">
            {posters?.length === 0 && (
              <IonCard>
                <IonCardContent>
                  <p style={{ textAlign: 'center', color: '#888' }}>
                    No posters assigned yet. Please wait for the organizer to run the assignment.
                  </p>
                </IonCardContent>
              </IonCard>
            )}
            {posterGroups.notEvaluated.length > 0 && (
              <>
                <h2
                  className="ion-no-margin ion-margin-bottom rounded-lg px-3 py-2 text-lg font-semibold text-white"
                  style={{ background: 'var(--hci-button-red)' }}
                >
                  Unsubmitted Posters
                </h2>
                {posterGroups.notEvaluated.map((poster) => (
                  <IonCard key={poster.id}>
                    <IonCardHeader>
                      <IonCardTitle className="hci-poster-title">{poster.title}</IonCardTitle>
                    </IonCardHeader>
                    <IonCardContent>
                      <p><strong style={{ color: 'var(--hci-button-red)', fontSize: '1.05em' }}>Poster ID: {poster.id}</strong></p>
                      <p><strong>Category:</strong> {poster.category}</p>
                      <p><strong>Award:</strong> {poster.leaderboard_track === 'discovery_seeds' ? 'Discovery & Seeds of Innovation' : 'Research'}</p>
                      <div className="flex flex-col gap-2 ion-margin-top">
                        <IonButton
                          expand="block"
                          size="small"
                          onClick={() => history.push(`/judge/evaluation/${poster.id}`)}
                        >
                          Score
                        </IonButton>
                      </div>
                    </IonCardContent>
                  </IonCard>
                ))}
              </>
            )}
            {posterGroups.evaluatedAtLeastOnce.length > 0 && (
              <>
                <h2
                  className="ion-no-margin ion-margin-bottom rounded-lg px-3 py-2 text-lg font-semibold text-white"
                  style={{ background: 'var(--hci-button-red)' }}
                >
                  Submitted Posters
                </h2>
                {posterGroups.evaluatedAtLeastOnce.map((poster) => (
                  <IonCard key={poster.id}>
                    <IonCardHeader>
                      <IonCardTitle className="hci-poster-title">{poster.title}</IonCardTitle>
                    </IonCardHeader>
                    <IonCardContent>
                      <p><strong style={{ color: 'var(--hci-button-red)', fontSize: '1.05em' }}>Poster ID: {poster.id}</strong></p>
                      <p><strong>Category:</strong> {poster.category}</p>
                      <p><strong>Award:</strong> {poster.leaderboard_track === 'discovery_seeds' ? 'Discovery & Seeds of Innovation' : 'Research'}</p>
                      <div className="flex flex-col gap-2 ion-margin-top">
                        <IonButton
                          expand="block"
                          size="small"
                          color="success"
                          onClick={() => history.push(`/judge/evaluation/${poster.id}`)}
                        >
                          ✓ UPDATE DISCOVERY
                        </IonButton>
                        {poster.bpc_submitted ? (
                          <IonButton
                            expand="block"
                            size="small"
                            color="success"
                            onClick={() => history.push(`/judge/bpc-evaluation/${poster.id}`)}
                          >
                            ✓ UPDATE BPC AWARD
                          </IonButton>
                        ) : (
                          <IonButton
                            expand="block"
                            size="small"
                            color="warning"
                            onClick={() => history.push(`/judge/bpc-evaluation/${poster.id}`)}
                          >
                            BPC AWARD — Not Scored
                          </IonButton>
                        )}
                      </div>
                    </IonCardContent>
                  </IonCard>
                ))}
              </>
            )}
          </div>
        )}
        <div className="ion-padding-top ion-margin-top" style={{ textAlign: 'center' }}>
          <IonButton fill="clear" color="medium" size="small" onClick={handleLogout}>
            Sign out
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  );
};

