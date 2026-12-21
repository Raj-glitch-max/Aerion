/**
 * MP §11 loops.spec: after load, a full scroll and 2s idle, no infinite animation runs except
 * the Home marquee track; no GSAP tween repeats forever.
 */
import { test, expect } from '@playwright/test';
import { PAGES, scrollThrough } from './helpers';

for (const path of PAGES) {
  test(`only the marquee loops on ${path}`, async ({ page }) => {
    await page.goto(path);
    await scrollThrough(page);
    await page.waitForTimeout(2000);
    const loops = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations === Infinity)
        .map((a) => {
          const t = (a.effect as KeyframeEffect | null)?.target as Element | null;
          return `${t?.tagName.toLowerCase() ?? '?'}.${t?.className.toString() ?? ''} ${(a as CSSAnimation).animationName ?? ''}`;
        }),
    );
    if (path === '/') expect(loops.every((l) => /\bmq\b/.test(l))).toBe(true);
    else expect(loops).toEqual([]);
    const gsapLoops = await page.evaluate(() => {
      const g = (
        window as unknown as {
          gsap?: {
            globalTimeline: { getChildren: (...a: boolean[]) => { repeat: () => number }[] };
          };
        }
      ).gsap;
      return g
        ? g.globalTimeline.getChildren(true, true, true).filter((t) => t.repeat() === -1).length
        : 0;
    });
    expect(gsapLoops).toBe(0);
  });
}
