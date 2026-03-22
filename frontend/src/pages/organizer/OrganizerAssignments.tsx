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
  useIonToast,
} from '@ionic/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { organizerApi, Assignment } from '../../api/organizer';
import { BackButton } from '../../components/navigation/BackButton';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

const REQUIRED_EXTERNAL = 3;
const REQUIRED_STUDENT = 2;

type FilterStatus = 'all' | 'complete' | 'incomplete';

interface PosterGroup {
  posterId: number;
  poster: { id: number; title: string; category: string; student_name: string };
  assignments: Assignment[];
  externalCount: number;
  studentCount: number;
  isComplete: boolean;
}

function groupByPoster(assignments: Assignment[]): PosterGroup[] {
  const byPoster = new Map<number, Assignment[]>();
  for (const a of assignments) {
    const id = a.poster_id ?? a.poster?.id;
    if (!byPoster.has(id)) byPoster.set(id, []);
    byPoster.get(id)!.push(a);
  }
  const groups: PosterGroup[] = [];
  byPoster.forEach((list, posterId) => {
    const poster = list[0].poster;
    const externalCount = list.filter((a) => (a.judge?.judge_type ?? '') === 'external').length;
    const studentCount = list.filter((a) => (a.judge?.judge_type ?? '') === 'student').length;
    groups.push({
      posterId,
      poster: { id: poster.id, title: poster.title, category: poster.category, student_name: poster.student_name },
      assignments: list,
      externalCount,
      studentCount,
      isComplete: externalCount >= REQUIRED_EXTERNAL && studentCount >= REQUIRED_STUDENT,
    });
  });
  return groups.sort((a, b) => a.poster.title.localeCompare(b.poster.title));
}

