/**
 * §8.18 legal TOC scroll-spy: the clause whose heading crosses the band at 30–40% of the viewport
 * (IntersectionObserver, rootMargin −30% 0 −60%) marks its TOC link with aria-current="location";
 * CSS gives it --ink text and an --ink left rule over 160ms. Clicks land the clause 96px below
 * the top: the root's scroll-padding (88px) plus the headings' 8px scroll-margin, which Lenis
 * and native scrolling both honour (D-094).
 */
export function initToc(toc: HTMLElement): void {
  if (toc.dataset['ready']) return;
  toc.dataset['ready'] = '1';
  const links = new Map<string, HTMLAnchorElement>();
  toc.querySelectorAll<HTMLAnchorElement>('[data-toc-link]').forEach((a) => {
    links.set(a.dataset['tocLink'] ?? '', a);
  });
  const heads = [...links.keys()]
    .map((id) => document.getElementById(id))
    .filter((h): h is HTMLElement => h !== null);
  const set = (id: string) =>
    links.forEach((a, k) => {
      if (k === id) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  const io = new IntersectionObserver(
    (entries) => {
      const hit = entries.filter((e) => e.isIntersecting).map((e) => e.target.id);
      const last = hit[hit.length - 1];
      if (last) set(last);
    },
    { rootMargin: '-30% 0px -60% 0px' },
  );
  heads.forEach((h) => io.observe(h));
  if (heads[0]) set(heads[0].id);
}
