/**
 * MP §5.2 shared-element view transitions. A click on a link records the key of the frame it
 * belongs to (`data-vt-key`, or a `[data-vt-frame]` inside the link); on the outgoing page the
 * frame is named `shared` in `pageswap`, and on the incoming page the frame with the same key is
 * named in `pagereveal`. Only one element holds the name, and only when it is on screen; anything
 * else falls back to the plain cross-fade (§8.15). Loaded on every page, ~0.6KB.
 * `pagereveal` fires at the first rendering opportunity, possibly before module scripts run, so
 * the incoming half is an inline head script (`vtRevealScript`, rendered by Base.astro).
 */
export const vtRevealScript = `addEventListener('pagereveal',function(e){var k='';try{k=sessionStorage.getItem('vt')||'';sessionStorage.removeItem('vt')}catch(_){}var t=e.viewTransition;if(!t||!k)return;var el=document.querySelector('[data-vt-frame="'+CSS.escape(k)+'"]');if(!el)return;var r=el.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight)return;el.style.viewTransitionName='shared';t.finished.finally(function(){el.style.viewTransitionName=''})});`;

const KEY = 'vt';
type VTEvent = Event & { viewTransition?: { finished: Promise<void> } | null };

function frame(key: string): HTMLElement | null {
  const el = document.querySelector<HTMLElement>(`[data-vt-frame="${CSS.escape(key)}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) return null;
  el.style.viewTransitionName = 'shared';
  return el;
}

function store(key: string): void {
  try {
    if (key) sessionStorage.setItem(KEY, key);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked: ordinary cross-fade */
  }
}
function read(): string {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function initSharedElements(): void {
  addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
      if (!a || a.origin !== location.origin) return;
      store(
        a.dataset.vtKey ?? a.querySelector<HTMLElement>('[data-vt-frame]')?.dataset.vtFrame ?? '',
      );
    },
    true,
  );
  addEventListener('pageswap', (e) => {
    const k = read();
    if ((e as VTEvent).viewTransition && k) frame(k);
  });
  addEventListener('pageshow', (e) => {
    if (!(e as PageTransitionEvent).persisted) return;
    document
      .querySelectorAll<HTMLElement>('[data-vt-frame]')
      .forEach((n) => (n.style.viewTransitionName = ''));
  });
}
