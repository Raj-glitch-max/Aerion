/** §12.10 Pricing teaser vertical toggle: swaps plan names and inclusions (prices are shared). */
import { animate, EASE_OUT } from '../ui/motion-lite';
import { track } from '../analytics';

export function initPricingToggle(root: HTMLElement): void {
  const list = root.querySelector<HTMLElement>('[data-plans]');
  const seg = root.querySelector<HTMLElement>('[data-seg]');
  if (!list || !seg) return;
  const data = JSON.parse(list.dataset['plans'] ?? '{}') as Record<string, [string, string][]>;
  const names = [...list.querySelectorAll<HTMLElement>('[data-plan-name]')];
  const incs = [...list.querySelectorAll<HTMLElement>('[data-plan-inc]')];
  seg.addEventListener('seg:change', (e) => {
    const v = (e as CustomEvent<{ value?: string }>).detail.value ?? 'clinic';
    const plans = data[v];
    if (!plans) return;
    track('pricing_toggle', { vertical: v });
    const els = [...names, ...incs];
    void Promise.all(
      els.map((el) =>
        animate(el, [{ opacity: 1 }, { opacity: 0 }], {
          duration: 150,
          easing: EASE_OUT,
          fill: 'forwards',
        }),
      ),
    ).then(() => {
      plans.forEach(([n, inc], i) => {
        if (names[i]) names[i].textContent = n;
        if (incs[i]) incs[i].textContent = inc;
      });
      els.forEach(
        (el) =>
          void animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: EASE_OUT }),
      );
    });
  });
}
