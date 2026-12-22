import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';

// Helpers for the content tests, which check the built site (what visitors get), not the source.

export const DIST = 'dist/client';

export const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

/** Every text file in the build (pages, scripts, styles, sitemaps, llms.txt, manifest). */
export const builtFiles = () => walk(DIST).filter((f) => /\.(html|js|css|txt|xml|webmanifest|json)$/.test(f));

/** Built HTML pages visitors can reach; `/dev/*` pages are listed by `devPages()`. */
export const builtPages = () => walk(DIST).filter((f) => f.endsWith('.html') && !f.includes('/dev/'));
export const devPages = () => walk(DIST).filter((f) => f.endsWith('.html') && f.includes('/dev/'));

/** The route a built file is served at (`dist/client/about.html` → `/about`). */
export const routeOf = (file: string) =>
  file
    .slice(DIST.length)
    .replace(/\/index\.html$/, '/')
    .replace(/\.html$/, '');

export const readBuilt = (file: string) => readFileSync(file, 'utf8');

export interface PageText {
  /** text content of the body */
  body: string;
  /** values of alt, title, aria-label, placeholder and meta content attributes */
  attrs: string[];
  title: string;
}

/**
 * Loads a built page into `page` without scripts and returns its text. With `dropMock`,
 * device mockups (`[data-mock]`) are removed first, because they show fictional clients, and so
 * is what a job pays (`[data-pay]`).
 */
export async function pageText(page: Page, file: string, opts: { dropMock?: boolean } = {}): Promise<PageText> {
  const html = readBuilt(file).replace(/<script[\s\S]*?<\/script>/g, '');
  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  return page.evaluate((dropMock) => {
    if (dropMock) for (const el of document.querySelectorAll('[data-mock], [data-pay]')) el.remove();
    const attrs = [...document.querySelectorAll('[alt],[title],[aria-label],[placeholder],meta[content]')].flatMap(
      (e) => ['alt', 'title', 'aria-label', 'placeholder', 'content'].map((a) => e.getAttribute(a) ?? ''),
    );
    return { body: document.body.textContent ?? '', attrs, title: document.title };
  }, opts.dropMock === true);
}
