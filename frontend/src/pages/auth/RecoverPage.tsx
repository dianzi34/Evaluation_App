import React, { useState } from 'react';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonPage,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useHistory } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { authApi, RecoverResponse } from '../../api/auth';
import { useAuthStore } from '../../store/authStore';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';
import { TokenLinkDisplay } from '../../components/auth/TokenLinkDisplay';

export const RecoverPage: React.FC = () => {
  const history = useHistory();
  const { login } = useAuthStore();

  const [accountNumber, setAccountNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<RecoverResponse | null>(null);
  const [goingToEval, setGoingToEval] = useState(false);

  const qrFullUrl = result
    ? `${window.location.origin}${result.qr_url}`
    : '';

  const handleSubmit = async () => {
    const num = parseInt(accountNumber, 10);
    if (!accountNumber || isNaN(num) || !phone.trim()) {
      setError('Please fill in both fields');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await authApi.recover({ account_number: num, checkin_phone: phone.trim() });
      setResult(data);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 429) {
        setError('Too many attempts. Please try again in 10 minutes.');
      } else {
        setError('Information does not match. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoToEvaluation = async () => {
    if (!result) return;
    // Extract token from qr_url: /qr-login?token=<token>
    const token = new URLSearchParams(result.qr_url.split('?')[1]).get('token') ?? '';
    setGoingToEval(true);
    try {
      const loginData = await authApi.qrLogin(token);
      login(loginData.access_token, loginData.user_id, loginData.role);
      history.push('/judge/dashboard');
    } catch {
      setError('Failed to log in. Please scan the QR code instead.');
      setGoingToEval(false);
    }
  };

  if (result) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonTitle>Login Recovery</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <div style={{ textAlign: 'center', paddingTop: 32 }}>
            <h2>Welcome back, {result.judge_name}!</h2>
            <p style={{ color: '#666' }}>
              Scan the QR code below with your phone, or tap "Go to Evaluation" to log in directly.
            </p>
            <div
              style={{
                display: 'inline-block',
                padding: 16,
                background: '#fff',
                borderRadius: 12,
                boxShadow: '0 2px 12px rgba(0,0,0,0.12)',
                marginTop: 16,
              }}
            >
              <QRCodeSVG value={qrFullUrl} size={240} />
            </div>
            <TokenLinkDisplay url={qrFullUrl} />
            {error && (
              <IonText color="danger">
                <p style={{ padding: '8px 16px' }}>{error}</p>
              </IonText>
            )}
            <div style={{ marginTop: 24 }}>
              <IonButton expand="block" onClick={handleGoToEvaluation} disabled={goingToEval}>
                {goingToEval ? <IonSpinner name="crescent" /> : 'Go to Evaluation'}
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
          <IonTitle>Login Recovery</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div style={{ maxWidth: 480, margin: '32px auto' }}>
          <p style={{ color: '#666', marginBottom: 16 }}>
            Enter your judge number and the phone number you used at check-in.
          </p>
          <IonItem>
            <IonLabel position="stacked">Judge #</IonLabel>
            <IonInput
              value={accountNumber}
              onIonInput={(e) => setAccountNumber(e.detail.value ?? '')}
              placeholder="e.g. 12"
              type="number"
              inputmode="numeric"
              clearInput
            />
          </IonItem>
          <IonItem>
            <IonLabel position="stacked">Phone Number</IonLabel>
            <IonInput
              value={phone}
              onIonInput={(e) => setPhone(e.detail.value ?? '')}
              placeholder="Phone number used at check-in"
              type="tel"
              clearInput
            />
          </IonItem>

          {error && (
            <IonText color="danger">
              <p style={{ padding: '8px 16px' }}>{error}</p>
            </IonText>
          )}

          <div style={{ padding: '24px 16px 0' }}>
            <IonButton expand="block" onClick={handleSubmit} disabled={loading}>
              {loading ? <IonSpinner name="crescent" /> : 'Recover Login'}
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};
