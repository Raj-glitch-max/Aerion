/**
 * §14.3 /work filters. State lives in the URL (`?f=clinics`, replaceState). Cards that leave fade
 * out (160ms); cards that stay or arrive rise 12px and fade in (280ms, 60ms stagger). Zero-count
 * filters are aria-disabled but still selectable: they show the empty state (§7.7). Fires
 * `work_filter{filter}` (§17.5) and announces the result count once.
 */
import { animate, EASE_OUT } from '../ui/motion-lite';
import { track } from '../analytics';

export function initWorkFilter(grid: HTMLElement): void {
  if (grid.dataset['ready']) return;
  grid.dataset['ready'] = '1';
  const chips = [
    ...document.querySelectorAll<HTMLButtonElement>('[data-work-filters] [data-filter]'),
  ];
  const cards = [...grid.querySelectorAll<HTMLElement>('[data-work-list] > li')];
  const empty = grid.querySelector<HTMLElement>('[data-work-empty]');
  const live = grid.querySelector<HTMLElement>('[data-work-live]');
  let gen = 0;

  const apply = async (key: string, fromUser: boolean) => {
    const chip = chips.find((c) => c.dataset['filter'] === key) ?? chips[0];
    if (!chip) return;
    const cat = chip.dataset['cat'] ?? 'All';
    const my = ++gen;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    const show = cards.filter((c) => cat === 'All' || c.dataset['cat'] === cat);
    const leaving = cards.filter((c) => !c.hidden && !show.includes(c));
    if (fromUser && leaving.length) {
      await Promise.all(
        leaving.map((c) =>
          animate(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: EASE_OUT }),
        ),
      );
      if (my !== gen) return;
    }
    cards.forEach((c) => (c.hidden = !show.includes(c)));
    if (empty) empty.hidden = show.length > 0;
    if (fromUser)
      show.forEach((c, i) => {
        void animate(
          c,
          [
            { opacity: 0, transform: 'translateY(12px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 280, delay: i * 60, easing: EASE_OUT, fill: 'backwards' },
        );
      });
    const url = new URL(location.href);
    if (key === 'all') url.searchParams.delete('f');
    else url.searchParams.set('f', key);
    history.replaceState(history.state, '', url);
    if (fromUser) {
      track('work_filter', { filter: key });
      if (live)
        live.textContent =
          show.length === 0
            ? 'No projects in this category yet.'
            : `${show.length} project${show.length === 1 ? '' : 's'} shown.`;
      document.dispatchEvent(new CustomEvent('aerion:layout'));
    }
  };

  chips.forEach((c) =>
    c.addEventListener('click', () => void apply(c.dataset['filter'] ?? 'all', true)),
  );
  const initial = new URL(location.href).searchParams.get('f');
  if (initial && chips.some((c) => c.dataset['filter'] === initial)) void apply(initial, false);
}
