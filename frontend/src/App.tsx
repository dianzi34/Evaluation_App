import { IonReactRouter } from '@ionic/react-router';
import { IonRouterOutlet } from '@ionic/react';
import { Redirect, Route } from 'react-router-dom';
import { AppRoutes } from './routes/AppRoutes';
import { useAuthStore } from './store/authStore';

function App() {
  const { isAuthenticated, userRole, _hasHydrated } = useAuthStore();

  // Wait for hydration before making routing decisions
  if (!_hasHydrated) {
    return null; // or a loading spinner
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

