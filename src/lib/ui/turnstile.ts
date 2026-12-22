/**
 * §17.1 Cloudflare Turnstile. The widget script loads only on the first focus inside a form, so
 * it costs nothing on page load (§16.2). It renders "interaction-only": invisible unless
 * Cloudflare wants a check. The token lands in the form as `cf-turnstile-response`, which the
 * Worker verifies. The widget is registered for the preview host (aerion.aerion-site.workers.dev;
 * add the production domain to it at launch). On a local host nothing loads: the key is not valid
 * there, and the tests stay offline.
 */
export const TURNSTILE_SITE_KEY = '0x4AAAAAAG6v1FB-tuNSVtlS';
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface Turnstile {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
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

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;
export const turnstileReady = (key: string) =>
  key !== '' && !key.startsWith('[') && !LOCAL.test(location.hostname);

const widgets = new WeakMap<HTMLFormElement, string>();

export function initTurnstile(form: HTMLFormElement): void {
  const mount = form.querySelector<HTMLElement>('[data-turnstile]');
  const key = mount?.dataset['turnstile'] ?? '';
  if (!mount || !turnstileReady(key)) return;
  form.addEventListener(
    'focusin',
    () => {
      void load().then((ts) => {
        if (ts && !mount.childElementCount)
          widgets.set(
            form,
            ts.render(mount, { sitekey: key, appearance: 'interaction-only', size: 'flexible' }),
          );
      });
    },
    { once: true },
  );
}

/** Cloudflare accepts a token once, so a form that failed to send needs a new one to try again. */
export function resetTurnstile(form: HTMLFormElement): void {
  const id = widgets.get(form);
  if (id !== undefined) window.turnstile?.reset(id);
}
