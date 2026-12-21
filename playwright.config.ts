import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;

// §20.3. e2e and visual run against the built static site (npm run build first).
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  // one baseline folder per project (visual-390 … visual-1920), no OS suffix: the baselines
  // are made on this Linux toolchain and CI must run the same image
  snapshotPathTemplate: '{testDir}/{testFileDir}/{testFileName}-snapshots/{projectName}/{arg}{ext}',
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env['CI'],
  },
  projects: [
    {
      name: 'mobile',
      testIgnore: /hero3d\.spec|motion\/(doherty|frames)\.spec|visual\//,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'desktop',
      testIgnore: /hero3d\.spec|motion\/(doherty|frames)\.spec|visual\//,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    // §20.2/§20.3 cross-browser pass (Phase 14). Opt in with XBROWSER=1 once the host has the
    // browsers' system libraries (`sudo npx playwright install-deps`); see PROGRESS blockers
    ...(process.env['XBROWSER']
      ? (['firefox', 'webkit'] as const).flatMap((b) => [
          {
            name: `${b}-desktop`,
            testMatch: /e2e\/(smoke|components|craft|motion|legal|pricing|interactions)\.spec/,
            use: {
              ...devices[b === 'firefox' ? 'Desktop Firefox' : 'Desktop Safari'],
              viewport: { width: 1440, height: 900 },
            },
          },
          {
            name: `${b}-mobile`,
            testMatch: /e2e\/(smoke|components|craft|motion)\.spec/,
            use:
              b === 'webkit'
                ? { ...devices['iPhone 14'] }
                : { browserName: 'firefox' as const, viewport: { width: 390, height: 844 } },
          },
        ])
      : []),
    // §20.3 visual regression: every page at five widths, reduced motion (tests/visual)
    ...[390, 768, 1024, 1440, 1920].map((w) => ({
      name: `visual-${w}`,
      testMatch: /visual\/.*\.spec/,
      use:
        w === 390
          ? { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }
          : { ...devices['Desktop Chrome'], viewport: { width: w, height: 900 } },
    })),
    // MP §11 timing gates (Event Timing, rAF deltas) measure the page itself, so each runs alone
    // after the parallel projects: one file per project, one worker each, chained
    {
      name: 'doherty-mobile',
      testMatch: /motion\/doherty\.spec/,
      dependencies: ['mobile', 'desktop'],
      fullyParallel: false,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'doherty-desktop',
      testMatch: /motion\/doherty\.spec/,
      dependencies: ['doherty-mobile'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'frames',
      testMatch: /motion\/frames\.spec/,
      dependencies: ['webgl'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'frames-mobile',
      testMatch: /motion\/frames\.spec/,
      dependencies: ['frames'],
      fullyParallel: false,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    // §9 live hero: WebGL through SwiftShader is CPU-heavy, so it runs alone, after the rest
    {
      name: 'webgl',
      testMatch: /hero3d\.spec/,
      dependencies: ['doherty-desktop'],
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        launchOptions: {
          args: [
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--ignore-gpu-blocklist',
          ],
        },
      },
    },
  ],
});
