/**
 * §14.1.1 hero language switch: swaps hero[lang] into the `[data-h]` slots with a crossfade
 * (out 120ms, in 240ms + 6px rise; instant under reduced motion), sets `lang` on the section,
 * and fires `lang_switch{page,lang}` (§17.5).
 */
import { animate, EASE_OUT } from '../ui/motion-lite';
import { track } from '../analytics';

type Copy = Record<string, string>;

/** text with hyphenated words wrapped in `.nw` so they never break at the hyphen */
function setText(el: HTMLElement, t: string): void {
  el.replaceChildren(
    ...t.split(/(\S*-\S*)/).map((part) => {
      if (!part.includes('-')) return document.createTextNode(part);
      const s = document.createElement('span');
      s.className = 'nw';
      s.textContent = part;
      return s;
    }),
  );
}

export function initVHero(sec: HTMLElement): void {
  if (sec.dataset['ready']) return;
  sec.dataset['ready'] = '1';
  const all = JSON.parse(sec.dataset['vhero'] ?? '{}') as Record<string, Copy>;
  const seg = sec.querySelector<HTMLElement>('#v-lang');
  const box = sec.querySelector<HTMLElement>('[data-langs]');
  if (!seg || !box) return;
  seg.addEventListener('seg:change', (e) => {
    const lang = (e as CustomEvent<{ value?: string }>).detail.value ?? 'en';
    const copy = all[lang];
    if (!copy) return;
    track('lang_switch', { page: sec.dataset['page'] ?? '', lang });
    void animate(box, [{ opacity: 1 }, { opacity: 0 }], {
      duration: 120,
      easing: EASE_OUT,
      fill: 'forwards',
    }).then(() => {
      sec.querySelector('[data-split]')?.dispatchEvent(new CustomEvent('aerion:unsplit'));
      const slots = [...sec.querySelectorAll<HTMLElement>('[data-h]')];
      slots.forEach((el) => {
        const k = el.dataset['h'];
        const t = k ? copy[k] : undefined;
        if (t !== undefined) setText(el, t);
      });
      sec.setAttribute('lang', lang);
      void animate(
        box,
        [
          { opacity: 0, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 240, easing: EASE_OUT },
      );
    });
  });
}
