/**
 * Pricing page copy that is not in content/pricing.json, taken verbatim from
 * design/Pricing.dc.html (CLAUDE.md: copy not in content/ comes from the design file). Care-plan
 * values are [confirm] and the DIY price and Meta rate are [verify] (§13, LAUNCH_CHECKLIST).
 */
import pricing from '../../../../content/pricing.json' with { type: 'json' };
export const VERT_OPTIONS = [
  { label: 'Clinic', value: 'clinic' },
  { label: 'Coaching', value: 'coaching' },
  { label: 'Other', value: 'other' },
];

export const PLAN_META = [
  { live: 'Live in 7 days', care: 'Requires Care (₹999/mo) for 6 months' },
  { live: 'Live in 7 days', care: 'Care plan optional · from ₹999/mo' },
  { live: 'Live in 7–10 days', care: 'Care plan optional · Automation Pro suggested' },
];

/** ✓ and — are drawn, so cells hold 'y' | 'n' | text */
export const CARE = {
  plans: [
    { name: 'Care', price: '₹999' },
    { name: 'Growth', price: '₹1,999' },
    { name: 'Automation Pro', price: '₹3,999' },
  ],
  rows: [
    ['Uptime monitoring', '✓', '✓', '✓'],
    ['Backups', 'Weekly', 'Daily', 'Daily'],
    ['Content updates per month', '1', '3', '5'],
    ['Google profile posts', '—', '2 / month', '4 / month'],
    ['WhatsApp reminders running', '—', '✓', '✓'],
    ['Review requests', '—', '✓', '✓'],
    ['AI WhatsApp assistant', '—', '—', '✓'],
    ['Monthly one-page report', '✓', '✓', '✓'],
    ['Response time', '48 hours', '24 hours', '4 business hours'],
  ],
  note: 'Starter Presence requires Care for the first 6 months. Plan values above are a proposal — confirm before launch.',
};

export const COMPARE = {
  cols: ['DIY website builder', 'Freelancer', 'AERION'],
  aside:
    'A DIY builder is the cheapest way online. If you have the time to do it all yourself, it might be the right call.',
  rows: [
    ['Price', pricing.COMPARE_DIY_PRICE, 'Varies widely', '₹9,999–37,999 one-time + care'],
    [
      'Who does the work',
      'You do everything yourself',
      'One person, part-time',
      'Two engineers, start to finish',
    ],
    ['Google profile setup', 'You', 'Sometimes', 'Included'],
    [
      'WhatsApp booking and reminders',
      'Add-on apps, you set up',
      'Rarely',
      'Included from Growth Kit',
    ],
    ['Marathi / Hindi', 'You translate', 'Depends on the person', 'Growth Plus, or add-on'],
    ['Support after launch', 'Help articles', 'Depends on availability', 'Monthly care plan'],
    ['Who owns the code', 'The platform', 'Depends on the contract', 'You, in writing'],
  ],
};

export const COSTS = [
  ['Domain renewal', 'Yearly, paid to the registrar'],
  ['Meta WhatsApp message charges', '~12 paise + GST / reminder'],
  ['Paid plugins or software you choose', 'Paid to the vendor'],
  ['Printing (QR standees, cards)', 'Paid to the printer'],
];

export const PAYMENT = [
  '50% advance when you approve the written scope.',
  'One review round included before launch.',
  'Balance due only when you approve the launch.',
];
