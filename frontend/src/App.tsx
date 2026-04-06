import { IonContent, IonPage, IonSpinner, IonText } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { IonRouterOutlet } from '@ionic/react';
import { Redirect, Route } from 'react-router-dom';
import { AppRoutes } from './routes/AppRoutes';
import { useAuthStore } from './store/authStore';

function App() {
  const { isAuthenticated, userRole, _hasHydrated } = useAuthStore();

  if (!_hasHydrated) {
    return (
      <IonPage>
        <IonContent className="ion-padding ion-text-center" style={{ paddingTop: '35vh' }}>
          <IonSpinner name="crescent" />
          <IonText color="medium">
            <p style={{ marginTop: 12 }}>Loading…</p>
          </IonText>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonReactRouter>
      <IonRouterOutlet>
        <Route exact path="/">
          {isAuthenticated ? (
            userRole === 'judge' ? (
              <Redirect to="/judge/dashboard" />
            ) : (
              <Redirect to="/organizer/dashboard" />
            )
          ) : (
            <Redirect to="/login" />
          )}
        </Route>
        <AppRoutes />
      </IonRouterOutlet>
    </IonReactRouter>
  );
}

export default App;

