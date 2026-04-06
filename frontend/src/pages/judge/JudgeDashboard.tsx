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
} from '@ionic/react';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useHistory } from 'react-router-dom';
import { judgeApi } from '../../api/judge';
import { useAuthStore } from '../../store/authStore';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const JudgeDashboard: React.FC = () => {
  const history = useHistory();
  const queryClient = useQueryClient();
  const { logout } = useAuthStore();
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkinError, setCheckinError] = useState<string | null>(null);

  const { data: me, isLoading: meLoading } = useQuery({
    queryKey: ['judge-me'],
    queryFn: judgeApi.getMe,
  });

  const { data: posters, isLoading: postersLoading } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
  });

  const { data: tasksSummary } = useQuery({
    queryKey: ['judge-tasks-summary'],
    queryFn: judgeApi.getTasksSummary,
  });

  const checkedIn = me?.is_available_for_event ?? false;
  const pendingCount = tasksSummary?.pending?.length ?? 0;

  const handleLogout = () => {
    logout();
    history.push('/login');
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
          <IonTitle>My Assigned Posters</IonTitle>
          <IonButton slot="end" onClick={handleLogout}>
            Logout
          </IonButton>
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
            <IonCardHeader>
              <IonCardTitle>Pending tasks</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <p>{pendingCount} poster(s) not yet submitted:</p>
              <ul className="ion-margin-top">
                {tasksSummary!.pending.map((p) => (
                  <li key={p.poster_id}>{p.title} ({p.category})</li>
                ))}
              </ul>
            </IonCardContent>
          </IonCard>
        )}
        {(meLoading || postersLoading) ? (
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
            {posters?.map((poster) => (
              <IonCard key={poster.id}>
                <IonCardHeader>
                  <IonCardTitle className="hci-poster-title">{poster.title}</IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  <p>Poster ID: {poster.id}</p>
                  <p>Category: {poster.category}</p>
                  <p>Student Name: {poster.student_name}</p>
                  <IonButton
                    expand="block"
                    onClick={() => history.push(`/judge/evaluation/${poster.id}`)}
                  >
                    Evaluate
                  </IonButton>
                </IonCardContent>
              </IonCard>
            ))}
          </div>
        )}
      </IonContent>
    </IonPage>
  );
};

