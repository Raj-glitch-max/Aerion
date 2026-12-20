/** §7.9 Vertical tabs behaviour. */
import { animate, EASE_INOUT, EASE_OUT } from './motion-lite';

export function initVerticalTabs(root: HTMLElement): void {
  if (root.dataset['ready']) return;
  root.dataset['ready'] = '1';
  const list = root.querySelector<HTMLElement>('[role=tablist]');
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role=tab]')];
  const panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls') ?? ''));
  const ind = root.querySelector<HTMLElement>('.vt-ind');
  let current = Math.max(
    0,
    tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'),
  );

  const placeIndicator = () => {
    const t = tabs[current];
    if (!t || !ind || !list) return;
    root.style.setProperty('--i', String(current));
    ind.style.setProperty('--x', `${t.offsetLeft}px`);
    ind.style.setProperty('--w', `${t.offsetWidth}px`);
  };

  const select = (i: number, focus: boolean) => {
    const next = Math.max(0, Math.min(tabs.length - 1, i));
    const t = tabs[next];
    if (!t) return;
    if (focus) t.focus();
    if (next === current) return;
    const oldPanel = panels[current];
    const newPanel = panels[next];
    tabs.forEach((tab, j) => {
      tab.setAttribute('aria-selected', String(j === next));
      tab.tabIndex = j === next ? 0 : -1;
    });
    current = next;
    placeIndicator();
    if (list && list.scrollWidth > list.clientWidth) {
      t.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    }
    root.dispatchEvent(new CustomEvent('tabs:change', { bubbles: true, detail: { index: next } }));
    const show = () => {
      panels.forEach((p) => {
        if (p) p.hidden = p !== newPanel;
      });
      if (newPanel)
        void animate(
          newPanel,
          [
            { opacity: 0, transform: 'translateY(12px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 280, easing: EASE_OUT },
        );
    };
    if (oldPanel && !oldPanel.hidden) {
      void animate(oldPanel, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 140,
        easing: EASE_INOUT,
        fill: 'forwards',
      }).then(() => {
        oldPanel.getAnimations().forEach((a) => a.cancel());
        if (current === next) show();
      });
    } else show();
  };

  tabs.forEach((t, i) => t.addEventListener('click', () => select(i, false)));
  list?.addEventListener('keydown', (e) => {
    const cur = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (cur < 0) return;
    const map: Record<string, number> = {
      ArrowDown: cur + 1,
      ArrowRight: cur + 1,
      ArrowUp: cur - 1,
      ArrowLeft: cur - 1,
      Home: 0,
      End: tabs.length - 1,
    };
    const n = map[e.key];
    if (n === undefined) return;
    e.preventDefault();
    select(n, true);
  });
  placeIndicator();
  new ResizeObserver(placeIndicator).observe(root);
}
