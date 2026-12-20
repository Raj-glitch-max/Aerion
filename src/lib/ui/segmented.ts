/** §7.8 Segmented control behaviour. */
export function initSegmented(group: HTMLElement): void {
  if (group.dataset['ready']) return;
  group.dataset['ready'] = '1';
  const buttons = [...group.querySelectorAll<HTMLButtonElement>(':scope > button')];

  const select = (index: number, focus: boolean) => {
    const i = Math.max(0, Math.min(buttons.length - 1, index));
    buttons.forEach((b, j) => {
      b.setAttribute('aria-pressed', String(i === j));
      b.tabIndex = i === j ? 0 : -1;
    });
    group.style.setProperty('--i', String(i));
    const btn = buttons[i];
    if (!btn) return;
    if (focus) btn.focus();
    const scroller = group.parentElement;
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      btn.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    }
    group.dispatchEvent(
      new CustomEvent('seg:change', {
        bubbles: true,
        detail: { index: i, value: btn.dataset['value'] },
      }),
    );
  };

  buttons.forEach((b, i) => b.addEventListener('click', () => select(i, false)));
  group.addEventListener('keydown', (e) => {
    const cur = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (cur < 0) return;
    const keys: Record<string, number> = {
      ArrowRight: cur + 1,
      ArrowDown: cur + 1,
      ArrowLeft: cur - 1,
      ArrowUp: cur - 1,
      Home: 0,
      End: buttons.length - 1,
    };
    const next = keys[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(next, true);
  });
}
