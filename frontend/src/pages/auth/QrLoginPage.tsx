import React, { useEffect, useState } from 'react';
import {
  IonButton,
  IonContent,
  IonPage,
  IonSpinner,
  IonText,
  IonHeader,
  IonToolbar,
  IonTitle,
} from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { authApi } from '../../api/auth';
import { useAuthStore } from '../../store/authStore';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const QrLoginPage: React.FC = () => {
  const history = useHistory();
  const login = useAuthStore((s) => s.login);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (!token) {
      setError('Missing token parameter, please scan the QR code again');
      return;
    }

    authApi
      .qrLogin(token)
      .then((data) => {
        login(data.access_token, data.user_id, data.role);
        history.replace('/judge/dashboard');
      })
      .catch((err: unknown) => {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 401) {
          setError('QR code has expired or already been used, please check in again at reception');
        } else {
          setError('Login failed, please contact staff');
        }
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonTitle>QR Login</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <div style={{ textAlign: 'center', paddingTop: 64 }}>
            <IonText color="danger">
              <h3>{error}</h3>
            </IonText>
            <div style={{ marginTop: 24 }}>
              <IonButton fill="outline" routerLink="/checkin">
                Back to Check-in
              </IonButton>
            </div>
          </div>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonPage>
      <IonHeader>
        <EventBrandToolbar />
        <IonToolbar>
          <IonTitle>QR Login</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div style={{ textAlign: 'center', paddingTop: 64 }}>
          <IonSpinner name="crescent" />
          <p style={{ marginTop: 16, color: '#666' }}>Logging in, please wait…</p>
        </div>
      </IonContent>
    </IonPage>
  );
};
