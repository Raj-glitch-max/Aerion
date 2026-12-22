#!/usr/bin/env node
// Sets the public business email in content/site.json and lists what else needs the new address.
// Usage: node scripts/set-contact-email.mjs <business-email>
import { readFileSync, writeFileSync } from 'node:fs';

const email = (process.argv[2] ?? '').trim().toLowerCase();
const EMAIL_RE = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/;

if (!EMAIL_RE.test(email)) {
  console.error('Usage: node scripts/set-contact-email.mjs <business-email>');
  process.exit(1);
}

const file = new URL('../content/site.json', import.meta.url);
const text = readFileSync(file, 'utf8');
const site = JSON.parse(text);

if (!site.emails || typeof site.emails !== 'object') {
  console.error('content/site.json has no "emails" object yet. Finish step R2-3 first.');
  process.exit(1);
}
if (site.emails.contact === email) {
  console.log(`Already set to ${email}. Nothing to change.`);
  process.exit(0);
}

site.emails.contact = email;
// the same indent and line ending as before, so the diff is the one address
writeFileSync(file, JSON.stringify(site, null, 2) + (text.endsWith('\n') ? '\n' : ''));

console.log(`content/site.json: emails.contact = ${email}`);
console.log('');
console.log('Still to do by hand (the repo cannot do these):');
console.log(
  '  1. Mail relay: add the address to ALLOWED_TO in the Apps Script project properties.',
);
console.log(
  '  2. Cloudflare: cd worker && npx wrangler secret put NOTIFY_CONTACT_TO   (paste the address)',
);
console.log('  3. Redeploy the Worker so the new secret is used.');
