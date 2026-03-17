import { IonButton, IonButtons, IonIcon } from '@ionic/react';
import { arrowBack } from 'ionicons/icons';
import { useHistory } from 'react-router-dom';

/**
 * BackButton — NEU-style reusable back navigation button.
 *
 * Usage: place inside an <IonToolbar> and it will render at slot="start".
 *
 *   <IonToolbar>
 *     <BackButton />
 *     <IonTitle>Page Title</IonTitle>
 *   </IonToolbar>
 *
 * Optional `to` prop overrides history.goBack() with a fixed destination,
 * useful for pages that may be reached from multiple entry points.
 */
interface BackButtonProps {
  /** Override the default history.goBack() with an explicit route. */
  to?: string;
}

export const BackButton: React.FC<BackButtonProps> = ({ to }) => {
  const history = useHistory();

  const handleBack = () => {
    if (to) {
      history.push(to);
    } else {
      history.goBack();
    }
  };

  return (
    <IonButtons slot="start">
      <IonButton
        fill="clear"
        onClick={handleBack}
        style={{
          '--color': '#1a1a1a',
          fontWeight: 500,
          letterSpacing: '0.01em',
        }}
      >
        <IonIcon icon={arrowBack} slot="start" style={{ fontSize: '1.1rem' }} />
        Back
      </IonButton>
    </IonButtons>
  );
};
