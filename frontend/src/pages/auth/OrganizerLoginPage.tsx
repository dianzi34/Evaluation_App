import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useState } from 'react';
import { useHistory } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { authApi } from '../../api/auth';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const OrganizerLoginPage: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const history = useHistory();
  const { login } = useAuthStore();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    try {
      const response = await authApi.organizerLogin({
        username: username.trim(),
        password,
      });
      login(response.access_token, response.user_id, response.role);
      history.push('/organizer/dashboard');
    } catch (err: any) {
      if (!err.response) {
        setError('Connection failed, please try again');
      } else if (err.response.status === 401 || err.response.status === 403) {
        setError('Username or password incorrect');
      } else if (err.response.status >= 500) {
        setError('Server error, please contact admin');
      } else {
        setError(err.response?.data?.detail || 'Login failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <IonTitle>Organizer Sign In</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="flex flex-col items-center justify-center min-h-screen">
          <h1 className="text-2xl font-bold mb-8">Evaluation App</h1>
          <form onSubmit={handleLogin} className="w-full max-w-md">
            <IonItem>
              <IonLabel position="stacked">Username</IonLabel>
              <IonInput
                type="text"
                autocomplete="username"
                value={username}
                onIonInput={(e) => setUsername((e.detail.value ?? '').toString())}
                disabled={loading}
                required
              />
            </IonItem>
            <IonItem>
              <IonLabel position="stacked">Password</IonLabel>
              <IonInput
                type="password"
                value={password}
                onIonInput={(e) => setPassword((e.detail.value ?? '').toString())}
                disabled={loading}
                required
              />
            </IonItem>
            {error && <p className="text-red-500 mt-4">{error}</p>}
            <IonButton expand="block" type="submit" disabled={loading} className="mt-6">
              {loading ? 'Logging in...' : 'Login'}
            </IonButton>
          </form>
        </div>
      </IonContent>
    </IonPage>
  );
};
