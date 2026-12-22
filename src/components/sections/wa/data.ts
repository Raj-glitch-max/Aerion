/**
 * Copy for /whatsapp-automation that is not in content/whatsapp-automation.json, taken verbatim
 * from design/WhatsAppAutomation.dc.html (CLAUDE.md: copy missing from content comes from the design).
 */
export const HERO = {
  eyebrow: 'WhatsApp automation · for local business',
  /** the H1: text, the serif accent, more text, then `keep`, which never breaks across lines */
  h1: { a: 'Your WhatsApp, ', acc: 'answering', b: ' at ', keep: '11 pm.' },
  lead: 'An assistant that answers questions, books appointments, sends reminders and asks for reviews, and hands over to your staff when a human is needed.',
  micro: 'Works with your existing number · Hands over to a human anytime',
  chat: {
    name: 'Smile Dental',
    day: 'TODAY · 11:04 PM',
    ask: 'Hi, my tooth is hurting. Can I see a doctor tomorrow morning?',
    offer: 'Sorry to hear that. Dr. Kulkarni has these slots tomorrow:',
    slots: ['10:00', '10:30', '11:15'],
    pick: '10:00',
    booked: 'Booked ✓',
    bookedRest: 'Tomorrow 10:00 with Dr. Kulkarni. Reply STAFF anytime to talk to the front desk.',
    read: '11:05 PM',
  },
} as const;

export const FLOW = [
  { t: 'Customer message', d: 'Any hour, in English, Marathi or Hindi.' },
  { t: 'AERION assistant', d: 'Answers, books, or hands over to staff.' },
  { t: 'Booking saved', d: 'To your Google Sheet or CRM.' },
  { t: 'Reminder', d: 'The day before, with confirm or reschedule.' },
  { t: 'Review request', d: 'After the visit, with your Google review link.' },
] as const;

export const DONT = {
  lead: "WhatsApp restricts numbers that people block or report. We only message people who asked to hear from you, so they don't.",
  rows: [
    {
      t: 'No bulk messaging to bought lists',
      d: 'Only your own customers, who contacted you first.',
    },
    {
      t: 'No messages without opt-in',
      d: 'Reminders go only to people who booked and agreed to them.',
    },
    {
      t: 'No spam, no "offers" blasts',
      d: 'Every message is one the customer would expect to get.',
    },
  ],
} as const;

export const ASSISTANT = {
  text: 'We add WhatsApp booking to the website you already have. What we set up depends on your flows, your languages and how your staff take over a chat. We scope it with you.',
  rows: [
    'Booking, FAQs and reminders',
    'English, Marathi and Hindi',
    'Staff handover and a 30-minute training',
    'Ongoing support, if you want it',
  ],
  cta: 'Talk to us about WhatsApp',
} as const;

export const META = {
  lead: 'Meta runs WhatsApp, and it charges businesses for some of the messages they send.',
  paras: [
    'The amount depends on the type of message and on how many you send. Meta sets the rates and can change them.',
    'Reminders and review requests are sent as template messages. Those are the messages Meta can charge for.',
    "Meta bills these charges to the WhatsApp Business account, not to AERION. When we scope your setup we estimate your monthly message volume and show you where to read Meta's current rates.",
  ],
  href: 'https://developers.facebook.com/docs/whatsapp/pricing',
} as const;

export const CTA = {
  lead: "We'll look at how you handle WhatsApp today and send a one-page report on what to automate first.",
} as const;
