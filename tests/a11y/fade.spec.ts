import { expect, test } from '@playwright/test';
import { PAGES } from '../motion/helpers';

// §8.9: while the page fades between paper and night, a section's text changes colour with it. A
// card or mockup with a background of its own keeps that background, so its text must keep its own
// colour too. Checked at both ends of the fade.
const ENDS = {
  paper: { bg: '#F5F3EE', tx: '#0B0B0A', tx2: '#55534E', rule: '#D9D5CC' },
  night: { bg: '#0A0B0D', tx: '#F2EFE8', tx2: '#A3A09A', rule: '#24272D' },
};

for (const path of PAGES)
  test(`text on cards stays readable while the page fades: ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('html')).toHaveClass(/motion-ready/);
    const fades = await page.evaluate(() => document.documentElement.classList.contains('scrub'));
    test.skip(!fades, 'this page has one background');
    const faint = await page.evaluate((ends) => {
      const still = document.createElement('style');
      still.textContent =
        '*, ::before, ::after { transition: none !important; animation: none !important }';
      document.head.append(still);
      const rgba = (s: string) => {
        const [r = 0, g = 0, b = 0, a = 1] = (s.match(/[\d.]+/g) ?? []).map(Number);
        return { r, g, b, a };
      };
      const light = ({ r, g, b }: { r: number; g: number; b: number }) => {
        const [x = 0, y = 0, z = 0] = [r, g, b].map((v) =>
          v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * x + 0.7152 * y + 0.0722 * z;
      };
      /** the background a text stands on, when it belongs to something inside the section */
      const ownGround = (el: Element, section: Element) => {
        for (let n: Element | null = el; n && n !== section; n = n.parentElement) {
          const bg = rgba(getComputedStyle(n).backgroundColor);
          if (bg.a > 0.95) return bg;
        }
        return null;
      };
      const out: string[] = [];
      const sections = document.querySelectorAll<HTMLElement>('main section, main > .sec, footer');
      for (const [end, colours] of Object.entries(ends))
        for (const section of sections) {
          section.classList.add('sc-live');
          for (const [k, v] of Object.entries(colours)) section.style.setProperty(`--${k}`, v);
          const texts = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
          while (texts.nextNode()) {
            const el = texts.currentNode.parentElement;
            const text = texts.currentNode.textContent?.trim();
            if (!el || !text || !el.getClientRects().length) continue;
            const ground = ownGround(el, section);
            if (!ground) continue;
            const [a, b] = [light(rgba(getComputedStyle(el).color)), light(ground)];
            const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            if (ratio < 3) out.push(`${end}: "${text.slice(0, 30)}" ${ratio.toFixed(2)}`);
          }
        }
      return out;
    }, ENDS);
    expect(faint).toEqual([]);
  });
