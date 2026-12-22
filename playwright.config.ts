import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;
// Release 2 §3.2: the build with the draft roles (npm run build:preview), for tests/preview
const PREVIEW = 4322;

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
  webServer: [
    {
      command: `node scripts/serve.mjs ${PORT}`,
      url: `http://localhost:${PORT}/`,
      reuseExistingServer: !process.env['CI'],
    },
    // waits for the port and not for a page, so the other suites run without a preview build
    {
      command: `node scripts/serve.mjs ${PREVIEW} dist-preview/client`,
      port: PREVIEW,
      reuseExistingServer: !process.env['CI'],
    },
  ],
  projects: [
    {
      name: 'mobile',
      testIgnore: /hero3d\.spec|motion\/(doherty|frames)\.spec|visual\/|preview\//,
      use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'desktop',
      testIgnore: /hero3d\.spec|motion\/(doherty|frames)\.spec|visual\/|preview\//,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    // Release 2 §7.4: role pages and the application form, in the preview build
    {
      name: 'careers-mobile',
      testMatch: /preview\/.*\.spec/,
      use: {
        ...devices['Pixel 7'],
        viewport: { width: 375, height: 812 },
        baseURL: `http://localhost:${PREVIEW}`,
      },
    },
    {
      name: 'careers-desktop',
      testMatch: /preview\/.*\.spec/,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        baseURL: `http://localhost:${PREVIEW}`,
      },
    },
    // §20.2 cross-browser pass: the e2e, content and axe suites in Firefox and WebKit at 1440 and
    // 390 (XBROWSER=1). The timing, frame and WebGL specs use Chromium-only CDP throttling and
    // SwiftShader, so they stay on Chromium.
    ...(process.env['XBROWSER']
      ? (['firefox', 'webkit'] as const).flatMap((b) => [
          {
            name: `${b}-desktop`,
            testMatch: /(e2e|content|a11y)\/.*\.spec/,
            testIgnore: /hero3d|widows/,
            use: {
              ...devices[b === 'firefox' ? 'Desktop Firefox' : 'Desktop Safari'],
              viewport: { width: 1440, height: 900 },
            },
          },
          {
            name: `${b}-mobile`,
            testMatch: /(e2e|content|a11y)\/.*\.spec/,
            testIgnore: /hero3d|widows/,
            use:
              b === 'webkit'
                ? { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } }
                : {
                    browserName: 'firefox' as const,
                    viewport: { width: 390, height: 844 },
                    hasTouch: true,
                  },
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
