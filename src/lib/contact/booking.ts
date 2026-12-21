/**
 * §14.6 column 02: the ILLUSTRATIVE day/time picker (contact.json DAYS/TIMES) and the booking
 * button. With Cal.com configured, "Pick a time" loads the real booker: inline in the column on
 * desktop (`data-lenis-prevent`), in a full-screen dialog on mobile (Lenis stopped while open). Until then (D-092) the button
 * keeps the design's labels ("Pick a time", "Book 11:30") and opens WhatsApp with the chosen
 * slot in the message, so nothing pretends a slot was booked. Fires `book_call_click{section}`.
 */
import { track } from '../analytics';
import { waLink } from '../wa';
import { calReady, mountCal } from './cal';

export const callText = (day?: string, time?: string): string =>
  day && time
    ? `Hi AERION, I'd like to book a 15-min call on ${day} at ${time}.`
    : "Hi AERION, I'd like to book a 15-min call.";

export function initBooking(col: HTMLElement): void {
  if (col.dataset['ready']) return;
  col.dataset['ready'] = '1';
  const days = [...col.querySelectorAll<HTMLButtonElement>('[data-day]')];
  const times = [...col.querySelectorAll<HTMLButtonElement>('[data-time]')];
  const btn = col.querySelector<HTMLAnchorElement>('[data-book]');
  const label = btn?.querySelector<HTMLElement>('[data-book-label]');
  const host = col.querySelector<HTMLElement>('[data-cal-host]');
  const dialog = document.querySelector<HTMLDialogElement>('[data-cal-dialog]');
  if (!btn || !label) return;
  let day = 0;
  let time = -1;

  const render = () => {
    days.forEach((b, i) => b.setAttribute('aria-pressed', String(i === day)));
    times.forEach((b, i) => b.setAttribute('aria-pressed', String(i === time)));
    const d = days[day]?.dataset['day'];
    const t = times[time]?.dataset['time'];
    label.textContent = calReady() || time < 0 ? 'Pick a time' : `Book ${t}`;
    btn.href = waLink(callText(d, t));
  };
  days.forEach((b, i) =>
    b.addEventListener('click', () => {
      day = i;
      time = -1;
      render();
    }),
  );
  times.forEach((b, i) =>
    b.addEventListener('click', () => {
      time = i;
      render();
    }),
  );

  btn.addEventListener('click', (e) => {
    track('book_call_click', { section: 'contact' });
    if (!calReady()) return; // the WhatsApp link opens as a normal link
    e.preventDefault();
    const mobile = matchMedia('(max-width: 900px)').matches;
    if (mobile && dialog) {
      const target = dialog.querySelector<HTMLElement>('[data-cal-target]');
      if (target) mountCal(target);
      dialog.showModal();
      document.dispatchEvent(new CustomEvent('aerion:lock', { detail: true }));
    } else if (host) {
      col.classList.add('is-cal');
      host.hidden = false;
      // inline: the page keeps scrolling; wheel inside the booker is left to it (data-lenis-prevent)
      mountCal(host);
      host.focus();
    }
  });
  dialog?.addEventListener('close', () =>
    document.dispatchEvent(new CustomEvent('aerion:lock', { detail: false })),
  );
  render();
}
