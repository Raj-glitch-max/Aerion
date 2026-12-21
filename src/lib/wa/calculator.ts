/**
 * §14.2.5 cost calculator island. On input: the value bubble follows the thumb, the breakdown
 * updates at once, the total tweens over 400ms (§8.18, rAF, no GSAP), and one polite
 * announcement goes out 500ms after the last change. `aria-valuetext` reads "N reminders".
 */
import { tweenNumber } from '../ui/motion-lite';
import { inr } from '../format';
import { REM, cost, costText } from './cost';

export function initCalc(root: HTMLElement): void {
  if (root.dataset['ready']) return;
  root.dataset['ready'] = '1';
  const input = root.querySelector<HTMLInputElement>('input[type="range"]');
  const wrap = root.querySelector<HTMLElement>('.wa-range');
  const q = (s: string) => root.querySelector<HTMLElement>(s);
  const [rem, line, base, gst, total, live] = [
    q('[data-rem]'),
    q('[data-line]'),
    q('[data-base]'),
    q('[data-gst]'),
    q('[data-total]'),
    q('[data-total-live]'),
  ];
  if (!input || !wrap || !total) return;
  const totalEl = total;
  let shown = cost(Number(input.value)).total;
  let timer = 0;

  const update = () => {
    const n = Number(input.value);
    const t = costText(n);
    wrap.style.setProperty('--p', String((n - REM.min) / (REM.max - REM.min)));
    input.setAttribute('aria-valuetext', t.valuetext);
    if (rem) rem.textContent = t.rem;
    if (line) line.textContent = t.line;
    if (base) base.textContent = t.base;
    if (gst) gst.textContent = t.gst;
    const to = cost(n).total;
    void tweenNumber(totalEl, shown, to, 400, (v) => {
      totalEl.textContent = inr(Math.round(v));
    });
    shown = to;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (live) live.textContent = `${t.valuetext}: ${t.total} a month`;
    }, 500);
  };
  input.addEventListener('input', update);
  input.addEventListener('change', update);
}
