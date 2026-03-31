import {
  IonBadge,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { organizerApi, type LeaderboardTrackParam } from '../../api/organizer';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

const CATEGORIES = [
  'AI',
  'Web Development',
  'Mobile App',
  'Data Science',
  'Cybersecurity',
  'Game Development',
  'UX/UI Design',
  'Other',
];

const TRACKS: { value: LeaderboardTrackParam; label: string }[] = [
  { value: 'research', label: 'Research (Type 1)' },
  { value: 'discovery_seeds', label: 'Discovery + Seeds' },
];

export const OrganizerLeaderboard: React.FC = () => {
  const [trackFilter, setTrackFilter] = useState<LeaderboardTrackParam>('research');
  const [categoryFilter, setCategoryFilter] = useState<string>('');

  const { data: leaderboard, isLoading } = useQuery({
    queryKey: ['leaderboard', trackFilter, categoryFilter],
    queryFn: () =>
      organizerApi.getLeaderboard(trackFilter, categoryFilter || undefined),
  });

  const getRankIcon = (rank: number) => {
    if (rank === 1) return '🥇';
    if (rank === 2) return '🥈';
    if (rank === 3) return '🥉';
    return `#${rank}`;
  };

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <BackButton to="/organizer/dashboard" />
          <IonTitle>Leaderboard</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <IonItem>
          <IonLabel>Award track</IonLabel>
          <IonSelect
            value={trackFilter}
            onIonChange={(e) => setTrackFilter(e.detail.value as LeaderboardTrackParam)}
          >
            {TRACKS.map((t) => (
              <IonSelectOption key={t.value} value={t.value}>
                {t.label}
              </IonSelectOption>
            ))}
          </IonSelect>
        </IonItem>

        <IonItem>
          <IonLabel>Filter by Category</IonLabel>
          <IonSelect
            value={categoryFilter}
            placeholder="All Categories"
            onIonChange={(e) => setCategoryFilter(e.detail.value)}
          >
            <IonSelectOption value="">All Categories</IonSelectOption>
            {CATEGORIES.map((cat) => (
              <IonSelectOption key={cat} value={cat}>
                {cat}
              </IonSelectOption>
            ))}
          </IonSelect>
        </IonItem>

        {/* Leaderboard List */}
        {isLoading ? (
          <p>Loading leaderboard...</p>
        ) : leaderboard && leaderboard.length > 0 ? (
          <IonList>
            {leaderboard.map((entry) => (
              <IonCard key={entry.poster_id}>
                <IonCardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-bold">{getRankIcon(entry.rank)}</span>
                      <IonCardTitle className="hci-poster-title">{entry.title}</IonCardTitle>
                    </div>
                    <div className="flex items-center gap-2">
                      {!entry.is_eligible && (
                        <IonBadge color="medium">Not eligible</IonBadge>
                      )}
                      <IonBadge color="primary">{entry.overall_score.toFixed(2)}</IonBadge>
                    </div>
                  </div>
                </IonCardHeader>
                <IonCardContent>
                  <p>
                    <strong>Category:</strong> {entry.category}
                  </p>
                  <p>
                    <strong>Student:</strong> {entry.student_name}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-sm text-gray-600">External Avg</p>
                      <p className="font-semibold">{entry.external_avg_score.toFixed(2)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Student Avg</p>
                      <p className="font-semibold">{entry.student_avg_score.toFixed(2)}</p>
                    </div>
                  </div>
                  <p className="text-sm text-gray-600 mt-2">
                    <strong>Evaluations:</strong> {entry.evaluation_count}
                  </p>
                </IonCardContent>
              </IonCard>
            ))}
          </IonList>
        ) : (
          <IonCard>
            <IonCardContent>
              <p className="text-center text-gray-500">No leaderboard data available</p>
            </IonCardContent>
          </IonCard>
        )}
      </IonContent>
    </IonPage>
  );
};
