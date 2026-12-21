/**
 * §17.1 Cloudflare Turnstile. The widget script loads only on the first focus inside a form, so
 * it costs nothing on page load (§16.2). It renders "interaction-only": invisible unless
 * Cloudflare wants a check. The token lands in the form as `cf-turnstile-response`, which the
 * Worker verifies. Until the site key is set (LAUNCH_CHECKLIST) nothing loads.
 */
export const TURNSTILE_SITE_KEY = '[turnstile-site-key]';
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface Turnstile {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile | null> | null = null;
function load(): Promise<Turnstile | null> {
  loading ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => resolve(window.turnstile ?? null);
    s.onerror = () => resolve(null);
    document.head.append(s);
  });
  return loading;
}

export const turnstileReady = (key: string) => key !== '' && !key.startsWith('[');

export function initTurnstile(form: HTMLFormElement): void {
  const mount = form.querySelector<HTMLElement>('[data-turnstile]');
  const key = mount?.dataset['turnstile'] ?? '';
  if (!mount || !turnstileReady(key)) return;
  form.addEventListener(
    'focusin',
    () => {
      void load().then((ts) => {
        if (ts && !mount.childElementCount)
          ts.render(mount, { sitekey: key, appearance: 'interaction-only', size: 'flexible' });
      });
    },
    { once: true },
  );
}
