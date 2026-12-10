import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useSettings } from '../progress/store';
import { useT } from '../../i18n';

/**
 * Cloudflare Turnstile, the "are you a person?" check of sign-up and sign-in (owner's security rules, section 7).
 * Supabase Auth verifies the token itself (Authentication → Bot and Abuse Protection). The site key is public; without
 * one (local development, the account tests) there is no check and no script from Cloudflare is loaded.
 */
export const CAPTCHA_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';
export const CAPTCHA_ENABLED = CAPTCHA_SITE_KEY !== '';

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface Turnstile {
  render(
    container: HTMLElement,
    options: { sitekey: string; callback: (token: string) => void; 'expired-callback': () => void; 'error-callback': () => void; language: string },
  ): string;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const loader: { script?: Promise<Turnstile> } = {};

function addScript(): Promise<Turnstile> {
  return new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not start')));
    script.onerror = () => {
      script.remove();
      reject(new Error('Turnstile could not load'));
    };
    document.head.append(script);
  });
}

/** Loads Cloudflare's script once; a failed load is forgotten, so the next form tries again. */
async function loadTurnstile(): Promise<Turnstile> {
  loader.script ??= addScript();
  try {
    return await loader.script;
  } catch (error) {
    loader.script = undefined;
    throw error;
  }
}

/**
 * The check of one form: `widget` goes above its button, `missing` stops a submit before the check is done, `token`
 * goes with the request, and `renew()` after every attempt (a token works once).
 */
export function useCaptcha(): { widget: ReactElement; token: string | undefined; missing: boolean; renew: () => void } {
  const [token, setToken] = useState('');
  const [round, setRound] = useState(0);
  return {
    widget: <Captcha round={round} onToken={setToken} />,
    token: token || undefined,
    missing: CAPTCHA_ENABLED && token === '',
    renew: () => {
      setToken('');
      setRound((r) => r + 1);
    },
  };
}

/**
 * The check inside a form. A token works once: the form passes a new `round` after every attempt, which replaces the
 * widget with a fresh one. `onToken('')` when the token expires or the check fails.
 */
export function Captcha({ round, onToken }: { round: number; onToken: (token: string) => void }): ReactElement | null {
  const t = useT();
  const language = useSettings((s) => s.language);
  const box = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = box.current;
    if (!CAPTCHA_ENABLED || !container) return undefined;
    const state: { widgetId?: string; gone: boolean } = { gone: false };
    void (async () => {
      try {
        const turnstile = await loadTurnstile();
        if (state.gone) return;
        setFailed(false);
        state.widgetId = turnstile.render(container, {
          sitekey: CAPTCHA_SITE_KEY,
          language,
          callback: (token) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(''),
          'error-callback': () => onTokenRef.current(''),
        });
      } catch {
        if (!state.gone) setFailed(true);
      }
    })();
    return () => {
      state.gone = true;
      if (state.widgetId !== undefined) window.turnstile?.remove(state.widgetId);
    };
  }, [round, language]);

  if (!CAPTCHA_ENABLED) return null;
  return (
    <div>
      <div ref={box} />
      {failed && <p className="mt-1 text-xs text-bad">{t.account.captchaLoadFailed}</p>}
    </div>
  );
}
