/**
 * Analytics events (§17.5). `track()` records an event, announces it as `aerion:track` on
 * document and beacons it to the first-party Worker at /api/e (no cookies; the Worker keeps only
 * the listed props). Clicks on `[data-event]` elements are tracked by delegation with their
 * `data-section`.
 */
export type Props = Record<string, string | number | boolean>;

declare global {
  interface Window {
    __aerionEvents?: { name: string; props: Props; t: number }[];
  }
}

export function track(name: string, props: Props = {}): void {
  const e = { name, props, t: Date.now() };
  (window.__aerionEvents ??= []).push(e);
  document.dispatchEvent(new CustomEvent('aerion:track', { detail: e }));
  try {
    const body = JSON.stringify({ name, props, path: location.pathname });
    navigator.sendBeacon('/api/e', new Blob([body], { type: 'text/plain' }));
  } catch {
    // analytics never breaks the page
  }
}

let delegated = false;
export function initClickEvents(): void {
  if (delegated) return;
  delegated = true;
  document.addEventListener('click', (ev) => {
    const el = (ev.target as Element | null)?.closest<HTMLElement>('[data-event]');
    const name = el?.dataset['event'];
    if (!el || !name) return;
    track(name, el.dataset['section'] ? { section: el.dataset['section'] } : {});
  });
}
