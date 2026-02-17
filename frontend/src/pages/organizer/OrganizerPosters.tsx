import {
  IonButton,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useState } from 'react';

export const OrganizerPosters: React.FC = () => {
  const [posters, setPosters] = useState<any[]>([]);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Manage Posters</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonButton expand="block">Upload CSV</IonButton>
        <IonButton expand="block">Add New Poster</IonButton>
        {/* TODO: Implement poster list and management */}
      </IonContent>
    </IonPage>
  );
};

