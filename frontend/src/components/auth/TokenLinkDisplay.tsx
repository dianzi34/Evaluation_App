import { useState } from 'react';
import { IonButton } from '@ionic/react';

interface TokenLinkDisplayProps {
  url: string;
}

export const TokenLinkDisplay: React.FC<TokenLinkDisplayProps> = ({ url }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div style={{ marginTop: 12, textAlign: 'center' }}>
      <a
        href={url}
        style={{
          fontSize: 12,
          color: 'var(--ion-color-primary)',
          wordBreak: 'break-all',
          padding: '0 16px',
          display: 'block',
          textDecoration: 'underline',
        }}
      >
        {url}
      </a>
      <IonButton fill="clear" size="small" onClick={handleCopy} style={{ marginTop: 4 }}>
        {copied ? 'Copied!' : 'Copy Link'}
      </IonButton>
    </div>
  );
};
