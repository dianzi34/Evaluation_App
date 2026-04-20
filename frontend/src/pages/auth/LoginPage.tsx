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
import { useHistory, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { authApi } from '../../api/auth';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';


export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const history = useHistory();
  const location = useLocation();
  const { login } = useAuthStore();
  const sessionExpired = new URLSearchParams(location.search).get('expired') === '1';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    const trimmedEmail = email.trim();

    try {
      const response = await authApi.login({ email: trimmedEmail, password });
      login(response.access_token, response.user_id, response.role);
      const target = response.role === 'judge' ? '/judge/dashboard' : '/organizer/dashboard';
      history.push(target);
    } catch (err: any) {
      if (!err.response) {
        setError('Connection failed, please try again');
      } else if (err.response.status === 401 || err.response.status === 403) {
        setError('Email or password incorrect');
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
          <IonTitle>Sign in</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div className="flex flex-col items-center justify-center min-h-screen">
          <h1 className="text-2xl font-bold mb-8">Evaluation App</h1>
          <form onSubmit={handleLogin} className="w-full max-w-md">
            <IonItem>
              <IonLabel position="stacked">Email</IonLabel>
              <IonInput
                type="text"
                inputMode="email"
                autocomplete="username"
                value={email}
                onIonInput={(e) => setEmail((e.detail.value ?? '').toString())}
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
            {sessionExpired && !error && (
              <p className="text-yellow-600 mt-4">Session expired, please sign in again.</p>
            )}
            {error && <p className="text-red-500 mt-4">{error}</p>}
            <IonButton expand="block" type="submit" disabled={loading} className="mt-6">
              {loading ? 'Logging in...' : 'Login'}
            </IonButton>
          </form>
          <div style={{ marginTop: 24, textAlign: 'center' }}>
            <p style={{ fontSize: 13, color: '#888', marginBottom: 8 }}>
              On-site judge? Lost your QR code?
            </p>
            <IonButton fill="clear" size="small" routerLink="/recover">
              Recover my login
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

