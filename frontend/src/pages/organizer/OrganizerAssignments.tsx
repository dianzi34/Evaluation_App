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
  IonTitle,
  IonToolbar,
  useIonToast,
} from '@ionic/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { organizerApi, Assignment, AssignmentStats } from '../../api/organizer';

export const OrganizerAssignments: React.FC = () => {
  const [showPreview, setShowPreview] = useState(false);
  const [generatedAssignments, setGeneratedAssignments] = useState<Assignment[]>([]);
  const [present] = useIonToast();
  const queryClient = useQueryClient();

  // Fetch assignments
  const { data: assignments, isLoading: assignmentsLoading } = useQuery({
    queryKey: ['assignments'],
    queryFn: organizerApi.getAssignments,
  });

  // Fetch assignment stats
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['assignment-stats'],
    queryFn: organizerApi.getAssignmentStats,
  });

  // Generate assignments mutation
  const generateMutation = useMutation({
    mutationFn: organizerApi.generateAssignments,
    onSuccess: (data) => {
      setGeneratedAssignments(data);
      setShowPreview(true);
      present({ message: `Generated ${data.length} assignments`, duration: 2000, color: 'success' });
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
      setGeneratedAssignments([]);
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
    setGeneratedAssignments([]);
  };

  const displayAssignments = showPreview ? generatedAssignments : assignments || [];

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Manage Assignments</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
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
                <strong>Judges per Poster:</strong> {stats.judges_per_poster}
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

        {/* Assignments List */}
        {assignmentsLoading || statsLoading ? (
          <p>Loading...</p>
        ) : displayAssignments && displayAssignments.length > 0 ? (
          <IonList>
            {displayAssignments.map((assignment) => (
              <IonCard key={assignment.id}>
                <IonCardHeader>
                  <IonCardTitle>{assignment.poster.title}</IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  <p>
                    <strong>Category:</strong> {assignment.poster.category}
                  </p>
                  <p>
                    <strong>Student:</strong> {assignment.poster.student_name}
                  </p>
                  <p>
                    <strong>Judge:</strong> {assignment.judge.name} ({assignment.judge.email})
                  </p>
                  <p>
                    <strong>Judge Type:</strong> {assignment.judge.judge_type || 'Not set'}
                  </p>
                  <p>
                    <strong>Assignment Type:</strong> {assignment.assignment_type}
                  </p>
                  <p>
                    <strong>Status:</strong> {assignment.is_confirmed ? 'Confirmed' : 'Pending'}
                  </p>
                </IonCardContent>
              </IonCard>
            ))}
          </IonList>
        ) : (
          <IonCard>
            <IonCardContent>
              <p className="text-center text-gray-500">No assignments found. Generate assignments to get started.</p>
            </IonCardContent>
          </IonCard>
        )}
      </IonContent>
    </IonPage>
  );
};
