import {
  IonBadge,
  IonButton,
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
  IonText,
} from '@ionic/react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import { useHistory } from 'react-router-dom';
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
  { value: 'research', label: 'Research' },
  { value: 'discovery_seeds', label: 'Discovery & Seeds' },
];

export const OrganizerLeaderboard: React.FC = () => {
  const history = useHistory();
  const [trackFilter, setTrackFilter] = useState<LeaderboardTrackParam>('research');
  const [categoryFilter, setCategoryFilter] = useState<string>('');

  const { data: evalWindow, isLoading: evalWindowLoading } = useQuery({
    queryKey: ['evaluationWindow'],
    queryFn: organizerApi.getEvaluationWindow,
  });

  const scoringOpen = evalWindow?.evaluation_open === true;
  const leaderboardUnlocked = evalWindow && !evalWindow.evaluation_open;

  const {
    data: leaderboard,
    isLoading: leaderboardLoading,
    isError: leaderboardError,
    error: leaderboardErr,
  } = useQuery({
    queryKey: ['leaderboard', trackFilter, categoryFilter],
    queryFn: () => organizerApi.getLeaderboard(trackFilter, categoryFilter || undefined),
    enabled: leaderboardUnlocked === true,
    retry: false,
  });

  const loading = evalWindowLoading || (leaderboardUnlocked && leaderboardLoading);

  const errorDetail =
    leaderboardError && isAxiosError(leaderboardErr)
      ? (leaderboardErr.response?.data as { detail?: string } | undefined)?.detail
      : undefined;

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
        {scoringOpen && (
          <IonCard className="ion-margin-bottom">
            <IonCardContent>
              <p className="ion-margin-bottom">
                The official leaderboard is published after the scoring window is closed—when judging is finished
                and you are ready for final review.
              </p>
              <IonButton expand="block" onClick={() => history.push('/organizer/assignments')}>
                Go to Assignments (close scoring window)
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}

        {leaderboardUnlocked && (
          <>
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
          </>
        )}

        {/* Leaderboard List */}
        {loading ? (
          <p>Loading...</p>
        ) : leaderboardError ? (
          <IonCard>
            <IonCardContent>
              <IonText color="danger" className="ion-text-center">
                <p>{errorDetail || 'Could not load leaderboard.'}</p>
              </IonText>
            </IonCardContent>
          </IonCard>
        ) : leaderboardUnlocked && leaderboard && leaderboard.length > 0 ? (
          <IonList>
            {leaderboard.map((entry) => (
              <IonCard key={entry.poster_id}>
                <IonCardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className="shrink-0 text-5xl font-bold leading-none"
                        style={{ color: 'var(--hci-button-red)' }}
                      >
                        {getRankIcon(entry.rank)}
                      </span>
                      <IonCardTitle className="hci-poster-title">{entry.title}</IonCardTitle>
                    </div>
                    {!entry.is_eligible && (
                      <IonBadge color="medium" className="shrink-0">
                        Not eligible
                      </IonBadge>
                    )}
                  </div>
                  <div
                    className="mt-4 flex items-baseline justify-between gap-3 rounded-lg border-2 border-solid px-4 py-3 text-white"
                    style={{
                      borderColor: 'var(--hci-button-red)',
                      background: 'var(--hci-button-red)',
                    }}
                  >
                    <span className="shrink-0 text-left text-xs font-semibold uppercase tracking-wider text-white/90">
                      Final score
                    </span>
                    <span
                      className="text-4xl font-bold tabular-nums leading-none tracking-tight text-white"
                      aria-label={`Final score ${entry.overall_score.toFixed(2)}`}
                    >
                      {entry.overall_score.toFixed(2)}
                    </span>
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
                    <strong>Evaluations:</strong> {entry.external_evaluation_count} External,{' '}
                    {entry.student_evaluation_count} Student
                    {entry.evaluation_count !==
                      entry.external_evaluation_count + entry.student_evaluation_count && (
                      <> · {entry.evaluation_count} submitted total</>
                    )}
                  </p>
                </IonCardContent>
              </IonCard>
            ))}
          </IonList>
        ) : leaderboardUnlocked ? (
          <IonCard>
            <IonCardContent>
              <p className="text-center text-gray-500">No leaderboard data available</p>
            </IonCardContent>
          </IonCard>
        ) : null}
      </IonContent>
    </IonPage>
  );
};
