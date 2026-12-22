/**
 * Shared helpers for the MP §11 motion gates. Page tests run at 1440×900 (desktop project) and
 * 390×844 touch (mobile project). Frame and timing tests throttle the CPU through CDP.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';

export const DIST = 'dist/client';

/** Every page a visitor can reach (the sitemap set plus the 404). */
export const PAGES = [
  '/',
  '/clinics',
  '/coaching-institutes',
  '/whatsapp-automation',
  '/work',
  '/work/smile-dental',
  '/work/example-classes',
  '/work/align-physio',
  '/work/smile-dental-assistant',
  '/free-audit',
  '/about',
  '/careers',
  '/careers/open-application',
  '/contact',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/grievance',
  '/404',
];

export function walk(dir: string, ext: RegExp, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, ext, out);
    else if (ext.test(f)) out.push(p);
  }
  return out;
}
export const read = (p: string) => readFileSync(p, 'utf8');

/** Scroll the page in viewport steps so every trigger fires, then wait. */
export async function scrollThrough(page: Page, settle = 400): Promise<void> {
  await page.evaluate(async () => {
    const step = innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((r) => setTimeout(r, 200));
  });
  await page.waitForTimeout(settle);
}

/** CDP CPU throttling (Chromium only). */
export async function throttle(page: Page, rate: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
}

/** Sample a computed transform channel every frame for `ms`. */
export async function sample(
  page: Page,
  selector: string,
  ms: number,
): Promise<{ a: number; d: number; f: number; e: number }[]> {
  return page.evaluate(
    ([sel, dur]) =>
      new Promise<{ a: number; d: number; f: number; e: number }[]>((res) => {
        const el = document.querySelector(sel as string);
        const out: { a: number; d: number; f: number; e: number }[] = [];
        const t0 = performance.now();
        const tick = () => {
          if (el) {
            const m = new DOMMatrix(getComputedStyle(el).transform);
            out.push({ a: m.a, d: m.d, e: m.e, f: m.f });
          }
          if (performance.now() - t0 < (dur as number)) requestAnimationFrame(tick);
          else res(out);
        };
        requestAnimationFrame(tick);
      }),
    [selector, ms] as const,
  );
}

/** The interactive selector list from MP §2.4. */
export const INTERACTIVE =
  'a, button, [role=tab], [role=switch], [role=slider], input, select, textarea, summary, label';
