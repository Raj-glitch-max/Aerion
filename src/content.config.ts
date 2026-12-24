/**
 * Release 2 §3.2: the open roles, one Markdown file each in content/careers/roles. The file name
 * is the page address. Only files directly in that folder are read, and none that starts with an
 * underscore, so _TEMPLATE.md and everything in _drafts stay out: a role is published by moving
 * its file up one folder. PUBLIC_CAREERS_PREVIEW=1 adds the drafts, for a build into dist-preview.
 * An error in a file's front matter fails the build and names the file.
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { ROLE_TYPES } from './lib/careers';

const preview = import.meta.env['PUBLIC_CAREERS_PREVIEW'] === '1';
/** pages of their own under /careers, so no role can use these addresses */
const TAKEN = ['open-application', 'applied'];

const some = z.string().trim().min(1);

const roles = defineCollection({
  loader: glob({
    base: './content/careers/roles',
    pattern: preview ? ['*.md', '!_*.md', '_drafts/*.md'] : ['*.md', '!_*'],
    generateId: ({ entry }) => {
      const id = entry.replace(/^_drafts\//, '').replace(/\.md$/, '');
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 80 || TAKEN.includes(id))
        throw new Error(
          `content/careers/roles/${entry}: the file name is the page address. Use lower-case words joined by hyphens, like frontend-developer.md.`,
        );
      return id;
    },
  }),
  schema: z.strictObject({
    title: z.string().trim().min(3).max(80),
    team: z.string().trim().min(2).max(30),
    type: z.enum(ROLE_TYPES),
    location: some.default('Remote, India'),
    posted: z.date(),
    closes: z.date().optional(),
    summary: some.max(200),
    reportsTo: some.optional(),
    compensation: some.optional(),
    duration: some.optional(),
    openings: some.optional(),
    experience: some.optional(),
  }),
});

export const collections = { roles };
