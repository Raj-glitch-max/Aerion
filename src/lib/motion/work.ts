/**
 * §8.11 Work track. Desktop ≥1024px with motion: the section pins and vertical scroll moves the
 * card list sideways (scrub 1); the rail follows. Fine pointers also get the DRAG label, drag to
 * scroll, and the slow page scroll inside a hovered card. Keyboard focus on a card's link
 * scrolls the page to that card. Below 1024px the native snap track stays (rail in Work.astro).
 */
import { gsap, ScrollTrigger, lenis } from './clock';

const fine = () => matchMedia('(pointer: fine)').matches;

export function initWorkTrack(): void {
  const wide = matchMedia('(min-width: 1024px)').matches;
  document.querySelectorAll<HTMLElement>('[data-work]').forEach((sec) => {
    if (wide) pinTrack(sec);
    if (fine()) cardHover(sec);
  });
  // /work grid cards get the same hover preview (§8.11 "This also applies on /work")
  document.querySelectorAll<HTMLElement>('[data-work-grid]').forEach((grid) => {
    if (fine()) cardHover(grid, '.wk-card');
  });
}

function pinTrack(sec: HTMLElement): void {
  const track = sec.querySelector<HTMLElement>('[data-work-track]');
  const list = track?.querySelector<HTMLElement>('.h-track-in');
  const rail = sec.querySelector<HTMLElement>('[data-track-rail]');
  if (!track || !list) return;
  sec.classList.add('is-pinned');
  track.scrollLeft = 0;
  const dist = () => Math.max(0, list.scrollWidth - track.clientWidth);
  const tween = gsap.to(list, {
    x: () => -dist(),
    ease: 'none',
    scrollTrigger: {
      trigger: sec,
      pin: true,
      anticipatePin: 1,
      start: 'top top',
      end: () => `+=${dist()}`,
      scrub: 1,
      invalidateOnRefresh: true,
      onUpdate: (st) => rail?.style.setProperty('--p', String(st.progress)),
    },
  });
  const st = tween.scrollTrigger as ScrollTrigger;

  // Keyboard: bring a focused card into the visible strip.
  track.addEventListener('focusin', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.h-card');
    if (!card) return;
    const p = Math.min(
      1,
      Math.max(0, (card.offsetLeft - list.offsetLeft - 0) / Math.max(1, dist())),
    );
    const y = st.start + p * (st.end - st.start);
    if (lenis) lenis.scrollTo(y, { immediate: true });
    else window.scrollTo(0, y);
  });

  if (!fine()) return;
  // DRAG label + drag to scroll
  const label = document.createElement('span');
  label.className = 'drag';
  label.textContent = 'DRAG';
  label.setAttribute('aria-hidden', 'true');
  sec.appendChild(label);
  const xTo = gsap.quickTo(label, 'x', { duration: 0.4, ease: 'aOut' });
  const yTo = gsap.quickTo(label, 'y', { duration: 0.4, ease: 'aOut' });
  const place = (e: PointerEvent) => {
    const r = sec.getBoundingClientRect();
    xTo(e.clientX - r.left);
    yTo(e.clientY - r.top);
  };
  track.addEventListener('pointerenter', (e) => {
    const r = sec.getBoundingClientRect();
    gsap.set(label, { x: e.clientX - r.left, y: e.clientY - r.top });
    gsap.to(label, { scale: 1, duration: 0.28, ease: 'aOut' });
  });
  track.addEventListener('pointerleave', () =>
    gsap.to(label, { scale: 0, duration: 0.2, ease: 'aOut' }),
  );
  let down = false;
  let lastX = 0;
  let moved = 0;
  track.addEventListener('pointermove', (e) => {
    place(e);
    if (!down) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    moved += Math.abs(dx);
    if (lenis) lenis.scrollTo(lenis.scroll - dx * 1.2, { immediate: true });
  });
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    down = true;
    moved = 0;
    lastX = e.clientX;
    gsap.to(label, { scale: 0.85, duration: 0.2, ease: 'aOut' });
  });
  const up = () => {
    if (!down) return;
    down = false;
    gsap.to(label, { scale: 1, duration: 0.2, ease: 'aOut' });
  };
  window.addEventListener('pointerup', up);
  // a drag is not a click on the link under the pointer
  track.addEventListener(
    'click',
    (e) => {
      if (moved > 6) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
  track.addEventListener('dragstart', (e) => e.preventDefault());
}

/** Hovering a card scrolls its concept site slowly to show the long page; leaving returns it. */
export function cardHover(root: ParentNode, sel = '.h-card'): void {
  root.querySelectorAll<HTMLElement>(sel).forEach((card) => {
    const site = card.querySelector<HTMLElement>('[data-card-site]');
    const frame = site?.parentElement;
    if (!site || !frame) return;
    card.addEventListener('pointerenter', () => {
      const d = Math.max(0, site.scrollHeight - frame.clientHeight);
      gsap.to(site, { y: -d, duration: 4, ease: 'aInOut', overwrite: true });
    });
    card.addEventListener('pointerleave', () => {
      gsap.to(site, { y: 0, duration: 0.6, ease: 'aOut', overwrite: true });
    });
  });
}
