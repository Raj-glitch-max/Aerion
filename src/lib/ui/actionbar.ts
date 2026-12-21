/**
 * §7.4 Mobile action bar: shows once the hero's bottom edge leaves the viewport, hides again in
 * the hero and while the footer is more than 30% visible, and while a `[data-hide-mbar]` section
 * (the pricing configurator, whose summary is a bottom sheet) is on screen. Field focus hiding is
 * pure CSS.
 */
export function initActionBar(): void {
  const bar = document.querySelector<HTMLElement>('[data-mbar]');
  if (!bar || bar.dataset['ready']) return;
  bar.dataset['ready'] = '1';
  document.body.classList.add('has-mbar');
  const hero =
    document.querySelector<HTMLElement>('[data-hero]') ??
    document.querySelector<HTMLElement>('main > :first-child');
  let pastHero = !hero;
  let footerIn = false;
  const owners = new Set<Element>();
  const sync = () => bar.classList.toggle('show', pastHero && !footerIn && owners.size === 0);
  const own = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? owners.add(e.target) : owners.delete(e.target)));
    sync();
  });
  document.querySelectorAll('[data-hide-mbar]').forEach((el) => own.observe(el));

  if (hero) {
    new IntersectionObserver(([e]) => {
      if (!e) return;
      pastHero = !e.isIntersecting && e.boundingClientRect.top < 0;
      sync();
    }).observe(hero);
  }
  const footer = document.querySelector('[data-footer]');
  if (footer) {
    new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        // "more than 30% visible": of the footer, or of the viewport when the footer is taller
        const vis = e.intersectionRect.height;
        footerIn = vis > 0.3 * Math.min(e.boundingClientRect.height, window.innerHeight);
        sync();
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1] },
    ).observe(footer);
  }
  sync();
}
