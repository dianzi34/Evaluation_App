import type { FC } from 'react';
import {
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { PosterFairSimulator } from '../../components/coverage/PosterFairSimulator';
import { fetchOrganizerCoverage } from '../../api/coverage';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const OrganizerCoverage: FC = () => {
  const { data } = useQuery({
    queryKey: ['organizer', 'coverage'],
    queryFn: fetchOrganizerCoverage,
    refetchInterval: 15_000,
  });

  return (
    <IonPage className="hci-organizer-coverage-wrap">
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <BackButton to="/organizer/dashboard" />
          <IonTitle>Assignment dashboard</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <PosterFairSimulator backendPosterCount={data?.summary?.total_posters} />
      </IonContent>
    </IonPage>
  );
};
