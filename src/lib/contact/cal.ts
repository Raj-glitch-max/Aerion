/**
 * §14.6 / §17.4 Cal.com, loaded only on click. `@calcom/embed-snippet` 1.3.3 is published without
 * its build (D-092), so this is the same snippet written out: it queues calls on `window.Cal` and
 * injects Cal's `embed.js` once. Brand colour #FF5A1F, light theme. Lenis stops while it is open
 * (`aerion:lock`). CAL_LINK stays a [placeholder] until the founders' "15-min call" event exists;
 * until then `calReady()` is false and the booking button opens WhatsApp instead.
 */
export const CAL_LINK = '[cal-username]/15min';
export const CAL_ORIGIN = 'https://app.cal.com';
export const calReady = (): boolean => !CAL_LINK.startsWith('[');

type CalFn = ((...args: unknown[]) => void) & {
  loaded?: boolean;
  q?: unknown[][];
  ns?: Record<string, unknown>;
};
declare global {
  interface Window {
    Cal?: CalFn;
  }
}

function snippet(): CalFn {
  if (window.Cal) return window.Cal;
  const cal = ((...args: unknown[]) => {
    if (!cal.loaded) {
      cal.ns = {};
      const s = document.createElement('script');
      s.src = `${CAL_ORIGIN}/embed/embed.js`;
      s.async = true;
      document.head.append(s);
      cal.loaded = true;
    }
    (cal.q ??= []).push(args);
  }) as CalFn;
  window.Cal = cal;
  return cal;
}

/** Mounts the inline booker into `el` (once). */
export function mountCal(el: HTMLElement): void {
  if (el.dataset['cal']) return;
  el.dataset['cal'] = '1';
  if (!el.id) el.id = 'cal-inline';
  const Cal = snippet();
  Cal('init', { origin: CAL_ORIGIN });
  Cal('inline', { elementOrSelector: `#${el.id}`, calLink: CAL_LINK, layout: 'month_view' });
  Cal('ui', {
    theme: 'light',
    styles: { branding: { brandColor: '#FF5A1F' } },
    hideEventTypeDetails: false,
    layout: 'month_view',
  });
}
