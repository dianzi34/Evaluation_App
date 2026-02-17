import {
  IonButton,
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

export const JudgeReview: React.FC = () => {
  const { posterId } = useParams<{ posterId: string }>();
  const history = useHistory();

  const { data: evaluation, isLoading } = useQuery({
    queryKey: ['evaluation', posterId],
    queryFn: () => judgeApi.getEvaluation(Number(posterId)),
  });

  if (isLoading) {
    return (
      <IonPage>
        <IonContent>Loading...</IonContent>
      </IonPage>
    );
  }

  if (!evaluation) {
    return (
      <IonPage>
        <IonContent>
          <p>Evaluation not found</p>
          <IonButton onClick={() => history.push('/judge/dashboard')}>Back to Dashboard</IonButton>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Review Evaluation</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonCard>
          <IonCardHeader>
            <IonCardTitle>Submitted Evaluation</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonItem>
              <IonLabel>
                <h2>Criteria 1</h2>
                <p>{evaluation.criteria1}/5</p>
              </IonLabel>
            </IonItem>
            <IonItem>
              <IonLabel>
                <h2>Criteria 2</h2>
                <p>{evaluation.criteria2}/5</p>
              </IonLabel>
            </IonItem>
            <IonItem>
              <IonLabel>
                <h2>Criteria 3</h2>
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

