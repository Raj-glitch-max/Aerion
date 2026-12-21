/**
 * §7.2 nav states (scrolled, hidden, over night), the Solutions mega panel, and the §7.3 mobile
 * menu. Overlays announce themselves with `aerion:lock` (detail: true/false) so the Phase 3
 * motion layer can stop and restart Lenis (§8.4).
 */
import { reduced } from './motion-lite';

const lock = (on: boolean) =>
  document.dispatchEvent(new CustomEvent('aerion:lock', { detail: on }));
const FOCUSABLE =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

export function initNav(): void {
  const nav = document.querySelector<HTMLElement>('[data-nav]');
  if (!nav || nav.dataset['ready']) return;
  nav.dataset['ready'] = '1';
  initScroll(nav);
  initMega(nav);
  initMenu(nav);
}

/* ---------- scroll states ---------- */
function initScroll(nav: HTMLElement): void {
  let lastY = window.scrollY;
  let anchorY = lastY; // where the current direction started
  let dir = 0;
  let ticking = false;

  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const d = y > lastY ? 1 : y < lastY ? -1 : dir;
    if (d !== dir) {
      dir = d;
      anchorY = lastY;
    }
    lastY = y;
    nav.classList.toggle('scrolled', y >= 80);
    const busy =
      nav.contains(document.activeElement) ||
      nav.querySelector('[data-mega-trigger]')?.getAttribute('aria-expanded') === 'true' ||
      document.documentElement.classList.contains('menu-open');
    if (busy || dir < 0 || y < 400) nav.classList.remove('hide');
    else if (dir > 0 && y - anchorY > 8) nav.classList.add('hide');
  };
  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  nav.addEventListener('focusin', () => nav.classList.remove('hide'));
  update();

  // Over night sections the nav turns dark. Phase 3 drives this from the night scrub (§8.9).
  const nights = [...document.querySelectorAll<HTMLElement>('main .nt, footer.nt')];
  if (nights.length) {
    const under = new Set<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => (e.isIntersecting ? under.add(e.target) : under.delete(e.target)));
        // under the night scrub (§8.9) nightScrub.ts owns this class
        if (document.documentElement.classList.contains('scrub')) return;
        nav.classList.toggle('night', under.size > 0);
      },
      { rootMargin: '0px 0px -100% 0px' },
    );
    nights.forEach((n) => io.observe(n));
  }
}

/* ---------- mega panel ---------- */
function initMega(nav: HTMLElement): void {
  const trigger = nav.querySelector<HTMLButtonElement>('[data-mega-trigger]');
  const panel = nav.querySelector<HTMLElement>('[data-mega]');
  if (!trigger || !panel) return;
  const items = () => [...panel.querySelectorAll<HTMLAnchorElement>('.mega-link')];
  // MP §5.6: a scrim over the page while the panel is open; clicking it closes (document handler)
  const scrim = document.querySelector<HTMLElement>('[data-mega-scrim]');
  let openTimer = 0;
  let closeTimer = 0;
  let hideTimer = 0;

  const isOpen = () => trigger.getAttribute('aria-expanded') === 'true';
  const open = (focusFirst = false) => {
    clearTimeout(closeTimer);
    clearTimeout(hideTimer);
    if (!isOpen()) {
      trigger.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      // MP §4.5: compartments stagger by distance from the trigger's centre, nearest first
      const tr = trigger.getBoundingClientRect();
      const cx = tr.left + tr.width / 2;
      const cells = [...panel.querySelectorAll<HTMLElement>('.mega-item')];
      cells
        .map((c) => {
          const r = c.getBoundingClientRect();
          return { c, d: Math.abs(r.left + r.width / 2 - cx) };
        })
        .sort((x, y) => x.d - y.d)
        .forEach(({ c }, k) => c.style.setProperty('--k', String(k)));
      requestAnimationFrame(() => panel.classList.add('open'));
      scrim?.classList.add('on');
      lock(true);
    }
    if (focusFirst) items()[0]?.focus();
  };
  const close = (returnFocus = false) => {
    clearTimeout(openTimer);
    if (!isOpen()) return;
    trigger.setAttribute('aria-expanded', 'false');
    panel.classList.remove('open');
    scrim?.classList.remove('on');
    hideTimer = window.setTimeout(() => (panel.hidden = true), reduced() ? 0 : 200);
    lock(false);
    if (returnFocus) trigger.focus();
  };

  trigger.addEventListener('click', () => (isOpen() ? close() : open()));
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      open(true);
    }
  });
  panel.addEventListener('keydown', (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close(true);
    } else if (
      i >= 0 &&
      ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(e.key)
    ) {
      e.preventDefault();
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? list.length - 1
            : (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + list.length) %
              list.length;
      list[next]?.focus();
    }
  });
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close(true);
  });
  nav.addEventListener('focusout', (e) => {
    const to = e.relatedTarget as Node | null;
    if (isOpen() && (!to || (!panel.contains(to) && to !== trigger))) close();
  });
  document.addEventListener('click', (e) => {
    if (isOpen() && !nav.contains(e.target as Node)) close();
  });

  // hover intent: 120ms to open, 200ms leave grace (fine pointers only)
  if (matchMedia('(pointer: fine)').matches) {
    const enter = () => {
      clearTimeout(closeTimer);
      if (!isOpen()) openTimer = window.setTimeout(() => open(), 120);
    };
    const leave = () => {
      clearTimeout(openTimer);
      closeTimer = window.setTimeout(() => close(), 200);
    };
    [trigger, panel].forEach((el) => {
      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointerleave', leave);
    });
  }
}

/* ---------- mobile menu ---------- */
function initMenu(nav: HTMLElement): void {
  const btn = nav.querySelector<HTMLButtonElement>('[data-menu-trigger]');
  const menu = document.querySelector<HTMLElement>('[data-menu]');
  if (!btn || !menu) return;
  const root = document.documentElement;
  const outside = () =>
    [...document.body.children].filter(
      (el) => el !== menu && el !== nav && !el.contains(nav) && el.tagName !== 'SCRIPT',
    ) as HTMLElement[];
  let timer = 0;

  const isOpen = () => btn.getAttribute('aria-expanded') === 'true';
  const open = () => {
    clearTimeout(timer);
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-label', 'Close menu');
    menu.hidden = false;
    root.classList.add('menu-open');
    outside().forEach((el) => (el.inert = true));
    requestAnimationFrame(() => menu.classList.add('open'));
    lock(true);
    menu.querySelector<HTMLElement>('.mm-link')?.focus({ preventScroll: true });
  };
  const close = () => {
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Menu');
    menu.classList.remove('open');
    menu.classList.add('closing');
    outside().forEach((el) => (el.inert = false));
    timer = window.setTimeout(
      () => {
        menu.hidden = true;
        menu.classList.remove('closing');
        root.classList.remove('menu-open');
      },
      reduced() ? 0 : 450,
    );
    lock(false);
    btn.focus();
  };

  btn.addEventListener('click', () => (isOpen() ? close() : open()));
  document.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    // trap: the nav bar (lockup, WhatsApp, close button) plus the menu
    const f = [
      ...nav.querySelectorAll<HTMLElement>(FOCUSABLE),
      ...menu.querySelectorAll<HTMLElement>(FOCUSABLE),
    ].filter((el) => el.offsetParent !== null);
    const first = f[0];
    const last = f[f.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  menu.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a')) close();
  });
  matchMedia('(min-width: 901px)').addEventListener('change', (m) => {
    if (m.matches && isOpen()) close();
  });
}
