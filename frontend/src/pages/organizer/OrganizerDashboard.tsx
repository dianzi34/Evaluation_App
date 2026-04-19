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
import { useHistory } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const OrganizerDashboard: React.FC = () => {
  const history = useHistory();
  const { logout } = useAuthStore();
  const [presentAlert] = useIonAlert();

  const handleLogout = () => {
    presentAlert({
      header: 'Sign out?',
      message: 'You will be redirected to the login page.',
      buttons: [
        { text: 'Cancel', role: 'cancel', cssClass: 'alert-button-primary' },
        { text: 'Sign out', role: 'destructive', cssClass: 'alert-button-secondary', handler: () => { logout(); history.push('/login'); } },
      ],
    });
  };

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <BackButton to="/login" />
          <IonTitle>Organizer Dashboard</IonTitle>
          <IonButton slot="end" onClick={handleLogout}>
            Logout
          </IonButton>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="space-y-4">
          <IonCard>
            <IonCardHeader>
              <IonCardTitle>Posters</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <IonButton expand="block" onClick={() => history.push('/organizer/posters')}>
                Manage Posters
              </IonButton>
            </IonCardContent>
          </IonCard>

          <IonCard>
            <IonCardHeader>
              <IonCardTitle>Judges</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <p style={{ fontSize: 13, color: 'var(--ion-color-medium, #666)', marginTop: 0, lineHeight: 1.45 }}>
                Add / edit / CSV import, and <strong>Mark left → gap pool</strong> when someone drops out (same page).
              </p>
              <IonButton expand="block" onClick={() => history.push('/organizer/judges')}>
                Manage Judges
              </IonButton>
            </IonCardContent>
          </IonCard>

          <IonCard>
            <IonCardHeader>
              <IonCardTitle>Progress</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <p style={{ fontSize: 13, color: 'var(--ion-color-medium, #666)', marginTop: 0, lineHeight: 1.45 }}>
                Live coverage, session clock, and <strong>close scoring window</strong> when judging ends.
              </p>
              <IonButton expand="block" onClick={() => history.push('/organizer/monitor')}>
                Live Monitor (real)
              </IonButton>
              <IonButton expand="block" className="ion-margin-top" fill="outline" onClick={() => history.push('/organizer/coverage')}>
                Assignment dashboard (mock)
              </IonButton>
            </IonCardContent>
          </IonCard>
        </div>
      </IonContent>
    </IonPage>
  );
};

