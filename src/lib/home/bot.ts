/**
 * §8.14 Bot demo. Quick replies only: Book → doctor → day → slot → confirmation, with Timings,
 * Fees and Location answering once and returning to the menu. Works with or without motion;
 * under reduced motion replies are immediate, nothing rises, and the ring becomes a static
 * outline for 1.5s (§8.19). Copy comes from content (BOT/BOTS) via `data-bot` JSON.
 * `data-bot-key="lang"` (home: switch sets `lang` on the screen) or `"vertical"` (WhatsApp page:
 * switch swaps the business name, initial and card title). Events carry that key (§17.5).
 */
import { animate, reduced, EASE_OUT } from '../ui/motion-lite';
import { fill } from '../content';
import { track } from '../analytics';
import { pulse, arc } from '../motion/micro';

export interface Script {
  hi: string;
  menu: string[];
  doc: string;
  docs: string[];
  day: string;
  days: string[];
  slot: string;
  slots: string[];
  /** template with {d} {day} {t} */
  confirm: string;
  answers: string[];
  again: string;
  online: string;
  typing: string;
  /** vertical scripts (WhatsApp page): business name, avatar initial and the card title */
  name?: string;
  initial?: string;
  cta?: string;
}

type Stage = 'menu' | 'doc' | 'day' | 'slot' | 'done';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function initBot(root: HTMLElement): void {
  const scripts = JSON.parse(root.dataset['bot'] ?? '{}') as Record<string, Script>;
  const logEl = root.querySelector<HTMLElement>('[role="log"]');
  const foot = root.querySelector<HTMLElement>('[data-bot-replies]');
  const status = root.querySelector<HTMLElement>('[data-status]');
  const screen = root.querySelector<HTMLElement>('.ps');
  const phone = root.querySelector<HTMLElement>('.ph');
  const card = root.querySelector<HTMLElement>('[data-bot-card]');
  const tick = root.querySelector<HTMLTemplateElement>('template[data-tick]');
  if (!logEl || !foot) return;
  const log: HTMLElement = logEl;
  const key = root.dataset['botKey'] === 'vertical' ? 'vertical' : 'lang';
  let lang = Object.keys(scripts)[0] ?? 'en';
  let s = scripts[lang];
  let stage: Stage = 'menu';
  let doc = '';
  let day = '';
  let busy = false;
  let started = false;
  let gen = 0;

  const scrollDown = () =>
    log.scrollTo({ top: log.scrollHeight, behavior: reduced() ? 'auto' : 'smooth' });

  const bubble = (text: string, from: 'me' | 'bot', origin?: DOMRect) => {
    const b = document.createElement('div');
    b.className = `bub ${from}`;
    // ✓ is drawn as an icon (Geist has no ✓, D-012)
    text.split('✓').forEach((part, k) => {
      if (k > 0 && tick) b.appendChild(tick.content.cloneNode(true));
      b.appendChild(document.createTextNode(part));
    });
    log.appendChild(b);
    if (origin && !reduced()) {
      // MP §4.11: the tapped quick reply travels into the log on a gentle bow (280ms)
      const r = b.getBoundingClientRect();
      void arc(b, { x: origin.right - r.right, y: origin.top - r.top }, { x: 0, y: 0 }, 280);
    } else
      void animate(
        b,
        [
          { opacity: 0, transform: 'translateY(12px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 280, easing: EASE_OUT },
      );
    const path = b.querySelector('.ic path');
    if (path)
      void animate(path, [{ strokeDashoffset: 24 }, { strokeDashoffset: 0 }], {
        duration: 400,
        easing: EASE_OUT,
      });
    scrollDown();
    return b;
  };

  const replies = async (opts: string[], focus: boolean) => {
    foot.replaceChildren();
    const g = document.createElement('div');
    g.className = 'qrs';
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', 'Reply options');
    opts.forEach((o, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'qr';
      b.textContent = o;
      b.addEventListener('click', () => void choose(o, i, b.getBoundingClientRect()));
      g.appendChild(b);
    });
    foot.appendChild(g);
    const btns = [...g.querySelectorAll<HTMLElement>('button')];
    btns.forEach((b, i) => {
      void animate(
        b,
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 280, delay: 120 + i * 40, easing: EASE_OUT, fill: 'backwards' },
      );
    });
    if (focus) btns[0]?.focus({ preventScroll: true });
  };

  const typing = async (my: number) => {
    if (reduced() || !s) return;
    if (status) status.textContent = s.typing;
    const t = document.createElement('div');
    t.className = 'typing';
    t.setAttribute('aria-hidden', 'true');
    t.innerHTML = '<span></span><span></span><span></span>';
    log.appendChild(t);
    scrollDown();
    await wait(600);
    t.remove();
    if (status && my === gen) status.textContent = s.online;
  };

  const confirmed = () => {
    track('bot_demo_complete', { [key]: lang });
    // MP §5.1 commit pulse with §8.14's numbers; reduced motion: the 1.5s static outline
    if (phone) pulse(phone, { inset: -10, scale: 1.12, opacity: 0.9, duration: 800 });
    if (card && card.hidden) {
      card.hidden = false;
      void animate(
        card,
        [
          { opacity: 0, transform: 'translateY(16px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 600, easing: EASE_OUT },
      );
    }
  };

  async function choose(label: string, i: number, origin?: DOMRect): Promise<void> {
    if (busy || !s) return;
    busy = true;
    const my = gen;
    if (!started) {
      started = true;
      track('bot_demo_start', { [key]: lang });
    }
    if (stage === 'done') {
      reset(true);
      busy = false;
      return;
    }
    foot?.replaceChildren();
    bubble(label, 'me', origin);
    let text: string;
    let next: string[] = s.menu;
    if (stage === 'menu') {
      if (i === 0) {
        stage = 'doc';
        text = s.doc;
        next = s.docs;
      } else {
        text = s.answers[i] ?? '';
      }
    } else if (stage === 'doc') {
      doc = label;
      stage = 'day';
      text = s.day;
      next = s.days;
    } else if (stage === 'day') {
      day = label;
      stage = 'slot';
      text = s.slot;
      next = s.slots;
    } else {
      stage = 'done';
      text = fill(s.confirm, { d: doc, day, t: label });
      next = [s.again];
    }
    await typing(my);
    if (my !== gen) return;
    bubble(text, 'bot');
    await replies(next, true);
    if (stage === 'done') confirmed();
    busy = false;
  }

  /** vertical switch: business name (keeping the CONCEPT tag), avatar initial, card title */
  function identity(sc: Script): void {
    const name = root.querySelector('.ch-name')?.firstChild;
    if (name && sc.name) name.textContent = `${sc.name} `;
    const av = root.querySelector('.ch-av');
    if (av && sc.initial) av.textContent = sc.initial;
    const title = card?.querySelector('[data-bot-cta]');
    if (title && sc.cta) title.textContent = sc.cta;
    if (card && !card.hidden) card.hidden = true;
  }

  function reset(focus: boolean): void {
    gen++;
    busy = false;
    stage = 'menu';
    doc = day = '';
    if (!s) return;
    log.replaceChildren();
    if (status) status.textContent = s.online;
    bubble(s.hi, 'bot');
    void replies(s.menu, focus);
  }

  // Server rendered the English greeting and menu: take them over.
  foot
    .querySelectorAll<HTMLButtonElement>('button')
    .forEach((b, i) =>
      b.addEventListener('click', () => void choose(b.textContent?.trim() ?? '', i)),
    );

  root.querySelector('[data-seg]')?.addEventListener('seg:change', (e) => {
    const v = (e as CustomEvent<{ value?: string }>).detail.value ?? 'en';
    if (!scripts[v] || v === lang) return;
    lang = v;
    s = scripts[v];
    const swap = () => {
      if (key === 'lang') screen?.setAttribute('lang', v);
      else if (s) identity(s);
      reset(false);
      void animate(screen ?? log, [{ opacity: 0 }, { opacity: 1 }], {
        duration: 280,
        easing: EASE_OUT,
      });
    };
    if (reduced() || !screen) swap();
    else
      void animate(screen, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 150,
        easing: EASE_OUT,
        fill: 'forwards',
      }).then(swap);
  });
}
