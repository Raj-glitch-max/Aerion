/**
 * §13.2 + §8.18 pricing toggle on the package columns: names and row labels crossfade (out
 * 120ms, in 240ms with a 6px rise, 40ms stagger across the columns); cells whose value changes
 * flash --paper-3 → transparent over 600ms. Fires `pricing_toggle{vertical}`.
 */
import { animate, EASE_OUT } from '../ui/motion-lite';
import { track } from '../analytics';
import type { Vert } from './quote';

type Data = { NAMES: Record<Vert, string[]>; ROWS: Record<Vert, string[][]> };

export function initPlanCols(root: HTMLElement): void {
  const host = root.querySelector<HTMLElement>('[data-plan-cols]');
  const seg = document.getElementById('p-vert');
  if (!host || !seg || host.dataset['ready']) return;
  host.dataset['ready'] = '1';
  const data = JSON.parse(host.dataset['planCols'] ?? '{}') as Data;
  const cols = [...host.querySelectorAll<HTMLElement>('.p-col')];
  const yes = root.querySelector<HTMLTemplateElement>('template[data-cell-yes]');
  const no = root.querySelector<HTMLTemplateElement>('template[data-cell-no]');

  const setValue = (cell: HTMLElement, v: string) => {
    cell.dataset['v'] = v;
    const tpl = v === '✓' ? yes : v === '—' ? no : null;
    if (tpl) cell.replaceChildren(tpl.content.cloneNode(true));
    else {
      const s = document.createElement('span');
      s.className = 'mono p-txt';
      s.textContent = v;
      cell.replaceChildren(s);
    }
  };

  seg.addEventListener('seg:change', (e) => {
    const vert = ((e as CustomEvent<{ value?: string }>).detail.value ?? 'clinic') as Vert;
    const names = data.NAMES[vert];
    const rows = data.ROWS[vert];
    if (!names || !rows) return;
    track('pricing_toggle', { vertical: vert });
    cols.forEach((col, i) => {
      const name = col.querySelector<HTMLElement>('[data-plan-name]');
      const keys = [...col.querySelectorAll<HTMLElement>('[data-k]')];
      const vals = [...col.querySelectorAll<HTMLElement>('[data-v]')];
      const changedK = keys.filter((k, r) => k.textContent !== rows[r]?.[0]);
      const fading = [...(name && name.textContent !== names[i] ? [name] : []), ...changedK];
      const delay = i * 40;
      void Promise.all(
        fading.map((el) =>
          animate(el, [{ opacity: 1 }, { opacity: 0 }], {
            duration: 120,
            delay,
            easing: EASE_OUT,
            fill: 'forwards',
          }),
        ),
      ).then(() => {
        if (name) name.textContent = names[i] ?? '';
        keys.forEach((k, r) => (k.textContent = rows[r]?.[0] ?? ''));
        vals.forEach((c, r) => {
          const v = rows[r]?.[i + 1] ?? '';
          if (c.dataset['v'] === v) return;
          setValue(c, v);
          void animate(
            c.closest('.p-row') ?? c,
            [{ backgroundColor: 'var(--paper-3)' }, { backgroundColor: 'transparent' }],
            { duration: 600, easing: EASE_OUT },
          );
        });
        fading.forEach(
          (el) =>
            void animate(
              el,
              [
                { opacity: 0, transform: 'translateY(6px)' },
                { opacity: 1, transform: 'none' },
              ],
              { duration: 240, easing: EASE_OUT },
            ),
        );
      });
    });
  });
}
