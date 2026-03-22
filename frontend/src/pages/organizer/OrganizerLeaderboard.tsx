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
import { organizerApi } from '../../api/organizer';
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

export const OrganizerLeaderboard: React.FC = () => {
  const [categoryFilter, setCategoryFilter] = useState<string>('');

  // Fetch leaderboard with category filter
  const { data: leaderboard, isLoading } = useQuery({
    queryKey: ['leaderboard', categoryFilter],
    queryFn: () => organizerApi.getLeaderboard(categoryFilter || undefined),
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
        {/* Category Filter */}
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
                    <IonBadge color="primary">{entry.overall_score.toFixed(2)}</IonBadge>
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
