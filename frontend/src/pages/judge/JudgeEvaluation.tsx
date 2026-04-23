import {
  IonAlert,
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonPage,
  IonRange,
  IonTextarea,
  IonTitle,
  IonToolbar,
  useIonToast,
} from '@ionic/react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { judgeApi, type LeaderboardTrack } from '../../api/judge';
import { useEvaluationStore } from '../../store/evaluationStore';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';
import { EvaluationGuideModal } from '../../components/judge/EvaluationGuideModal';

export const JudgeEvaluation: React.FC = () => {
  const { posterId } = useParams<{ posterId: string }>();
  const history = useHistory();
  const queryClient = useQueryClient();
  const [present] = useIonToast();
  const { saveDraft, getDraft } = useEvaluationStore();

  const contentRef = useRef<HTMLIonContentElement>(null);
  const [criteria1, setCriteria1] = useState<number>(3);
  const [criteria2, setCriteria2] = useState<number>(3);
  const [criteria3, setCriteria3] = useState<number>(3);
  const [comments, setComments] = useState('');
  const [guideModalOpen, setGuideModalOpen] = useState(false);
  const [showBpcPrompt, setShowBpcPrompt] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const {
    data: evalDetail,
    isLoading: evalLoading,
    isError: evalError,
  } = useQuery({
    queryKey: ['evaluation', posterId],
    queryFn: () => judgeApi.getEvaluation(Number(posterId)),
    retry: false,
  });

  const { data: assignedPosters } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
  });

  const poster = assignedPosters?.find((p) => p.id === Number(posterId));
  const existingEvaluation = evalDetail?.evaluation ?? null;
  /** Authoritative track from GET /evaluations (not only the poster list). */
  const awardTrack: LeaderboardTrack =
    evalDetail?.poster_leaderboard_track ?? poster?.leaderboard_track ?? 'research';
  const isResearchAward = awardTrack === 'research';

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

  // Auto-save local draft (also after submit — judges may resubmit while window is open); sync to backend only while not yet submitted
  useEffect(() => {
    const timer = setTimeout(() => {
      const criteria = { criteria1, criteria2, criteria3, comments };
      saveDraft(Number(posterId), criteria);
      if (!existingEvaluation?.submitted_at) {
        judgeApi.saveDraft(Number(posterId), criteria).catch(() => {
          // Silent failure — local draft still saved
        });
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [
    criteria1,
    criteria2,
    criteria3,
    comments,
    posterId,
    saveDraft,
    existingEvaluation?.submitted_at,
  ]);

  // Best-effort: warn only when user has actually made unsaved changes
  const isSubmitted = !!existingEvaluation?.submitted_at;
  useEffect(() => {
    if (!isDirty || isSubmitted) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, isSubmitted]);

  const submitMutation = useMutation({
    mutationFn: () =>
      judgeApi.submitEvaluation(Number(posterId), {
        criteria1,
        ...(isResearchAward ? { criteria2 } : {}),
        criteria3,
        comments,
      }),
    onSuccess: (data) => {
      setIsDirty(false);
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
      if (data.submission_version && data.submission_version > 1) {
        present({ message: 'Evaluation updated.', duration: 1500, color: 'success' });
        history.push('/judge/dashboard');
      } else {
        present({ message: 'Evaluation submitted successfully.', duration: 1500, color: 'success' });
        setShowBpcPrompt(true);
      }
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
    submitMutation.mutate();
  };

  if (evalLoading) {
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

  if (evalError) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonButtons slot="start">
              <IonBackButton defaultHref="/judge/dashboard" />
            </IonButtons>
            <IonTitle>Cannot load</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <p className="ion-margin-bottom">
            This poster is not assigned to you, or the evaluation could not be loaded. Return to the
            dashboard and open the poster from your list.
          </p>
          <IonButton expand="block" onClick={() => history.push('/judge/dashboard')}>
            Back to Dashboard
          </IonButton>
        </IonContent>
      </IonPage>
    );
  }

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
        <IonContent ref={contentRef} className="ion-padding">
          <div className="space-y-6">
            <div className="ion-margin-bottom">
              {poster ? (
                <>
                  <p className="ion-no-margin text-sm" style={{ opacity: 0.8 }}>
                    <strong>Category:</strong> {poster.category}
                  </p>
                  <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
                    <strong>Student:</strong> {poster.student_name}
                  </p>
                  {poster.instructor && (
                    <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
                      <strong>Instructor:</strong> {poster.instructor}
                    </p>
                  )}
                </>
              ) : (
                assignedPosters && (
                  <p className="ion-no-margin text-sm" style={{ opacity: 0.8 }}>
                    <strong>Poster:</strong> #{posterId}
                  </p>
                )
              )}
              <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
                <strong>Award:</strong>{' '}
                {isResearchAward ? 'Research' : 'Discovery & Seeds of Innovation'}
              </p>
            </div>
            <IonCard className="hci-judge-eval-guide ion-margin-bottom">
              <IonCardContent>
                <h2 className="ion-text-center ion-no-margin hci-judge-eval-guide-title">
                  <span className="block">Evaluation Guide</span>
                  <span className="block">for Judges</span>
                </h2>
                <div className="ion-text-center ion-margin-top">
                  <IonButton
                    shape="round"
                    className="hci-judge-eval-guide-check"
                    onClick={() => setGuideModalOpen(true)}
                  >
                    Read Before Scoring
                  </IonButton>
                </div>
              </IonCardContent>
            </IonCard>
            {/* Do not put IonRange inside IonItem with IonLabel — on web the item
              layout often blocks pointer events to the range / hides the knob. */}
            <div style={{ paddingLeft: 20, paddingRight: 20 }}>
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
                onIonInput={(e) => { setCriteria1(e.detail.value as number); setIsDirty(true); }}
                onIonChange={(e) => { setCriteria1(e.detail.value as number); setIsDirty(true); }}
                onIonKnobMoveStart={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = 'hidden'; })}
                onIonKnobMoveEnd={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = ''; })}
              />
            </div>

            {isResearchAward && (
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
                  onIonInput={(e) => { setCriteria2(e.detail.value as number); setIsDirty(true); }}
                  onIonChange={(e) => { setCriteria2(e.detail.value as number); setIsDirty(true); }}
                  onIonKnobMoveStart={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = 'hidden'; })}
                  onIonKnobMoveEnd={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = ''; })}
                />
              </div>
            )}

            <div className="pb-2">
              <h2 className="ion-no-margin">
                {isResearchAward ? 'Criteria 3 ' : 'Criteria 2 '}Presentation &amp; Collaboration
              </h2>
              <p className="ion-no-margin ion-margin-bottom">Score: {criteria3}/5</p>
              <IonRange
                min={1}
                max={5}
                step={1}
                pin
                snaps
                value={criteria3}
                onIonInput={(e) => { setCriteria3(e.detail.value as number); setIsDirty(true); }}
                onIonChange={(e) => { setCriteria3(e.detail.value as number); setIsDirty(true); }}
                onIonKnobMoveStart={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = 'hidden'; })}
                onIonKnobMoveEnd={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = ''; })}
              />
            </div>
            </div>

            <div className="pb-2">
              <h2 className="ion-no-margin">Comments</h2>
              <div className="hci-judge-comments-outline ion-margin-top">
                <IonTextarea
                  className="hci-judge-comments-textarea"
                  value={comments}
                  onIonInput={(e) => { setComments(e.detail.value!); setIsDirty(true); }}
                  rows={4}
                />
              </div>
            </div>

            <IonButton expand="block" onClick={handleSubmit} disabled={submitMutation.isPending}>
              {submitMutation.isPending
                ? 'Submitting...'
                : existingEvaluation?.submitted_at
                  ? 'Resubmit evaluation'
                  : 'Submit Evaluation'}
            </IonButton>

            {existingEvaluation?.submitted_at && (
              <IonButton
                expand="block"
                fill="outline"
                className="ion-margin-top"
                onClick={() => history.push(`/judge/review/${posterId}`)}
              >
                View summary
              </IonButton>
            )}
          </div>
        </IonContent>
      </IonPage>
      <EvaluationGuideModal
        isOpen={guideModalOpen}
        onDismiss={() => setGuideModalOpen(false)}
        awardTrack={awardTrack}
      />
      <IonAlert
        isOpen={showBpcPrompt}
        header="Score BPC Award?"
        message="Would you like to score the BPC Award for this poster?"
        buttons={[
          {
            text: 'No',
            role: 'cancel',
            handler: () => {
              setShowBpcPrompt(false);
              history.push('/judge/dashboard');
            },
          },
          {
            text: 'Yes',
            handler: () => {
              setShowBpcPrompt(false);
              history.push(`/judge/bpc-evaluation/${posterId}`);
            },
          },
        ]}
      />
    </>
  );
};

