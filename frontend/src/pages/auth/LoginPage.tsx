import {
  IonButton,
  IonContent,
  IonInput,
  IonItem,
  IonLabel,
  IonPage,
  IonSelect,
  IonSelectOption,
} from '@ionic/react';
import { useState } from 'react';
import { useHistory } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { authApi } from '../../api/auth';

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

    try {
      const trimmedEmail = email.trim();
      const response = await authApi.login({ email: trimmedEmail, password });
      login(response.access_token, response.user_id, response.role);

      if (response.role === 'judge') {
        history.push('/judge/dashboard');
      } else {
        history.push('/organizer/dashboard');
      }
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <IonPage>
      <IonContent className="ion-padding">
        <div className="flex flex-col items-center justify-center min-h-screen">
          <h1 className="text-2xl font-bold mb-8">Evaluation App</h1>
          <form onSubmit={handleLogin} className="w-full max-w-md">
            <IonItem>
              <IonLabel position="stacked">Email</IonLabel>
              <IonInput
                type="email"
                value={email}
                onIonChange={(e) => setEmail((e.detail.value ?? '').toString())}
                disabled={loading}
                required
              />
            </IonItem>
            <IonItem>
              <IonLabel position="stacked">Password</IonLabel>
              <IonInput
                type="password"
                value={password}
                onIonChange={(e) => setPassword((e.detail.value ?? '').toString())}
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

