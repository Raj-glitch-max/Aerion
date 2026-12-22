/**
 * §20.1.2, D-117: the build wraps every heading's last two words in `.hw`. A pair is kept on one
 * line (`.hw.on`, white-space: nowrap) only where it fits its heading's box: a long pair in a
 * narrow hero column ("Fewer no-shows.") would otherwise run into the next column. One batched
 * pass: add every class, read every box, take back the ones that overflow. Re-run on resize and
 * when fonts finish loading. Without JS headings wrap as the browser chooses, and so does a
 * heading that is hidden during the pass (a form's confirmation): nobody knows yet if it fits.
 */
export function initWidows(): void {
  const spans = [...document.querySelectorAll<HTMLElement>('.hw')];
  if (!spans.length) return;
  const run = () => {
    spans.forEach((s) => s.classList.add('on'));
    const out = spans.filter((s) => {
      const h = s.closest('h1, h2, h3');
      if (!h) return false;
      const hr = h.getBoundingClientRect();
      const lines = [...s.getClientRects()];
      return !lines.length || lines.some((r) => r.right > hr.right + 1 || r.left < hr.left - 1);
    });
    out.forEach((s) => s.classList.remove('on'));
  };
  run();
  void document.fonts.ready.then(run);
  let t = 0;
  addEventListener('resize', () => {
    clearTimeout(t);
    t = window.setTimeout(run, 150);
  });
}
