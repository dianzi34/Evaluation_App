import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { useHistory, useParams } from 'react-router-dom';
import { judgeApi, type LeaderboardTrack } from '../../api/judge';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const JudgeReview: React.FC = () => {
  const { posterId } = useParams<{ posterId: string }>();
  const history = useHistory();

  const {
    data: evalDetail,
    isLoading: evalLoading,
    isError: evalError,
  } = useQuery({
    queryKey: ['evaluation', posterId],
    queryFn: () => judgeApi.getEvaluation(Number(posterId)),
    retry: false,
  });

  const { data: assignedPosters } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
  });

  const poster = assignedPosters?.find((p) => p.id === Number(posterId));
  const evaluation = evalDetail?.evaluation ?? null;
  const awardTrack: LeaderboardTrack =
    evalDetail?.poster_leaderboard_track ?? poster?.leaderboard_track ?? 'research';

  if (evalLoading) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonButtons slot="start">
              <IonBackButton defaultHref="/judge/dashboard" />
            </IonButtons>
            <IonTitle>Loading…</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">Loading…</IonContent>
      </IonPage>
    );
  }

  if (evalError || !evaluation) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonButtons slot="start">
              <IonBackButton defaultHref="/judge/dashboard" />
            </IonButtons>
            <IonTitle>Review</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <p className="ion-margin-bottom">
            {evalError
              ? 'Could not load this evaluation. Open the poster from your dashboard if you are assigned to it.'
              : 'Evaluation not found'}
          </p>
          <IonButton onClick={() => history.push('/judge/dashboard')}>Back to Dashboard</IonButton>
        </IonContent>
      </IonPage>
    );
  }

  const posterHeadline =
    poster?.title ?? (assignedPosters ? `Poster #${posterId}` : 'Review Evaluation');

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/judge/dashboard" text="Back" />
          </IonButtons>
          <IonTitle className="ion-text-wrap">{posterHeadline}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="ion-margin-bottom">
          {poster ? (
            <>
              <p className="ion-no-margin text-sm" style={{ opacity: 0.8 }}>
                <strong>Category:</strong> {poster.category}
              </p>
              <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
                <strong>Student:</strong> {poster.student_name}
              </p>
            </>
          ) : (
            assignedPosters && (
              <p className="ion-no-margin text-sm" style={{ opacity: 0.8 }}>
                <strong>Poster:</strong> #{posterId}
              </p>
            )
          )}
          <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
            <strong>Award:</strong>{' '}
            {awardTrack === 'research' ? 'Research' : 'Discovery & Seeds of Innovation'}
          </p>
        </div>
        <IonCard>
          <IonCardHeader>
            <IonCardTitle>Submitted Evaluation</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonItem>
              <IonLabel>
                <h2>Criteria 1 Significance &amp; Innovation</h2>
                <p>{evaluation.criteria1}/5</p>
              </IonLabel>
            </IonItem>
            {evaluation.criteria2 != null && (
              <IonItem>
                <IonLabel>
                  <h2>Criteria 2 Execution &amp; Rigor</h2>
                  <p>{evaluation.criteria2}/5</p>
                </IonLabel>
              </IonItem>
            )}
            <IonItem>
              <IonLabel>
                <h2>
                  {awardTrack === 'research'
                    ? 'Criteria 3 Presentation & Collaboration'
                    : 'Criteria 2 Presentation & Collaboration'}
                </h2>
                <p>{evaluation.criteria3}/5</p>
              </IonLabel>
            </IonItem>
            {evaluation.comments && (
              <IonItem>
                <IonLabel>
                  <h2>Comments</h2>
                  <p>{evaluation.comments}</p>
                </IonLabel>
              </IonItem>
            )}
            <IonItem>
              <IonLabel>
                <h2>Submitted At</h2>
                <p>{new Date(evaluation.submitted_at!).toLocaleString()}</p>
              </IonLabel>
            </IonItem>
          </IonCardContent>
        </IonCard>
        <IonButton expand="block" onClick={() => history.push(`/judge/evaluation/${posterId}`)}>
          Edit evaluation
        </IonButton>
        <IonButton expand="block" fill="outline" className="ion-margin-top" onClick={() => history.push('/judge/dashboard')}>
          Back to Dashboard
        </IonButton>
      </IonContent>
    </IonPage>
  );
};

