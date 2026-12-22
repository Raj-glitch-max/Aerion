/**
 * Release 2 §3.2: the published roles, newest first. A role whose closing day has passed is left
 * out, so it disappears at the next build.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import careers from '@content/careers.json' with { type: 'json' };
import { isOpen } from '../lib/careers';
import type { Share } from './share';

export type Role = CollectionEntry<'roles'>;

export const publishedRoles = async (now = new Date()): Promise<Role[]> =>
  (await getCollection('roles', ({ data }) => isOpen(data.closes, now))).sort(
    (a, b) =>
      b.data.posted.getTime() - a.data.posted.getTime() || a.data.title.localeCompare(b.data.title),
  );

/** §3.8: a role's share image carries its title */
export const roleShare = (r: Role): Share => ({
  slug: `careers-${r.id}`,
  path: `/careers/${r.id}`,
  label: careers.hero.eyebrow,
  headline: { a: r.data.title, acc: '', b: '' },
  fit: true,
});
