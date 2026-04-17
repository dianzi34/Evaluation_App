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
import { organizerApi, type LeaderboardTrackParam, type BpcLeaderboardEntry, type LeaderboardEntry, type JudgeScoreDetail, type BpcJudgeScoreDetail } from '../../api/organizer';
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


type ActiveTab = 'research' | 'discovery_seeds' | 'bpc';

export const OrganizerLeaderboard: React.FC = () => {
  const history = useHistory();
  const [activeTab, setActiveTab] = useState<ActiveTab>('research');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [expandedPosterId, setExpandedPosterId] = useState<number | null>(null);

  const trackFilter: LeaderboardTrackParam | null =
    activeTab === 'bpc' ? null : activeTab;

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
    queryFn: () => organizerApi.getLeaderboard(trackFilter!, categoryFilter || undefined),
    enabled: leaderboardUnlocked === true && trackFilter !== null,
    retry: false,
  });

  const {
    data: bpcLeaderboard,
    isLoading: bpcLoading,
    isError: bpcError,
    error: bpcErr,
  } = useQuery({
    queryKey: ['bpc-leaderboard', categoryFilter],
    queryFn: () => organizerApi.getBpcLeaderboard(categoryFilter || undefined),
    enabled: leaderboardUnlocked === true && activeTab === 'bpc',
    retry: false,
  });

  const isBpc = activeTab === 'bpc';
  const activeLeaderboard: (typeof leaderboard | BpcLeaderboardEntry[]) = isBpc ? bpcLeaderboard : leaderboard;
  const activeLoading = isBpc ? bpcLoading : leaderboardLoading;
  const activeError = isBpc ? bpcError : leaderboardError;
  const activeErr = isBpc ? bpcErr : leaderboardErr;

  const loading = evalWindowLoading || (leaderboardUnlocked && activeLoading);

  const errorDetail =
    activeError && isAxiosError(activeErr)
      ? (activeErr.response?.data as { detail?: string } | undefined)?.detail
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
              <IonButton expand="block" onClick={() => history.push('/organizer/monitor')}>
                Go to Monitor (close scoring window)
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}

        {leaderboardUnlocked && (
          <>
            <div className="flex gap-2 ion-margin-bottom ion-margin-top" style={{ overflowX: 'auto' }}>
              {([
                { key: 'research', label: 'Research' },
                { key: 'discovery_seeds', label: 'Discovery & Seeds' },
                { key: 'bpc', label: 'BPC Award' },
              ] as { key: ActiveTab; label: string }[]).map((t) => (
                <IonButton
                  key={t.key}
                  size="small"
                  fill={activeTab === t.key ? 'solid' : 'outline'}
                  onClick={() => setActiveTab(t.key)}
                >
                  {t.label}
                </IonButton>
              ))}
            </div>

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
        ) : activeError ? (
          <IonCard>
            <IonCardContent>
              <IonText color="danger" className="ion-text-center">
                <p>{errorDetail || 'Could not load leaderboard.'}</p>
              </IonText>
            </IonCardContent>
          </IonCard>
        ) : leaderboardUnlocked && activeLeaderboard && activeLeaderboard.length > 0 ? (
          <IonList>
            {activeLeaderboard.map((entry) => {
              const isExpanded = expandedPosterId === entry.poster_id;
              const judgeScores: JudgeScoreDetail[] = isBpc ? [] : ((entry as LeaderboardEntry).judge_scores ?? []);
              const bpcJudgeScores: BpcJudgeScoreDetail[] = isBpc ? ((entry as BpcLeaderboardEntry).judge_scores ?? []) : [];
              const anyScores = isBpc ? bpcJudgeScores.length > 0 : judgeScores.length > 0;
              return (
                <IonCard key={entry.poster_id}>
                  <IonCardHeader>
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className="shrink-0 text-5xl font-bold leading-none"
                        style={{ color: 'var(--hci-button-red)' }}
                      >
                        {getRankIcon(entry.rank)}
                      </span>
                      <IonCardTitle className="hci-poster-title">{entry.title}</IonCardTitle>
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
                    <p><strong>Poster ID:</strong> {entry.poster_id}</p>
                    <p><strong>Category:</strong> {entry.category}</p>
                    <p><strong>Student:</strong> {entry.student_name}</p>
                    <p className="text-sm text-gray-600 mt-2">
                      <strong>Evaluations:</strong> {entry.evaluation_count} submitted
                    </p>
                    {anyScores && (
                      <div className="mt-2">
                        <IonButton
                          size="small"
                          fill="outline"
                          onClick={() => setExpandedPosterId(isExpanded ? null : entry.poster_id)}
                        >
                          {isExpanded ? 'Hide Details' : 'Details'}
                        </IonButton>
                        {isExpanded && (
                          <div className="mt-2 overflow-x-auto">
                            {isBpc ? (
                              <table className="w-full text-sm border-collapse">
                                <thead>
                                  <tr className="text-left text-gray-500">
                                    <th className="py-1 pr-3">Judge</th>
                                    <th className="py-1 pr-3">C1</th>
                                    <th className="py-1 pr-3">C2</th>
                                    <th className="py-1 pr-3">C3</th>
                                    <th className="py-1 pr-3">C4</th>
                                    <th className="py-1">Score</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {bpcJudgeScores.map((js, idx) => (
                                    <tr key={idx} className="border-t border-gray-100">
                                      <td className="py-1 pr-3">{js.judge_label}</td>
                                      <td className="py-1 pr-3">{js.criteria1}</td>
                                      <td className="py-1 pr-3">{js.criteria2}</td>
                                      <td className="py-1 pr-3">{js.criteria3}</td>
                                      <td className="py-1 pr-3">{js.criteria4}</td>
                                      <td className="py-1 font-semibold">{js.weighted_score.toFixed(2)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            ) : (
                              <table className="w-full text-sm border-collapse">
                                <thead>
                                  <tr className="text-left text-gray-500">
                                    <th className="py-1 pr-3">Judge</th>
                                    <th className="py-1 pr-3">C1</th>
                                    <th className="py-1 pr-3">C2</th>
                                    <th className="py-1 pr-3">C3</th>
                                    <th className="py-1">Score</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {judgeScores.map((js, idx) => (
                                    <tr key={idx} className="border-t border-gray-100">
                                      <td className="py-1 pr-3">{js.judge_label}</td>
                                      <td className="py-1 pr-3">{js.criteria1}</td>
                                      <td className="py-1 pr-3">{js.criteria2 ?? '—'}</td>
                                      <td className="py-1 pr-3">{js.criteria3}</td>
                                      <td className="py-1 font-semibold">{js.weighted_score.toFixed(2)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </IonCardContent>
                </IonCard>
              );
            })}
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
