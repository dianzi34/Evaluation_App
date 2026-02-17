import { IonReactRouter } from '@ionic/react-router';
import { Redirect, Route } from 'react-router-dom';
import { AppRoutes } from './routes/AppRoutes';
import { useAuthStore } from './store/authStore';

function App() {
  const { isAuthenticated, userRole } = useAuthStore();

  return (
    <IonReactRouter>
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
    </IonReactRouter>
  );
}

export default App;

