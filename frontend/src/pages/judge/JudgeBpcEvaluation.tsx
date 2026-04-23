import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonPage,
  IonRange,
  IonTitle,
  IonToolbar,
  useIonToast,
} from '@ionic/react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { judgeApi } from '../../api/judge';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

const BPC_CRITERIA = [
  {
    key: 'criteria1',
    label: 'Criterion 1: Target Community & Barrier',
    description: 'How clearly does the project identify a specific underrepresented community and the barrier they face?',
    scoreLabels: {
      3: 'Named community, specific barrier, and clear connection between the two',
      2: 'Community and barrier are identified but somewhat general',
      1: 'Vague reference to a community or barrier without specifics',
      0: 'No identifiable community or barrier',
    },
  },
  {
    key: 'criteria2',
    label: 'Criterion 2: Evidence of Impact',
    description: 'Does the project show demonstrated or credible planned impact on access, engagement, or inclusion?',
    scoreLabels: {
      3: 'Concrete evidence of impact (data, outcomes, testimonials, deployment)',
      2: 'Early-stage evidence or a well-defined plan with measurable goals',
      1: 'Impact is implied or aspirational without a clear plan',
      0: 'No evidence or plan for impact',
    },
  },
  {
    key: 'criteria3',
    label: 'Criterion 3: Community Involvement',
    description: 'Are members of the target community actively involved in the project — as participants, collaborators, or researchers?',
    scoreLabels: {
      3: 'Community members are partners or co-designers in a meaningful way',
      2: 'Community members participate in some capacity (e.g., user testing, advisory input)',
      1: 'Community is the subject of the project but not actively involved',
      0: 'No community involvement evident',
    },
  },
  {
    key: 'criteria4',
    label: 'Criterion 4: Breadth of Underrepresentation',
    description: 'Does the project address multiple dimensions of underrepresentation (e.g., race, gender, geography, socioeconomic status, disability)?',
    scoreLabels: {
      3: 'Explicitly addresses 3+ dimensions of underrepresentation',
      2: 'Addresses 2 dimensions in a meaningful way',
      1: 'Addresses 1 dimension clearly',
      0: 'No specific dimension of underrepresentation addressed',
    },
  },
] as const;

export const JudgeBpcEvaluation: React.FC = () => {
  const { posterId } = useParams<{ posterId: string }>();
  const history = useHistory();
  const queryClient = useQueryClient();
  const [present] = useIonToast();

  const contentRef = useRef<HTMLIonContentElement>(null);
  const [criteria1, setCriteria1] = useState(0);
  const [criteria2, setCriteria2] = useState(0);
  const [criteria3, setCriteria3] = useState(0);
  const [criteria4, setCriteria4] = useState(0);
  const [isDirty, setIsDirty] = useState(false);

  const setters = [setCriteria1, setCriteria2, setCriteria3, setCriteria4];
  const values = [criteria1, criteria2, criteria3, criteria4];

  const { data: evalDetail, isLoading } = useQuery({
    queryKey: ['bpc-evaluation', posterId],
    queryFn: () => judgeApi.getBpcEvaluation(Number(posterId)),
    retry: false,
  });

  const { data: assignedPosters } = useQuery({
    queryKey: ['judge-posters'],
    queryFn: judgeApi.getAssignedPosters,
  });

  const poster = assignedPosters?.find((p) => p.id === Number(posterId));
  const existingEval = evalDetail?.evaluation ?? null;

  useEffect(() => {
    if (existingEval) {
      setCriteria1(existingEval.criteria1);
      setCriteria2(existingEval.criteria2);
      setCriteria3(existingEval.criteria3);
      setCriteria4(existingEval.criteria4);
    }
  }, [
    existingEval?.id,
    existingEval?.submitted_at,
    existingEval?.criteria1,
    existingEval?.criteria2,
    existingEval?.criteria3,
    existingEval?.criteria4,
  ]);

  // Auto-save draft every 2s
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!existingEval?.submitted_at) {
        judgeApi.saveBpcDraft(Number(posterId), { criteria1, criteria2, criteria3, criteria4 }).catch(() => {});
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [criteria1, criteria2, criteria3, criteria4, posterId, existingEval?.submitted_at]);

  // Best-effort: warn only when user has actually made unsaved changes
  useEffect(() => {
    if (!isDirty || existingEval?.submitted_at) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, existingEval?.submitted_at]);

  const submitMutation = useMutation({
    mutationFn: () =>
      judgeApi.submitBpcEvaluation(Number(posterId), { criteria1, criteria2, criteria3, criteria4 }),
    onSuccess: (data) => {
      setIsDirty(false);
      queryClient.invalidateQueries({ queryKey: ['bpc-evaluation', posterId] });
      queryClient.invalidateQueries({ queryKey: ['judge-posters'] });
      present({
        message: data.submission_version && data.submission_version > 1 ? 'BPC evaluation updated.' : 'BPC evaluation submitted.',
        duration: 1500,
        color: 'success',
      });
      history.push('/judge/dashboard');
    },
    onError: (err: any) => {
      const detail = err.response?.data?.detail;
      if (err.response?.status === 403) {
        present({ message: 'Scoring window is closed.', duration: 3000, color: 'warning' });
      } else {
        present({ message: detail || 'Submit failed', duration: 3000, color: 'danger' });
      }
    },
  });

  if (isLoading) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonButtons slot="start"><IonBackButton defaultHref="/judge/dashboard" /></IonButtons>
            <IonTitle>Loading…</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">Loading…</IonContent>
      </IonPage>
    );
  }

  const posterHeadline = poster?.title ?? `Poster #${posterId}`;

  return (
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
            {poster && (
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
            )}
            <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.8 }}>
              <strong>Award:</strong> BPC Award
            </p>
          </div>

          <div style={{ paddingLeft: 20, paddingRight: 20 }}>
          {BPC_CRITERIA.map((criterion, idx) => (
            <div key={criterion.key} className="pb-2">
              <h2 className="ion-no-margin">{criterion.label}</h2>
              <p className="ion-no-margin ion-margin-top text-sm" style={{ opacity: 0.75 }}>{criterion.description}</p>
              <p className="ion-no-margin ion-margin-top ion-margin-bottom">
                Score: <strong>{values[idx]} — {criterion.scoreLabels[values[idx] as 0 | 1 | 2 | 3]}</strong>
              </p>
              <IonRange
                min={0}
                max={3}
                step={1}
                pin
                snaps
                value={values[idx]}
                onIonInput={(e) => { setters[idx](e.detail.value as number); setIsDirty(true); }}
                onIonChange={(e) => { setters[idx](e.detail.value as number); setIsDirty(true); }}
                onIonKnobMoveStart={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = 'hidden'; })}
                onIonKnobMoveEnd={() => contentRef.current?.getScrollElement().then(el => { el.style.overflow = ''; })}
              />
            </div>
          ))}
          </div>

          <IonButton
            expand="block"
            onClick={() => submitMutation.mutate()}
            disabled={submitMutation.isPending}
          >
            {submitMutation.isPending
              ? 'Submitting...'
              : existingEval?.submitted_at
                ? 'Resubmit BPC Evaluation'
                : 'Submit BPC Evaluation'}
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  );
};
