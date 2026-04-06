import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonPage,
  IonRange,
  IonTextarea,
  IonTitle,
  IonToolbar,
  useIonToast,
} from '@ionic/react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { judgeApi } from '../../api/judge';
import { useEvaluationStore } from '../../store/evaluationStore';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';
import { EvaluationGuideModal } from '../../components/judge/EvaluationGuideModal';

export const JudgeEvaluation: React.FC = () => {
  const { posterId } = useParams<{ posterId: string }>();
  const history = useHistory();
  const queryClient = useQueryClient();
  const [present] = useIonToast();
  const { saveDraft, getDraft } = useEvaluationStore();

  const [criteria1, setCriteria1] = useState<number>(3);
  const [criteria2, setCriteria2] = useState<number>(3);
  const [criteria3, setCriteria3] = useState<number>(3);
  const [comments, setComments] = useState('');
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  const { data: existingEvaluation, isLoading } = useQuery({
    queryKey: ['evaluation', posterId],
    queryFn: () => judgeApi.getEvaluation(Number(posterId)),
  });

  const { data: assignedPosters } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
  });

  const poster = assignedPosters?.find((p) => p.id === Number(posterId));

  // Depend on stable fields only — refetches that return a new object reference
  // must not reset scores while dragging.
  useEffect(() => {
    if (existingEvaluation) {
      setCriteria1(existingEvaluation.criteria1);
      setCriteria2(existingEvaluation.criteria2 ?? 3);
      setCriteria3(existingEvaluation.criteria3);
      setComments(existingEvaluation.comments || '');
      return;
    }
    const draft = getDraft(Number(posterId));
    if (draft) {
      setCriteria1(draft.criteria.criteria1 || 3);
      setCriteria2(draft.criteria.criteria2 || 3);
      setCriteria3(draft.criteria.criteria3 || 3);
      setComments(draft.criteria.comments || '');
    } else {
      setCriteria1(3);
      setCriteria2(3);
      setCriteria3(3);
      setComments('');
    }
  }, [
    posterId,
    existingEvaluation?.id,
    existingEvaluation?.submitted_at,
    existingEvaluation?.criteria1,
    existingEvaluation?.criteria2,
    existingEvaluation?.criteria3,
    existingEvaluation?.comments,
    getDraft,
  ]);

  // Auto-save draft locally and to backend
  useEffect(() => {
    if (!existingEvaluation?.submitted_at) {
      const timer = setTimeout(() => {
        const criteria = { criteria1, criteria2, criteria3, comments };
        saveDraft(Number(posterId), criteria);
        judgeApi.saveDraft(Number(posterId), criteria).catch(() => {
          // Silent failure — local draft still saved
        });
      }, 2000);

      return () => clearTimeout(timer);
    }
  }, [criteria1, criteria2, criteria3, comments, posterId, saveDraft, existingEvaluation]);

  const submitMutation = useMutation({
    mutationFn: () =>
      judgeApi.submitEvaluation(Number(posterId), {
        criteria1,
        criteria2,
        criteria3,
        comments,
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['evaluation', posterId] });
      queryClient.invalidateQueries({ queryKey: ['judge-tasks-summary'] });
      queryClient.invalidateQueries({ queryKey: ['judge-posters'] });
      if (data.gap_assigned_poster_id != null) {
        present({
          message: `New poster assigned (#${data.gap_assigned_poster_id}). Check your dashboard for the full list.`,
          duration: 3500,
          color: 'success',
        });
      }
      history.push(`/judge/review/${posterId}`);
    },
    onError: (err: any) => {
      const status = err.response?.status;
      const detail = err.response?.data?.detail;
      if (status === 403 || detail === 'Scoring window is closed') {
        present({ message: 'Scoring window is closed.', duration: 3000, color: 'warning' });
      } else {
        present({ message: detail || 'Submit failed', duration: 3000, color: 'danger' });
      }
    },
  });

  const handleSubmit = () => {
    if (existingEvaluation?.submitted_at) {
      alert('This evaluation has already been submitted');
      return;
    }
    submitMutation.mutate();
  };

  if (isLoading) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonButtons slot="start">
              <IonBackButton defaultHref="/judge/dashboard" />
            </IonButtons>
            <IonTitle>Loading…</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">Loading…</IonContent>
      </IonPage>
    );
  }

  // `null` API result must not count as submitted (`undefined !== null` was true and disabled sliders).
  const isSubmitted = Boolean(existingEvaluation?.submitted_at);

  const posterHeadline =
    poster?.title ?? (assignedPosters ? `Poster #${posterId}` : 'Evaluate Poster');

  return (
    <>
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonButtons slot="start">
              <IonBackButton defaultHref="/judge/dashboard" text="Back" />
            </IonButtons>
            <IonTitle className="ion-text-wrap">{posterHeadline}</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <div className="space-y-6">
            {poster && (
              <div className="ion-margin-bottom">
                <p className="ion-no-margin text-sm" style={{ opacity: 0.8 }}>
                  <strong>Category:</strong> {poster.category}
                </p>
                <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
                  <strong>Student:</strong> {poster.student_name}
                </p>
              </div>
            )}
            {assignedPosters && !poster && (
              <p className="ion-margin-bottom text-sm" style={{ color: 'var(--ion-color-warning)' }}>
                This poster is not in your assigned list. If you opened an old link, go back to the
                dashboard.
              </p>
            )}
            <IonCard className="hci-judge-eval-guide ion-margin-bottom">
              <IonCardContent>
                <h2 className="ion-text-center ion-no-margin hci-judge-eval-guide-title">
                  <span className="block">Evaluation Guide</span>
                  <span className="block">for Judges</span>
                </h2>
                <p className="ion-text-center ion-no-margin ion-margin-top hci-judge-eval-guide-subtitle">
                  Check Before You Start
                </p>
                <div className="ion-text-center ion-margin-top">
                  <IonButton
                    shape="round"
                    className="hci-judge-eval-guide-check"
                    onClick={() => setGuideModalOpen(true)}
                  >
                    Check
                  </IonButton>
                </div>
              </IonCardContent>
            </IonCard>
            {/* Do not put IonRange inside IonItem with IonLabel — on web the item
              layout often blocks pointer events to the range / hides the knob. */}
            <div className="pb-2">
              <h2 className="ion-no-margin">Criteria 1 Significance &amp; Innovation</h2>
              <p className="ion-no-margin ion-margin-bottom">Score: {criteria1}/5</p>
              <IonRange
                min={1}
                max={5}
                step={1}
                pin
                snaps
                value={criteria1}
                onIonInput={(e) => setCriteria1(e.detail.value as number)}
                onIonChange={(e) => setCriteria1(e.detail.value as number)}
                disabled={isSubmitted}
              />
            </div>

            <div className="pb-2">
              <h2 className="ion-no-margin">Criteria 2 Execution &amp; Rigor</h2>
              <p className="ion-no-margin ion-margin-bottom">Score: {criteria2}/5</p>
              <IonRange
                min={1}
                max={5}
                step={1}
                pin
                snaps
                value={criteria2}
                onIonInput={(e) => setCriteria2(e.detail.value as number)}
                onIonChange={(e) => setCriteria2(e.detail.value as number)}
                disabled={isSubmitted}
              />
            </div>

            <div className="pb-2">
              <h2 className="ion-no-margin">Criteria 3 Presentation &amp; Collaboration</h2>
              <p className="ion-no-margin ion-margin-bottom">Score: {criteria3}/5</p>
              <IonRange
                min={1}
                max={5}
                step={1}
                pin
                snaps
                value={criteria3}
                onIonInput={(e) => setCriteria3(e.detail.value as number)}
                onIonChange={(e) => setCriteria3(e.detail.value as number)}
                disabled={isSubmitted}
              />
            </div>

            <IonItem>
              <IonLabel position="stacked">Comments</IonLabel>
              <IonTextarea
                value={comments}
                onIonInput={(e) => setComments(e.detail.value!)}
                disabled={isSubmitted}
                rows={4}
              />
            </IonItem>

            {!isSubmitted && (
              <IonButton expand="block" onClick={handleSubmit} disabled={submitMutation.isPending}>
                {submitMutation.isPending ? 'Submitting...' : 'Submit Evaluation'}
              </IonButton>
            )}

            {isSubmitted && (
              <IonButton expand="block" onClick={() => history.push(`/judge/review/${posterId}`)}>
                View Submitted Evaluation
              </IonButton>
            )}
          </div>
        </IonContent>
      </IonPage>
      <EvaluationGuideModal isOpen={guideModalOpen} onDismiss={() => setGuideModalOpen(false)} />
    </>
  );
};

