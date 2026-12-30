import { useEffect, useRef } from 'react';

type TurnstileOptions = {
  sitekey: string;
  action?: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string;
      remove: (widgetId: string) => void;
    };
  }
}

export function TurnstileWidget({ siteKey, action, onToken, onError }: { siteKey: string; action: string; onToken: (token: string) => void; onError: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!container.current) return;
    let disposed = false;
    const render = () => {
      if (disposed || !container.current || !window.turnstile) return;
      widgetId.current = window.turnstile.render(container.current, {
        sitekey: siteKey,
        action,
        callback: onToken,
        'expired-callback': onError,
        'error-callback': onError,
      });
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-sadhana-turnstile]');
    if (existing) {
      existing.addEventListener('load', render, { once: true });
      render();
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.sadhanaTurnstile = 'true';
      script.addEventListener('load', render, { once: true });
      document.head.appendChild(script);
    }
    return () => {
      disposed = true;
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
    };
  }, [action, onError, onToken, siteKey]);
  return <div ref={container} data-testid="turnstile-widget" aria-label="Security verification" />;
}
