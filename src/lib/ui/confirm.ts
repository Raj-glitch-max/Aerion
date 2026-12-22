/**
 * MP §7.3 steps 3 and 4: a sent form fades out, its confirmation takes the same place at the same
 * height, so nothing below jumps, the beacon rises, and focus moves to the confirmation's heading.
 * Reduced motion: the confirmation is just there.
 */
import { animate, reduced, EASE_OUT } from './motion-lite';

export async function showConfirmation(form: HTMLElement, done: HTMLElement): Promise<void> {
  const still = reduced();
  if (!still)
    await animate(form, [{ opacity: 1 }, { opacity: 0 }], {
      duration: 200,
      easing: EASE_OUT,
      fill: 'forwards',
    });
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