export const OrganizerAssignments: React.FC = () => {
  const [showPreview, setShowPreview] = useState(false);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [present] = useIonToast();
  const queryClient = useQueryClient();

  // Fetch assignments
  const { data: assignments, isLoading: assignmentsLoading, refetch: refetchAssignments } = useQuery({
    queryKey: ['assignments'],
    queryFn: organizerApi.getAssignments,
  });

  // Fetch assignment stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['assignment-stats'],
    queryFn: organizerApi.getAssignmentStats,
  });

  // Scoring window (evaluation_open)
  const { data: evalWindow } = useQuery({
    queryKey: ['evaluation-window'],
    queryFn: organizerApi.getEvaluationWindow,
  });
  const updateEvalWindowMutation = useMutation({
    mutationFn: (evaluation_open: boolean) => organizerApi.updateEvaluationWindow(evaluation_open),
    onSuccess: (data) => {
      queryClient.setQueryData(['evaluation-window'], data);
      present({
        message: data.evaluation_open ? 'Scoring window opened.' : 'Scoring window closed.',
        duration: 2000,
        color: 'success',
      });
    },
    onError: (error: any) => {
      present({
        message: error.response?.data?.detail || 'Failed to update',
        duration: 3000,
        color: 'danger',
      });
    },
  });

  // Generate assignments mutation (backend returns { generated, message }; we refetch list for preview)
  const generateMutation = useMutation({
    mutationFn: organizerApi.generateAssignments,
    onSuccess: async (data) => {
      await refetchAssignments();
      setShowPreview(true);
      present({ message: data.message || `Generated ${data.generated} assignments`, duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to generate assignments', duration: 3000, color: 'danger' });
    },
  });

  // Confirm assignments mutation
  const confirmMutation = useMutation({
    mutationFn: organizerApi.confirmAssignments,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: ['assignment-stats'] });
      setShowPreview(false);
      present({ message: 'Assignments confirmed successfully', duration: 2000, color: 'success' });
    },
    onError: (error: any) => {
      present({ message: error.response?.data?.detail || 'Failed to confirm assignments', duration: 3000, color: 'danger' });
    },
  });

  const handleGenerate = () => {
    if (window.confirm('This will generate new assignments. Continue?')) {
      generateMutation.mutate();
    }
  };

  const handleConfirm = () => {
    if (window.confirm('Confirm these assignments? This will make them active.')) {
      confirmMutation.mutate();
    }
  };

  const handleCancelPreview = () => {
    setShowPreview(false);
  };

  const displayAssignments = assignments || [];

  // Group by poster and apply filter
  const posterGroups = useMemo(() => {
    const groups = groupByPoster(displayAssignments);
    if (statusFilter === 'complete') return groups.filter((g) => g.isComplete);
    if (statusFilter === 'incomplete') return groups.filter((g) => !g.isComplete);
    return groups;
  }, [displayAssignments, statusFilter]);

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <BackButton to="/organizer/dashboard" />
          <IonTitle>Manage Assignments</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        {/* Scoring window */}
        {evalWindow && (
          <IonCard className="ion-margin-bottom">
            <IonCardHeader>
              <IonCardTitle>Scoring Window</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <p>
                Status: {evalWindow.evaluation_open ? 'Open (judges can submit/save)' : 'Closed (no submissions)'}
              </p>
              <IonButton
                color={evalWindow.evaluation_open ? 'warning' : 'success'}
                onClick={() => updateEvalWindowMutation.mutate(!evalWindow.evaluation_open)}
                disabled={updateEvalWindowMutation.isPending}
              >
                {evalWindow.evaluation_open ? 'Close scoring window' : 'Open scoring window'}
              </IonButton>
            </IonCardContent>
          </IonCard>
        )}
        {/* Stats Card */}
        {stats && (
          <IonCard>
            <IonCardHeader>
              <IonCardTitle>Assignment Statistics</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <p>
                <strong>Total Posters:</strong> {stats.total_posters}
              </p>
              <p>
                <strong>Total Judges:</strong> {stats.total_judges}
              </p>
              <p>
                <strong>Assignments Made:</strong> {stats.assignments_made}
              </p>
              <p>
                <strong>Target per Poster:</strong> {REQUIRED_EXTERNAL} external, {REQUIRED_STUDENT} student
              </p>
              <p>
                <strong>Avg Judges per Poster:</strong> {stats.avg_judges_per_poster}
              </p>
              <p>
                <strong>Avg Posters per Judge:</strong> {stats.avg_posters_per_judge}
              </p>
            </IonCardContent>
          </IonCard>
        )}

        {/* Action Buttons */}
        <div className="flex gap-2 mb-4">
          <IonButton expand="block" onClick={handleGenerate} disabled={generateMutation.isPending}>
            {generateMutation.isPending ? 'Generating...' : 'Generate Assignments'}
          </IonButton>
          {showPreview && (
            <>
              <IonButton expand="block" color="success" onClick={handleConfirm} disabled={confirmMutation.isPending}>
                {confirmMutation.isPending ? 'Confirming...' : 'Confirm Assignments'}
              </IonButton>
              <IonButton expand="block" color="medium" onClick={handleCancelPreview}>
                Cancel
              </IonButton>
            </>
          )}
        </div>

        {/* Preview/Current Assignments */}
        {showPreview && (
          <IonCard color="warning">
            <IonCardHeader>
              <IonCardTitle>Preview - New Assignments</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <p className="text-sm">Review the assignments below. Click "Confirm" to make them active.</p>
            </IonCardContent>
          </IonCard>
        )}

        {/* Filter: All | Complete | Incomplete */}
        {displayAssignments.length > 0 && (
          <IonItem className="mb-3">
            <IonLabel>Show</IonLabel>
            <IonSelect
              value={statusFilter}
              onIonChange={(e) => setStatusFilter(e.detail.value as FilterStatus)}
              interface="popover"
            >
              <IonSelectOption value="all">All posters</IonSelectOption>
              <IonSelectOption value="complete">Complete (3 external + 2 student)</IonSelectOption>
              <IonSelectOption value="incomplete">Incomplete</IonSelectOption>
            </IonSelect>
          </IonItem>
        )}

        {/* Assignments by Poster (one section per poster) */}
        {assignmentsLoading || statsLoading ? (
          <p>Loading...</p>
        ) : posterGroups.length > 0 ? (
          <IonList>
            {posterGroups.map((group) => (
              <IonCard
                key={group.posterId}
                style={{
                  borderLeftWidth: '4px',
                  borderLeftStyle: 'solid',
                  borderLeftColor: group.isComplete ? 'var(--ion-color-success)' : 'var(--ion-color-danger)',
                }}
              >
                <IonCardHeader className="flex flex-row items-center justify-between gap-2">
                  <IonCardTitle className="flex-1 hci-poster-title">{group.poster.title}</IonCardTitle>
                  <IonBadge color={group.isComplete ? 'success' : 'danger'}>
                    {group.isComplete ? 'Active' : 'Incomplete'}
                  </IonBadge>
                </IonCardHeader>
                <IonCardContent>
                  <p className="text-gray-600 mb-2">
                    <strong>Category:</strong> {group.poster.category} · <strong>Student:</strong> {group.poster.student_name}
                  </p>
                  <p
                    className={`text-sm font-medium mb-2 ${group.isComplete ? 'text-green-700' : 'text-red-700'}`}
                  >
                    {group.isComplete
                      ? `✓ ${group.externalCount} external, ${group.studentCount} student (meets target)`
                      : `Need ${REQUIRED_EXTERNAL} external, ${REQUIRED_STUDENT} student — have ${group.externalCount} external, ${group.studentCount} student`}
                  </p>
                  <p className="text-sm font-medium text-gray-700 mt-3 mb-1">Assigned judges ({group.assignments.length}):</p>
                  <ul className="list-disc list-inside space-y-1 text-sm text-gray-600">
                    {group.assignments.map((a) => (
                      <li key={a.id}>
                        {a.judge?.name ?? 'Unknown'} ({a.judge?.email}) — {a.judge?.judge_type ?? '—'} {a.is_confirmed ? '· Confirmed' : ''}
                      </li>
                    ))}
                  </ul>
                </IonCardContent>
              </IonCard>
            ))}
          </IonList>
        ) : (
          <IonCard>
            <IonCardContent>
              <p className="text-center text-gray-500">
                {displayAssignments.length === 0
                  ? 'No assignments found. Generate assignments to get started.'
                  : statusFilter === 'complete'
                    ? 'No posters with complete assignments (3 external + 2 student).'
                    : statusFilter === 'incomplete'
                      ? 'No incomplete posters.'
                      : 'No assignments to show.'}
              </p>
            </IonCardContent>
          </IonCard>
        )}
      </IonContent>
    </IonPage>
  );
};
