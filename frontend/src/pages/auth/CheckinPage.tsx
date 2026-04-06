import React, { useState } from 'react';
import {
  IonButton,
  IonContent,
  IonInput,
  IonItem,
  IonLabel,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonHeader,
  IonToolbar,
  IonTitle,
} from '@ionic/react';
import { QRCodeSVG } from 'qrcode.react';
import { authApi, CheckinResponse } from '../../api/auth';
import { EventBrandToolbar } from '../../components/layout/EventBrandToolbar';

export const CheckinPage: React.FC = () => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [judgeType, setJudgeType] = useState<'external' | 'student'>('external');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CheckinResponse | null>(null);

  const qrFullUrl = result
    ? `${window.location.origin}${result.qr_url}`
    : '';

  const handleSubmit = async () => {
    if (!name.trim() || !phone.trim()) {
      setError('Please fill in your name and phone number');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await authApi.checkin({
        name: name.trim(),
        phone: phone.trim(),
        judge_type: judgeType,
        personal_email: personalEmail.trim() || undefined,
      });
      setResult(data);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 503) {
        setError('No available judge slots, please contact staff');
      } else {
        setError('Check-in failed, please try again or contact staff');
      }
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <IonPage>
        <IonHeader>
          <EventBrandToolbar />
          <IonToolbar>
            <IonTitle>Check-in Successful</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <div style={{ textAlign: 'center', paddingTop: 32 }}>
            <h2>Hello, {result.judge_name}!</h2>
            <p style={{ color: '#666' }}>Please scan the QR code below with your phone to log in</p>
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
            <p
              style={{
                marginTop: 16,
                fontSize: 12,
                color: '#999',
                wordBreak: 'break-all',
                padding: '0 16px',
              }}
            >
              {qrFullUrl}
            </p>
            <div style={{ marginTop: 32 }}>
              <IonButton
                fill="outline"
                onClick={() => {
                  setResult(null);
                  setName('');
                  setPhone('');
                  setPersonalEmail('');
                  setJudgeType('external');
                  setError('');
                }}
              >
                Check in next judge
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
          <IonTitle>Judge Check-in</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="ion-padding">
        <div style={{ maxWidth: 480, margin: '32px auto' }}>
          <IonItem>
            <IonLabel position="stacked">Name</IonLabel>
            <IonInput
              value={name}
              onIonInput={(e) => setName(e.detail.value ?? '')}
              placeholder="Enter your name"
              clearInput
            />
          </IonItem>
          <IonItem>
            <IonLabel position="stacked">Phone Number</IonLabel>
            <IonInput
              value={phone}
              onIonInput={(e) => setPhone(e.detail.value ?? '')}
              placeholder="Enter your phone number"
              type="tel"
              clearInput
            />
          </IonItem>
          <IonItem>
            <IonLabel position="stacked">Personal Email</IonLabel>
            <IonInput
              value={personalEmail}
              onIonInput={(e) => setPersonalEmail(e.detail.value ?? '')}
              placeholder="Enter your personal email"
              type="email"
              clearInput
            />
          </IonItem>
          <IonItem>
            <IonLabel position="stacked">Judge Type</IonLabel>
            <IonSelect
              value={judgeType}
              onIonChange={(e) => setJudgeType(e.detail.value)}
              interface="popover"
            >
              <IonSelectOption value="external">External Judge</IonSelectOption>
              <IonSelectOption value="student">Student Judge</IonSelectOption>
            </IonSelect>
          </IonItem>

          {error && (
            <IonText color="danger">
              <p style={{ padding: '8px 16px' }}>{error}</p>
            </IonText>
          )}

          <div style={{ padding: '24px 16px 0' }}>
            <IonButton expand="block" onClick={handleSubmit} disabled={loading}>
              {loading ? <IonSpinner name="crescent" /> : 'Confirm Check-in'}
            </IonButton>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};
