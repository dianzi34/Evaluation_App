import {
  IonButton,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';

export const OrganizerAssignments: React.FC = () => {
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Manage Assignments</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonButton expand="block">Generate Assignments</IonButton>
        <IonButton expand="block">View Assignment Preview</IonButton>
        {/* TODO: Implement assignment management */}
      </IonContent>
    </IonPage>
  );
};

