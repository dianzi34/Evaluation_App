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
import { useQuery } from '@tanstack/react-query';
import { useHistory } from 'react-router-dom';
import { judgeApi } from '../../api/judge';
import { useAuthStore } from '../../store/authStore';

export const JudgeDashboard: React.FC = () => {
  const history = useHistory();
  const { logout } = useAuthStore();

  const { data: posters, isLoading } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
  });

  const handleLogout = () => {
    logout();
    history.push('/login');
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>My Assigned Posters</IonTitle>
          <IonButton slot="end" onClick={handleLogout}>
            Logout
          </IonButton>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {isLoading ? (
          <p>Loading...</p>
        ) : (
          <div className="space-y-4">
            {posters?.map((poster) => (
              <IonCard key={poster.id}>
                <IonCardHeader>
                  <IonCardTitle>{poster.title}</IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  <p>Category: {poster.category}</p>
                  <p>Student: {poster.student_name}</p>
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

