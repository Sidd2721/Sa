import { Capacitor } from '@capacitor/core';
import { Download, Smartphone } from 'lucide-react';
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true;
}

export function InstallGuideCard() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installStatus, setInstallStatus] = useState<'idle' | 'prompted' | 'accepted' | 'dismissed'>('idle');
  const [showIosGuide, setShowIosGuide] = useState(() => isIosSafari());

  const isNative = Capacitor.isNativePlatform();
  const isStandalone = isStandaloneMode();

  useEffect(() => {
    if (isNative) return undefined;
    const handler = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, [isNative]);

  const handleInstall = async () => {
    if (!installEvent) return;
    setInstallStatus('prompted');
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallStatus(choice.outcome === 'accepted' ? 'accepted' : 'dismissed');
    if (choice.outcome === 'accepted') setInstallEvent(null);
  };

  if (isNative) {
    return (
      <section className="card card--compact" data-testid="install-guide-card" aria-label="App installation">
        <div className="row-wrap">
          <Smartphone size={20} strokeWidth={1.75} aria-hidden="true" />
          <h3>Installed Android app</h3>
        </div>
        <p className="muted">You are using the Android app package (org.sadhana.app). Saved cards stay on this phone when offline.</p>
      </section>
    );
  }

  return (
    <section className="card" data-testid="install-guide-card" aria-label="Install app guide">
      <div className="row-between">
        <div className="row-wrap">
          <Smartphone size={20} strokeWidth={1.75} aria-hidden="true" />
          <h3>Install Sadhana on your phone</h3>
        </div>
        {isStandalone && <span className="badge badge--saved">Installed</span>}
      </div>

      {isStandalone ? (
        <p className="muted">Sadhana is running as an installed home-screen app.</p>
      ) : (
        <>
          {installEvent && (
            <div className="stack-sm">
              <p className="muted">Install the web app on your home screen for full-screen launch and offline card drafts.</p>
              <button
                type="button"
                className="btn btn--gold"
                data-testid="install-app-button"
                onClick={() => { void handleInstall(); }}
              >
                <Download size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>Install Sadhana app</span>
              </button>
              {installStatus === 'accepted' && <p className="muted" role="status">Install request accepted.</p>}
              {installStatus === 'dismissed' && <p className="muted" role="status">Install dismissed. You can install anytime from your browser menu.</p>}
            </div>
          )}

          <div className="stack-sm">
            <button
              type="button"
              className="btn btn--secondary"
              data-testid="toggle-ios-guide"
              aria-expanded={showIosGuide}
              onClick={() => setShowIosGuide((prev) => !prev)}
            >
              {showIosGuide ? 'Hide iPhone “Add to Home Screen” guide' : 'iPhone “Add to Home Screen” guide'}
            </button>

            {showIosGuide && (
              <ol className="stack-sm" data-testid="ios-a2hs-steps" style={{ paddingLeft: '1.25rem', margin: 0 }}>
                <li>Open this Sadhana link in <strong>Safari</strong> on your iPhone (not inside WhatsApp or another in-app browser).</li>
                <li>Tap the <strong>Share</strong> icon (square with an upward arrow) at the bottom of Safari.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>Keep the name <strong>Sadhana</strong> and tap <strong>Add</strong> in the top corner.</li>
              </ol>
            )}

            {!installEvent && (
              <p className="muted">
                On Android Chrome, open the browser menu (three dots) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong> if the direct prompt is unavailable.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
