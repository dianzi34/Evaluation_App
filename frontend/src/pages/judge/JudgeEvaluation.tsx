import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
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

  const { data: existingEvaluation, isLoading } = useQuery({
    queryKey: ['evaluation', posterId],
    queryFn: () => judgeApi.getEvaluation(Number(posterId)),
  });

  useEffect(() => {
    if (existingEvaluation) {
      setCriteria1(existingEvaluation.criteria1);
      setCriteria2(existingEvaluation.criteria2);
      setCriteria3(existingEvaluation.criteria3);
      setComments(existingEvaluation.comments || '');
    } else {
      // Load draft if exists
      const draft = getDraft(Number(posterId));
      if (draft) {
        setCriteria1(draft.criteria.criteria1 || 3);
        setCriteria2(draft.criteria.criteria2 || 3);
        setCriteria3(draft.criteria.criteria3 || 3);
        setComments(draft.criteria.comments || '');
      }
    }
  }, [existingEvaluation, posterId, getDraft]);

  // Auto-save draft
  useEffect(() => {
    if (!existingEvaluation?.submitted_at) {
      const timer = setTimeout(() => {
        saveDraft(Number(posterId), {
          criteria1,
          criteria2,
          criteria3,
          comments,
        });
      }, 2000); // Auto-save after 2 seconds of inactivity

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['evaluation', posterId] });
      queryClient.invalidateQueries({ queryKey: ['judge-tasks-summary'] });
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
        <IonContent>Loading...</IonContent>
      </IonPage>
    );
  }

  const isSubmitted = existingEvaluation?.submitted_at !== null;

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Evaluate Poster</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="space-y-6">
          <IonItem>
            <IonLabel>
              <h2>Criteria 1</h2>
              <p>Score: {criteria1}/5</p>
            </IonLabel>
            <IonRange
              min={1}
              max={5}
              step={1}
              value={criteria1}
              onIonChange={(e) => setCriteria1(e.detail.value as number)}
              disabled={isSubmitted}
            />
          </IonItem>

          <IonItem>
            <IonLabel>
              <h2>Criteria 2</h2>
              <p>Score: {criteria2}/5</p>
            </IonLabel>
            <IonRange
              min={1}
              max={5}
              step={1}
              value={criteria2}
              onIonChange={(e) => setCriteria2(e.detail.value as number)}
              disabled={isSubmitted}
            />
          </IonItem>

          <IonItem>
            <IonLabel>
              <h2>Criteria 3</h2>
              <p>Score: {criteria3}/5</p>
            </IonLabel>
            <IonRange
              min={1}
              max={5}
              step={1}
              value={criteria3}
              onIonChange={(e) => setCriteria3(e.detail.value as number)}
              disabled={isSubmitted}
            />
          </IonItem>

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
  );
};

