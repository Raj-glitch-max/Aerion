/**
 * §14.6 `?topic=` preselects the message's first line (D-092). Links in: the WhatsApp page
 * (`whatsapp`), the mega menu and Home 06 (`services`, `restaurants`) and the /work empty state
 * (`restaurants`). Only these values are read; anything else is ignored.
 */

export const TOPIC_LINES: Record<string, string> = {
  restaurants: 'I run a restaurant. ',
  services: 'I run a local services business. ',
  whatsapp: "I'd like to talk about WhatsApp booking for my business. ",
  website: "I'd like to talk about a website for my business. ",
};

const fill = (form: HTMLFormElement, text: string, topic: string): void => {
  const msg = form.querySelector<HTMLTextAreaElement>('textarea[name="message"]');
  const t = form.querySelector<HTMLInputElement>('input[name="topic"]');
  if (!msg) return;
  if (!msg.value) msg.value = text;
  if (t) t.value = topic;
  msg.dispatchEvent(new Event('input'));
};

export function presetTopic(form: HTMLFormElement, search: string): string {
  const t = new URLSearchParams(search).get('topic') ?? '';
  const line = TOPIC_LINES[t];
  if (!line) return '';
  fill(form, line, t);
  return t;
}
