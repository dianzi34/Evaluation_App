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

function formatLoginErrorDetail(detail: unknown): string {
  if (detail == null) return 'Login failed';
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) =>
        typeof item === 'object' && item !== null && 'msg' in item
          ? String((item as { msg: string }).msg)
          : JSON.stringify(item)
      )
      .join(' ');
  }
  return typeof detail === 'object' ? JSON.stringify(detail) : String(detail);
}

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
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

    const trimmedEmail = email.trim();
    console.log('[Auth] Login attempt →', trimmedEmail);

    try {
      const response = await authApi.login({ email: trimmedEmail, password });
      console.log('[Auth] API response →', { user_id: response.user_id, role: response.role, token_preview: response.access_token.slice(0, 20) + '...' });

      login(response.access_token, response.user_id, response.role);
      console.log('[Auth] Store updated → isAuthenticated=true, role=', response.role);

      const stored = localStorage.getItem('eval-app-auth');
      console.log('[Auth] localStorage eval-app-auth →', stored ? JSON.parse(stored) : 'NOT FOUND');

      const target = response.role === 'judge' ? '/judge/dashboard' : '/organizer/dashboard';
      console.log('[Auth] Redirecting to →', target);
      history.push(target);
    } catch (err: any) {
      if (!err.response) {
        console.error('[Auth] Network error (no response) →', err.message);
        setError('Connection failed, please try again');
      } else if (err.response.status === 403) {
        console.error('[Auth] Forbidden → status', err.response.status, err.response.data);
        setError(
          formatLoginErrorDetail(err.response?.data?.detail) ||
            'This account is disabled. Ask the organizer to re-enable it in Judges.'
        );
      } else if (err.response.status === 401) {
        console.error('[Auth] Invalid credentials → status', err.response.status, err.response.data);
        setError('Email or password incorrect');
      } else if (err.response.status >= 500) {
        console.error('[Auth] Server error → status', err.response.status, err.response.data);
        setError('Server error, please contact admin');
      } else {
        console.error('[Auth] Unexpected error → status', err.response.status, err.response.data);
        setError(formatLoginErrorDetail(err.response?.data?.detail));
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

