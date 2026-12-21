/**
 * §13.3 configurator island (vanilla TS, no GSAP: works under reduced motion). A small state
 * object and a render function: radio cards pick the package, switches the add-ons (included
 * ones lock "Included" under Growth Plus), steppers the extra and city pages. The total and the
 * advance tween 400ms (§8.8); the live region announces the final values once (§16.1). Summary
 * lines enter and leave by height (§8.18). On ≤900px the summary is a bottom sheet.
 */
import { animate, tweenNumber, reduced, EASE_OUT } from '../ui/motion-lite';
import { track } from '../analytics';
import { pulse } from '../motion/micro';
import { inr } from '../format';
// a named JSON import: only the address is bundled
import { email } from '../../../content/site.json';
import { LABELS } from '../../../content/polish.json';
import {
  ADDONS,
  BASE,
  CITY_EACH,
  PAGE_EACH,
  included,
  quote,
  encodeQuote,
  quoteMailto,
  type QuoteState,
  type Vert,
} from './quote';

export function initQuote(root: HTMLElement): void {
  if (root.dataset['ready']) return;
  root.dataset['ready'] = '1';
  const names = JSON.parse(root.dataset['names'] ?? '{}') as Record<Vert, string[]>;
  const s: QuoteState = { vert: 'clinic', pkg: 1, add: {}, pages: 0, city: 0 };

  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const radios = [...root.querySelectorAll<HTMLInputElement>('input[name="pkg"]')];
  const lines = $('[data-lines]');
  const totalEl = $('[data-total]');
  const barEl = $('[data-total-bar]');
  const advEl = $('[data-advance]');
  const balEl = $('[data-balance]');
  const live = $('[data-total-live]');
  const send = $<HTMLAnchorElement>('[data-send]');
  const mail = $<HTMLAnchorElement>('[data-mail]');
  const pagesHint = root.querySelector<HTMLElement>('#q-pages-l + [data-hint]');
  const cityHint = root.querySelector<HTMLElement>('#q-city-l + [data-hint]');
  const shown = { total: 0, advance: 0 };
  let prev = quote(s);
  shown.total = prev.total;
  shown.advance = prev.advance;

  const lineEl = (id: string, name: string, price: number) => {
    const li = document.createElement('li');
    li.className = 'p-line';
    li.dataset['id'] = id;
    const row = document.createElement('div');
    const a = document.createElement('span');
    a.textContent = name;
    const b = document.createElement('span');
    b.className = 'mono';
    b.textContent = inr(price);
    row.append(a, b);
    li.append(row);
    return li;
  };

  const renderLines = (q: ReturnType<typeof quote>) => {
    if (!lines) return;
    const have = new Map(
      [...lines.querySelectorAll<HTMLElement>('.p-line:not(.is-out)')].map((li) => [
        li.dataset['id'] ?? '',
        li,
      ]),
    );
    let after: HTMLElement | null = null;
    for (const l of q.lines) {
      let li = have.get(l.id);
      if (li) {
        have.delete(l.id);
        const [a, b] = li.querySelectorAll('span');
        if (a) a.textContent = l.name;
        if (b) b.textContent = inr(l.price);
      } else {
        li = lineEl(l.id, l.name, l.price);
        if (!reduced()) li.classList.add('is-in');
        if (after) after.after(li);
        else lines.prepend(li);
        const added = li;
        requestAnimationFrame(() => requestAnimationFrame(() => added.classList.remove('is-in')));
      }
      after = li;
    }
    have.forEach((li) => {
      if (reduced()) return li.remove();
      li.classList.add('is-out');
      li.addEventListener('transitionend', () => li.remove(), { once: true });
      setTimeout(() => li.remove(), 400);
    });
  };

  const render = () => {
    const plus = s.pkg === 2;
    const n = names[s.vert] ?? [];
    radios.forEach((r, i) => {
      const nm = r.parentElement?.querySelector('.rc-name');
      if (nm && nm.textContent !== n[i]) nm.textContent = n[i] ?? '';
    });
    for (const a of ADDONS) {
      const row = root.querySelector<HTMLElement>(`[data-addon="${a.id}"]`);
      const btn = row?.querySelector<HTMLButtonElement>('[role="switch"]');
      const meta = row?.querySelector<HTMLElement>('[data-meta]');
      if (!row || !btn) continue;
      const inc = included(s.pkg, a);
      btn.disabled = inc;
      btn.setAttribute('aria-checked', String(inc || !!s.add[a.id]));
      row.classList.toggle('is-inc', inc);
      if (meta) meta.textContent = inc ? 'INCLUDED' : `+${inr(a.price)}`;
    }
    if (pagesHint)
      pagesHint.textContent = `${plus ? 'Beyond the 7 included' : "Beyond your package's pages"} · +${inr(PAGE_EACH)} each`;
    if (cityHint)
      cityHint.textContent = `${plus ? 'Beyond the 2 included' : 'One page per area you serve'} · +${inr(CITY_EACH)} each`;

    const q = quote(s);
    renderLines(q);
    if (send) send.href = `/contact?quote=${encodeQuote(s)}`;
    if (mail) mail.href = quoteMailto(email, q);
    if (balEl) balEl.textContent = inr(q.balance);
    if (q.total !== prev.total || q.advance !== prev.advance) {
      void Promise.all([
        tweenNumber(shown, shown.total, q.total, 400, (v) => {
          shown.total = v;
          if (totalEl) totalEl.textContent = inr(v);
          if (barEl) barEl.textContent = inr(v);
        }),
        tweenNumber(advEl ?? {}, shown.advance, q.advance, 400, (v) => {
          shown.advance = v;
          if (advEl) advEl.textContent = inr(v);
        }),
      ]).then(() => {
        // announce once, after the tween (§16.1)
        if (live)
          live.textContent = `Total ${inr(q.total)}. 50% to start: ${inr(q.advance)}. Balance on launch: ${inr(q.balance)}.`;
      });
    }
    prev = q;
  };

  radios.forEach((r) =>
    r.addEventListener('change', () => {
      if (!r.checked) return;
      s.pkg = Math.max(0, Math.min(BASE.length - 1, Number(r.value)));
      render();
    }),
  );
  root.addEventListener('toggle:change', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-addon]')?.dataset['addon'];
    if (!id) return;
    s.add[id] = (e as CustomEvent<{ on: boolean }>).detail.on;
    render();
  });
  root.addEventListener('stepper:change', (e) => {
    const out = (e.target as HTMLElement).querySelector('output');
    const v = (e as CustomEvent<{ value: number }>).detail.value;
    if (out?.id === 'q-pages') s.pages = v;
    if (out?.id === 'q-city') s.city = v;
    render();
  });
  document.getElementById('p-vert')?.addEventListener('seg:change', (e) => {
    s.vert = ((e as CustomEvent<{ value?: string }>).detail.value ?? 'clinic') as Vert;
    render();
  });
  send?.addEventListener('click', () => {
    const q = quote(s);
    track('configurator_quote_sent', { pkg: s.pkg, total: q.total });
  });
  // MP §5.1: "Email this quote" is a commit action; the click event itself is delegated (email_click)
  mail?.addEventListener('click', () => {
    pulse(mail);
    track('configurator_quote_sent', { pkg: s.pkg, total: quote(s).total });
  });

  // ≤900px bottom sheet: collapsed to its 64px bar until opened (only with JS; §8.1)
  const sum = $('[data-sum]');
  const toggle = $<HTMLButtonElement>('[data-sum-toggle]');
  const body = $('#sum-body');
  if (sum && toggle && body) {
    sum.classList.add('is-sheet');
    const label = toggle.querySelector<HTMLElement>('[data-sum-label]');
    const setOpen = (open: boolean) => {
      toggle.setAttribute('aria-expanded', String(open));
      sum.classList.toggle('is-open', open);
      if (label) label.textContent = open ? LABELS.sheetClose : LABELS.sheetOpen;
    };
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      setOpen(open);
      if (open)
        void animate(body, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: EASE_OUT });
    });
    // MP §5.4 / §10: the drag loads only where the sheet exists (below 901px)
    if (matchMedia('(max-width: 900px)').matches)
      void import('./sheet').then((m) => m.initSheet(sum, toggle, body, setOpen));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sum.classList.contains('is-open')) {
        toggle.click();
        toggle.focus();
      }
    });
  }
}
