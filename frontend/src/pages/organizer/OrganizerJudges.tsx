import {
  IonButton,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';

export const OrganizerJudges: React.FC = () => {
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Manage Judges</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonButton expand="block">Upload CSV</IonButton>
        <IonButton expand="block">Add New Judge</IonButton>
        {/* TODO: Implement judge list and management */}
      </IonContent>
    </IonPage>
  );
};

