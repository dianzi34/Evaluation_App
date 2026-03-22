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
import { judgeApi } from '../../api/judge';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const JudgeReview: React.FC = () => {
  const { posterId } = useParams<{ posterId: string }>();
  const history = useHistory();

  const { data: evaluation, isLoading } = useQuery({
    queryKey: ['evaluation', posterId],
    queryFn: () => judgeApi.getEvaluation(Number(posterId)),
  });

  const { data: assignedPosters } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
  });

  const poster = assignedPosters?.find((p) => p.id === Number(posterId));

  if (isLoading) {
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

  if (!evaluation) {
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
          <p>Evaluation not found</p>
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
        {poster && (
          <div className="ion-margin-bottom">
            <p className="ion-no-margin text-sm" style={{ opacity: 0.8 }}>
              <strong>Category:</strong> {poster.category}
            </p>
            <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
              <strong>Student:</strong> {poster.student_name}
            </p>
          </div>
        )}
        {assignedPosters && !poster && (
          <p className="ion-margin-bottom text-sm" style={{ color: 'var(--ion-color-warning)' }}>
            This poster is not in your assigned list.
          </p>
        )}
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
            <IonItem>
              <IonLabel>
                <h2>Criteria 2 Execution &amp; Rigor</h2>
                <p>{evaluation.criteria2}/5</p>
              </IonLabel>
            </IonItem>
            <IonItem>
              <IonLabel>
                <h2>Criteria 3 Presentation &amp; Collaboration</h2>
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
        <IonButton expand="block" onClick={() => history.push('/judge/dashboard')}>
          Back to Dashboard
        </IonButton>
      </IonContent>
    </IonPage>
  );
};

