import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';
import globals from 'globals';

export default [
  {
    ignores: [
      'dist/',
      'dist-preview/',
      'worker/src/roles.generated.ts',
      'node_modules/',
      '.astro/',
      'design/',
      'briefs/',
      'playwright-report/',
      'test-results/',
      '.lighthouseci/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...astro.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // §0.3 / §2.3: no framework runtimes.
      'no-restricted-imports': [
        'error',
        {
          paths: ['react', 'react-dom', 'vue', 'svelte', 'preact'].map((name) => ({
            name,
            message: 'No framework runtime (§2.3).',
          })),
        },
      ],
    },
  },
];
