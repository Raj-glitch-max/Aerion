/**
 * §8.13 Form submit morph. Runs after validation (validate.ts stops invalid submits first).
 * The button narrows to a 52px circle, a hairline spinner shows if the request passes 400ms,
 * success draws a ✓ and crossfades the compartment to the confirmation (focus moves to its
 * heading), failure morphs back and shows a toast, with the business email once it is set.
 * Reduced motion: the button text changes to "Sending…" and then the confirmation shows. Without
 * JS the form posts normally and the Worker redirects back to the confirmation (D-095).
 */
import { animate, reduced, EASE_OUT, EASE_INOUT } from './motion-lite';
import { toast } from './toast';
import { track } from '../analytics';
// a named JSON import: only the address is bundled, not the whole site.json
import { show } from './validate';
import { initTurnstile } from './turnstile';
import { pulse } from '../motion/micro';

const SPIN =
  '<svg class="btn-spin" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="13.4 40" /></svg>';
const TICK =
  '<svg class="btn-tick" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SubmitOpts {
  /** analytics event fired on success, with source_page and the form's `type` (§17) */
  event?: string;
}

export function initSubmit(form: HTMLFormElement, opts: SubmitOpts = {}): void {
  initTurnstile(form);
  const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const wrap = form.closest<HTMLElement>('[data-form-wrap]');
  const done = wrap?.querySelector<HTMLElement>('[data-form-done]');
  if (!btn) return;
  // keep the label in one span so it can fade without touching the box
  const label = document.createElement('span');
  label.className = 'btn-l';
  label.append(...btn.childNodes);
  btn.append(label);
  const labelHtml = label.innerHTML;
  let pending = false;

  const morphBack = async () => {
    btn.querySelector('.btn-spin')?.remove();
    btn.classList.remove('is-busy');
    if (!reduced()) {
      const w = btn.dataset['w'] ?? '';
      await animate(
        btn,
        [
          { width: '52px', borderRadius: '26px' },
          { width: w, borderRadius: '10px' },
        ],
        {
          duration: 300,
          easing: EASE_INOUT,
        },
      );
    }
    btn.style.width = '';
    btn.style.borderRadius = '';
    label.innerHTML = labelHtml;
    label.style.opacity = '';
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (pending) return;
    pending = true;
    btn.setAttribute('aria-disabled', 'true');
    form.setAttribute('aria-busy', 'true'); // MP §11 doherty: pending is announced at once
    const still = reduced();
    let spinTimer = 0;
    if (still) label.textContent = 'Sending…';
    else {
      const w = `${btn.getBoundingClientRect().width}px`;
      btn.dataset['w'] = w;
      btn.style.width = w;
      void animate(label, [{ opacity: 1 }, { opacity: 0 }], {
        duration: 120,
        easing: EASE_OUT,
        fill: 'forwards',
      });
      btn.classList.add('is-busy');
      label.style.opacity = '0';
      void animate(
        btn,
        [
          { width: w, borderRadius: '10px' },
          { width: '52px', borderRadius: '26px' },
        ],
        {
          duration: 300,
          easing: EASE_INOUT,
        },
      );
      btn.style.width = '52px';
      btn.style.borderRadius = '26px';
      spinTimer = window.setTimeout(() => btn.insertAdjacentHTML('beforeend', SPIN), 400);
    }
    let ok: boolean;
    // §17.1: a 400 names the field the server rejected; show it there instead of the toast
    let fieldErr: {
      el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      message: string;
    } | null = null;
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      ok = res.ok;
      if (res.status === 400) {
        const body = (await res.json().catch(() => null)) as {
          field?: string;
          message?: string;
        } | null;
        const el = body?.field
          ? form.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
              `[name="${CSS.escape(body.field)}"]`,
            )
          : null;
        if (el && body?.message && el.type !== 'hidden') fieldErr = { el, message: body.message };
      }
    } catch {
      ok = false;
    }
    clearTimeout(spinTimer);
    btn.querySelector('.btn-spin')?.remove();
    form.removeAttribute('aria-busy');
    if (!ok) {
      await morphBack();
      btn.removeAttribute('aria-disabled');
      pending = false;
      if (fieldErr) {
        show(fieldErr.el, fieldErr.message);
        fieldErr.el.focus();
        return;
      }
      // the business email once it is set (FormGuard's data-mailto), else just try again later
      const mailto = form.querySelector('[data-mailto]')?.getAttribute('data-mailto');
      if (mailto)
        toast("Couldn't send. Please try again, or", 8000, {
          href: mailto,
          label: 'email us instead.',
        });
      else toast("Couldn't send. Please try again in a few minutes.", 8000);
      return;
    }
    if (opts.event) {
      const type = new FormData(form).get('type');
      track(opts.event, {
        source_page: location.pathname,
        ...(typeof type === 'string' ? { type } : {}),
      });
    }
    if (!still) {
      btn.insertAdjacentHTML('beforeend', TICK);
      const p = btn.querySelector('.btn-tick path');
      if (p)
        void animate(p, [{ strokeDashoffset: 24 }, { strokeDashoffset: 0 }], {
          duration: 400,
          easing: EASE_OUT,
          fill: 'both',
        });
      await wait(400);
      // MP §7.3: the ✓ is complete; confirm it with one pulse, then crossfade 300ms later
      btn.style.overflow = 'visible';
      pulse(btn, { scale: 1.6 });
      await wait(300);
    } else pulse(btn); // reduced motion: the 1.5s static outline
    if (done) {
      if (!still)
        await animate(form, [{ opacity: 1 }, { opacity: 0 }], {
          duration: 200,
          easing: EASE_OUT,
          fill: 'forwards',
        });
      // the confirmation takes the compartment's place at the same height: nothing below jumps
      done.style.minHeight = `${form.offsetHeight}px`;
      form.hidden = true;
      done.hidden = false;
      void animate(
        done,
        [
          { opacity: 0, transform: 'translateY(12px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 400, easing: EASE_OUT },
      );
      const stem = done.querySelector<HTMLElement>('[data-done-bcn] i');
      const head = done.querySelector<HTMLElement>('[data-done-bcn] b');
      if (stem && head && !still) {
        const o = { duration: 400, delay: 200, easing: EASE_OUT, fill: 'backwards' } as const;
        void animate(stem, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], o);
        void animate(head, [{ transform: 'translateY(28px)' }, { transform: 'none' }], o);
      }
      (done.querySelector<HTMLElement>('[tabindex="-1"]') ?? done).focus();
    }
  });
}
