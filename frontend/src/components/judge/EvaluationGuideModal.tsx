import {
  IonButton,
  IonContent,
  IonFooter,
  IonHeader,
  IonModal,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { EventBrandToolbar } from '../layout/EventBrandToolbar';
import type { LeaderboardTrack } from '../../api/judge';

interface EvaluationGuideModalProps {
  isOpen: boolean;
  onDismiss: () => void;
  awardTrack?: LeaderboardTrack;
}

const SCORING_SCALE = (
  <>
    <h2 className="ion-text-center ion-no-margin hci-evaluation-guide-h2">Scoring Scale</h2>
    <p className="ion-text-center ion-margin-top ion-margin-bottom">
      What does score 1 to 5 means:
    </p>
    <ol className="ion-margin-bottom hci-evaluation-guide-list">
      <li>Very weak or incomplete in this area</li>
      <li>Below average; significant gaps or inconsistencies</li>
      <li>Adequate; meets minimum expectations, but could be stronger</li>
      <li>Strong; well-executed and meets most of the criteria</li>
      <li>Exceptional; stands out as exemplary</li>
    </ol>
  </>
);

function ResearchGuide() {
  return (
    <>
      {SCORING_SCALE}

      <h3 className="ion-text-center ion-margin-top ion-margin-bottom hci-evaluation-guide-criteria">
        Criteria 1 Significance &amp; Innovation
      </h3>
      <ul className="ion-margin-bottom hci-evaluation-guide-num-list">
        <li>Clarity of the research question</li>
        <li>Originality in addressing a gap in the existing literature</li>
        <li>Potential impact to the field</li>
      </ul>

      <h3 className="ion-text-center ion-margin-top ion-margin-bottom hci-evaluation-guide-criteria">
        Criteria 2 Execution &amp; Rigor
      </h3>
      <ul className="ion-margin-bottom hci-evaluation-guide-num-list">
        <li>Quality and appropriateness of methodology</li>
        <li>Rigor in data analysis and interpretation of results</li>
      </ul>

      <h3 className="ion-text-center ion-margin-top ion-margin-bottom hci-evaluation-guide-criteria">
        Criteria 3 Presentation &amp; Collaboration
      </h3>
      <ul className="ion-margin-bottom hci-evaluation-guide-num-list">
        <li>Posters are well-organized, visually appealing, and logically structured</li>
        <li>Communication with clarity, confidence, and ability to handle questions</li>
        <li>Teamwork or individual effort (if applicable): evidence of strong collaboration or self-sufficient contribution</li>
      </ul>
    </>
  );
}

function DiscoveryGuide() {
  return (
    <>
      {SCORING_SCALE}

      <h3 className="ion-text-center ion-margin-top ion-margin-bottom hci-evaluation-guide-criteria">
        Criteria 1 Significance &amp; Innovation
      </h3>
      <ul className="ion-margin-bottom hci-evaluation-guide-num-list">
        <li>Relevance of the problem being solved (user need or market gap)</li>
        <li>Novelty of the solution approach</li>
        <li>Potential value to end users/industry</li>
      </ul>

      <h3 className="ion-text-center ion-margin-top ion-margin-bottom hci-evaluation-guide-criteria">
        Criteria 2 Presentation &amp; Collaboration
      </h3>
      <ul className="ion-margin-bottom hci-evaluation-guide-num-list">
        <li>Posters are well-organized, visually appealing, and logically structured</li>
        <li>Communication with clarity, confidence, and ability to handle questions</li>
        <li>Teamwork or individual effort (if applicable): evidence of strong collaboration or self-sufficient contribution</li>
      </ul>
    </>
  );
}

export function EvaluationGuideModal({
  isOpen,
  onDismiss,
  awardTrack = 'research',
}: EvaluationGuideModalProps) {
  const isResearch = awardTrack === 'research';
  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onDismiss}
      className="hci-evaluation-guide-modal"
      backdropDismiss
    >
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonTitle className="ion-text-wrap">Evaluation Guide</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <div className="hci-evaluation-guide-body">
            {isResearch ? <ResearchGuide /> : <DiscoveryGuide />}
          </div>
        </IonContent>
        <IonFooter>
          <IonToolbar>
            <IonButton expand="block" className="ion-margin" onClick={onDismiss}>
              ← BACK
            </IonButton>
          </IonToolbar>
        </IonFooter>
      </IonPage>
    </IonModal>
  );
}
