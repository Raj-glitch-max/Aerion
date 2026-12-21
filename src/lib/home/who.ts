/**
 * MP §6.3 Home 06 accordion. State commits first (`data-active`, `aria-selected`, `.is-on`),
 * then CSS tweens the columns (§4.13). Click, tap and focus activate at once; hover activates
 * after 90ms of intent on fine pointers, so a sweep across all four ends on the last one.
 * ← → Home End move focus and activate (§7.9, horizontal).
 */
export function initWho(root: HTMLElement): void {
  if (root.dataset['ready']) return;
  root.dataset['ready'] = '1';
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role=tab]')];
  const panels = [...root.querySelectorAll<HTMLElement>('[role=tabpanel]')];
  let current = 0;
  let timer = 0;

  const select = (i: number, focus = false) => {
    clearTimeout(timer);
    const next = (i + tabs.length) % tabs.length;
    if (focus) tabs[next]?.focus();
    if (next === current) return;
    current = next;
    root.dataset['active'] = String(next);
    tabs.forEach((t, j) => {
      t.setAttribute('aria-selected', String(j === next));
      t.tabIndex = j === next ? 0 : -1;
    });
    panels.forEach((p, j) => p.classList.toggle('is-on', j === next));
  };

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(i));
    t.addEventListener('focus', () => select(i));
    t.addEventListener('keydown', (e) => {
      const to =
        e.key === 'ArrowRight'
          ? i + 1
          : e.key === 'ArrowLeft'
            ? i - 1
            : e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? tabs.length - 1
                : null;
      if (to === null) return;
      e.preventDefault();
      select(to, true);
    });
  });

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const cols = [...tabs, ...panels];
    cols.forEach((el) => {
      const i = Number(el.dataset['i']);
      el.addEventListener('pointerenter', () => {
        clearTimeout(timer);
        timer = window.setTimeout(() => select(i), 90);
      });
      el.addEventListener('pointerleave', () => clearTimeout(timer));
    });
  }
}
