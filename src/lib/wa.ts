/** §17.3 WhatsApp links. One constant for the number (a placeholder until the founders supply
 *  it, §19); prefilled text is URL-encoded with encodeURIComponent. */
export const WA_BASE = 'https://wa.me/91XXXXXXXXXX';

export const WA_TEXT = {
  generic: "Hi AERION, I'd like to know more about a website and WhatsApp booking for my business.",
  clinic: "Hi AERION, I run a clinic and I'm interested in the Clinic Growth Kit.",
  coaching: "Hi AERION, I run a coaching institute and I'm interested in the Coaching Growth Kit.",
} as const;

export const waLink = (text?: string): string =>
  text ? `${WA_BASE}?text=${encodeURIComponent(text)}` : WA_BASE;
