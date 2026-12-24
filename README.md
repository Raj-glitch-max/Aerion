# AERION website

AERION is a two-founder studio that builds websites, sets up Google Business Profiles and automates WhatsApp booking for clinics and coaching institutes across India. This repository holds its public website and the small backend behind the forms.

Live site: <https://aerion.aerion-site.workers.dev>

## Stack

- **Site:** [Astro](https://astro.build) with static output, TypeScript and plain CSS. No UI framework.
- **Motion:** GSAP, Lenis and three.js, loaded only when the visitor allows motion.
- **Backend:** one Cloudflare Worker that serves the built site and answers `/api/*`.
- **Data:** Supabase (Postgres and a private storage bucket for resumes).
- **Mail:** a Google Apps Script relay, in `ops/mail-relay`.
- **Tests:** Playwright, axe and Lighthouse CI.

## Setup

You need Node 22.12 or newer.

```
npm ci
npx playwright install chromium
npm run dev
```

The site runs on <http://localhost:4321>. The forms need the Worker, so they do not send from the dev server.

## Scripts

| Command                                            | What it does                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`                                      | Dev server                                                                    |
| `npm run build`                                    | Builds the site into `dist/client`                                            |
| `npm run preview`                                  | Serves the last build on port 4321                                            |
| `npm run build:preview`                            | Builds the site with the draft roles into `dist-preview/client`               |
| `npm run check`                                    | Types, lint, build, then the unit and content tests. Run it before every push |
| `npm test`                                         | Builds, then runs the unit, end-to-end, content, motion and visual tests      |
| `npm run test:a11y`                                | Builds, then runs axe on every page                                           |
| `npm run lhci`                                     | Builds, then checks the Lighthouse budgets on mobile and desktop              |
| `npm run format`                                   | Formats every file                                                            |
| `npm run icons`, `npm run fonts`, `npm run poster` | Make the icons, the font subsets and the hero image again                     |

## Folders

| Path                                             | Contents                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `content/`                                       | All page copy and data, as JSON, and the roles as Markdown                                  |
| `src/pages/`                                     | One file per page                                                                           |
| `src/components/`, `src/layouts/`, `src/styles/` | Page parts, the shared layout and the CSS                                                   |
| `src/lib/`                                       | Browser scripts and shared helpers                                                          |
| `worker/`                                        | The Cloudflare Worker: form endpoints, mail, scheduled jobs                                 |
| `supabase/migrations/`                           | Database changes, in order                                                                  |
| `ops/mail-relay/`                                | The mail script and its setup guide                                                         |
| `tests/`                                         | `unit`, `content` (checks on the built pages), `e2e`, `motion`, `a11y`, `preview`, `visual` |

## Editing content

Change the text in `content/*.json`, not in the components. `content/site.json` holds the site address, the two email addresses, the menus and the footer. Run `npm run check` afterwards. It fails on placeholders, prices, phone numbers, unknown email addresses and a list of banned words.

To change the public business email, run `node scripts/set-contact-email.mjs <address>` and follow the steps it prints.

## Publishing a role

Each role is a Markdown file. Files in `content/careers/roles/_drafts` never reach the site.

1. To see the drafts, run `npm run build:preview`, then `node scripts/serve.mjs 4322 dist-preview/client`, and open <http://localhost:4322/careers>.
2. Open the draft. Check the type, the pay (say so if it is unpaid), who the person reports to and the posted date. Delete the notes at the top.
3. Move the file up one folder: `git mv content/careers/roles/_drafts/<role>.md content/careers/roles/`.
4. Run `npm run check`, merge, then build and deploy.

An application for an `Internship` also asks for study details, and pay that starts with "Unpaid" adds a box the applicant ticks to confirm it. The file name becomes the address of the page. To take a role down, move the file back and deploy. A role with a `closes` date disappears at the first deploy after that day. While no role is published the build warns that the `roles` collection is empty. That is expected.

## Settings and secrets

Build setting, in `.env` (see `.env.example`):

| Name              | Purpose                                                         |
| ----------------- | --------------------------------------------------------------- |
| `PUBLIC_SITE_URL` | Site address, when it differs from `url` in `content/site.json` |

Worker secrets. Set each one from `worker/` with `npx wrangler secret put <NAME>`:

| Name                                  | Purpose                                                               |
| ------------------------------------- | --------------------------------------------------------------------- |
| `SUPABASE_SERVICE_KEY`                | Lets the Worker write to the database and the resume bucket           |
| `TURNSTILE_SECRET`                    | Checks the spam protection token                                      |
| `MAIL_RELAY_URL`, `MAIL_RELAY_SECRET` | Address and shared secret of the mail relay                           |
| `NOTIFY_CONTACT_TO`                   | Inbox for contact messages and audit requests                         |
| `NOTIFY_CAREERS_TO`                   | Inbox for job applications                                            |
| `IP_HASH_SALT`                        | Long random text, mixed into the code that limits repeat applications |

Every notification inbox must also be in the relay's `ALLOWED_TO` list. The setup steps are in `ops/mail-relay/README.md`.

## Forms and mail

Each submission is saved in Supabase first. The mail goes out after the reply. A job runs every 15 minutes and sends again what failed, up to five tries in all. A daily job deletes submissions and applications, with their resumes, after 12 months.

The relay sends from a free Gmail account, which allows 100 recipients a day. An application uses two, so plan for about 40 a day. Submissions are saved even when the mail limit is reached.

## Deploying

Nothing deploys by itself. When a release adds a file to `supabase/migrations`, apply it first, either in the SQL editor of the Supabase dashboard or with:

```
npx supabase db push --remote
```

Then build and deploy the site and the Worker together:

```
npm run build
cd worker
npx wrangler deploy -c wrangler.jsonc
```

The build also tells the Worker which roles are open, so always build before deploying.

## Tests

`npm test` starts its own servers on ports 4321 and 4322. After an intended visual change, run `npx playwright test visual --update-snapshots` and look at every new image before committing it. The timing tests measure the machine they run on, so close other heavy programs first.

## Licence

All rights reserved.
