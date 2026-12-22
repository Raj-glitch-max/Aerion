/**
 * §14.6 `?topic=` preselects the message's first line (D-092). Links in: pricing (`custom`),
 * WhatsApp packages (`whatsapp`), the mega menu and Home 06 (`services`, `restaurants`) and the
 * /work empty state (`restaurants`).
 */

export const TOPIC_LINES: Record<string, string> = {
  restaurants: 'I run a restaurant. ',
  services: 'I run a local services business. ',
  whatsapp: "I'd like a fixed quote for WhatsApp automation. ",
  custom: "I'd like a quote for custom software. ",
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
