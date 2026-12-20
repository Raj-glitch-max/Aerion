// Runs Lighthouse CI with Playwright's Chromium, so no system Chrome is needed.
import { spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const env = { ...process.env, CHROME_PATH: process.env.CHROME_PATH ?? chromium.executablePath() };
const preset = process.argv.includes('--desktop') ? 'desktop' : 'mobile';
env.AERION_LH_PRESET = preset;
console.log(`lhci (${preset}) with ${env.CHROME_PATH}`);
const r = spawnSync('npx', ['lhci', 'autorun', '--config=lighthouserc.cjs'], {
  stdio: 'inherit',
  env,
});
process.exit(r.status ?? 1);
