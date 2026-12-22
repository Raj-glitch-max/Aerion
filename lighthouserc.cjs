// §16.2 budgets as Lighthouse CI hard gates (§20.3). Mobile by default; AERION_LH_PRESET=desktop for desktop.
// The §16.2 LHCI pages: home, clinics, WhatsApp automation, free-audit and the careers pages.
const desktop = process.env.AERION_LH_PRESET === 'desktop';
const PAGES = [
  '/',
  '/clinics',
  '/whatsapp-automation',
  '/free-audit',
  '/careers',
  '/careers/open-application',
];

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node scripts/serve.mjs 4323',
      startServerReadyPattern: 'serving',
      url: PAGES.map((p) => `http://localhost:4323${p}`),
      numberOfRuns: 3,
      settings: {
        ...(desktop ? { preset: 'desktop' } : {}),
        chromeFlags: '--headless=new --no-sandbox',
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.95 }],
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:best-practices': ['error', { minScore: 1 }],
        'categories:seo': ['error', { minScore: 1 }],
        'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'total-blocking-time': ['error', { maxNumericValue: 200 }],
        // Initial JS ≤ 90KB gzipped (transfer size), total page weight ≤ 600KB.
        'resource-summary:script:size': ['error', { maxNumericValue: 90 * 1024 }],
        'total-byte-weight': ['error', { maxNumericValue: 600 * 1024 }],
      },
    },
    upload: { target: 'filesystem', outputDir: `.lighthouseci/${desktop ? 'desktop' : 'mobile'}` },
  },
};
