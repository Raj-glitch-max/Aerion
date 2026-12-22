import { execFile } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test, expect, type TestInfo } from '@playwright/test';

// Release 2 §3.2 and §7.4: which files become roles. The site's own collection
// (src/content.config.ts) is built in a throwaway project with fixture files, so the real
// content/careers/roles is never touched.
test.describe.configure({ mode: 'parallel' });

const ROLE = `title: Studio Assistant
team: Operations
type: Part-time
posted: 2026-12-01
summary: Keep the studio's records tidy.`;
const md = (front: string) => `---\n${front}\n---\n\n## What you'll do\n\n- Keep records.\n`;

/** Builds the fixture files as roles and returns their ids, or the build's output on an error. */
async function build(info: TestInfo, files: Record<string, string>, preview = false) {
  const root = info.outputPath('site');
  for (const f of ['src/content.config.ts', 'src/lib/careers.ts', 'content/careers.json'])
    cpSync(f, join(root, f));
  symlinkSync(resolve('node_modules'), join(root, 'node_modules'));
  // its own cache: the default one is inside node_modules, which is shared with the real build
  const config = `export default { cacheDir: './.cache', telemetry: false };`;
  const page = `---
import { getCollection } from 'astro:content';
const ids = (await getCollection('roles')).map((r) => r.id).sort();
---
<p>{ids.join(' ')}</p>`;
  const all = {
    'package.json': '{"type":"module"}',
    'astro.config.mjs': config,
    'src/pages/index.astro': page,
    ...Object.fromEntries(
      Object.entries(files).map(([f, front]) => [`content/careers/roles/${f}`, md(front)]),
    ),
  };
  for (const [f, body] of Object.entries(all)) {
    mkdirSync(join(root, f, '..'), { recursive: true });
    writeFileSync(join(root, f), body);
  }
  const out = await new Promise<{ failed: boolean; log: string }>((done) =>
    execFile(
      process.execPath,
      [resolve('node_modules/astro/bin/astro.mjs'), 'build', '--root', root],
      {
        cwd: root,
        env: {
          ...process.env,
          ASTRO_TELEMETRY_DISABLED: '1',
          PUBLIC_CAREERS_PREVIEW: preview ? '1' : '',
        },
      },
      (err, stdout, stderr) => done({ failed: !!err, log: stdout + stderr }),
    ),
  );
  if (out.failed) return out.log;
  const html = readFileSync(join(root, 'dist/index.html'), 'utf8');
  return (/<p[^>]*>([^<]*)<\/p>/.exec(html)?.[1] ?? '').split(' ').filter(Boolean);
}

const FILES = {
  'studio-assistant.md': ROLE,
  '_TEMPLATE.md': ROLE,
  '_drafts/site-editor.md': ROLE,
};

test('a file in the roles folder is a role; the template and the drafts are not', async ({}, info) => {
  expect(await build(info, FILES)).toEqual(['studio-assistant']);
});

test('moved back into _drafts, the role is gone', async ({}, info) => {
  const { 'studio-assistant.md': role, ...rest } = FILES;
  expect(await build(info, { ...rest, '_drafts/studio-assistant.md': role })).toEqual([]);
});

test('a preview build adds the drafts and never the template', async ({}, info) => {
  expect(await build(info, FILES, true)).toEqual(['site-editor', 'studio-assistant']);
});

for (const [what, file, front, says] of [
  ['an unknown type', 'studio-assistant.md', ROLE.replace('Part-time', 'Casual'), 'type'],
  ['a mistyped field name', 'studio-assistant.md', `${ROLE}\ncompensaton: Unpaid`, 'compensaton'],
  ['an empty field', 'studio-assistant.md', `${ROLE}\nreportsTo:`, 'reportsTo'],
  ['a file name that is no address', 'Studio Assistant.md', ROLE, 'page address'],
  ['an address another page has', 'applied.md', ROLE, 'page address'],
] as const) {
  test(`the build fails on ${what} and names the file`, async ({}, info) => {
    const log = await build(info, { [file]: front });
    expect(typeof log, 'the build passed').toBe('string');
    expect(log).toContain(file.replace(/\.md$/, ''));
    expect(log).toContain(says);
  });
}
