/**
 * §14.6 `?topic=` preselects the message's first line (D-092). Links in: pricing
 * (`custom`), WhatsApp packages (`whatsapp`), the mega menu (`services`), home 05
 * (`local-services`, `restaurants`) and the /work empty state (`restaurants`).
 */
export const TOPIC_LINES: Record<string, string> = {
  restaurants: 'I run a restaurant. ',
  services: 'I run a local services business. ',
  'local-services': 'I run a local services business. ',
  whatsapp: "I'd like a fixed quote for WhatsApp automation. ",
  custom: "I'd like a quote for custom software. ",
};

export function presetTopic(form: HTMLFormElement, search: string): string {
  const t = new URLSearchParams(search).get('topic') ?? '';
  const line = TOPIC_LINES[t];
  const msg = form.querySelector<HTMLTextAreaElement>('textarea[name="msg"]');
  const topic = form.querySelector<HTMLInputElement>('input[name="topic"]');
  if (!line || !msg) return '';
  if (!msg.value) msg.value = line;
  if (topic) topic.value = t;
  msg.dispatchEvent(new Event('input'));
  return t;
}
