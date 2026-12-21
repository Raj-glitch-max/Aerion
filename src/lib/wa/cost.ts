/**
 * §14.2.5 running cost. `cost = rem × RATE × (1 + GST)`; the base and GST show paise, the total
 * whole rupees. RATE comes from content; GST (18%) is given by the spec, not the JSON.
 */
import wa from '../../../content/whatsapp-automation.json' with { type: 'json' };
import { inr, inr2, num } from '../format';

/** the one Meta rate constant (FA §7): content/whatsapp-automation.json → META */
export const RATE = wa.META.utilityInr;
export const GST = wa.META.gstPercent / 100;
export const REM = { min: 0, max: 3000, step: 50, initial: 500 } as const;

export interface Cost {
  base: number;
  gst: number;
  total: number;
}

export function cost(rem: number): Cost {
  const base = rem * RATE;
  const gst = base * GST;
  return { base, gst, total: Math.round(base + gst) };
}

/** The strings the calculator shows for a reminder count. */
export function costText(rem: number): {
  rem: string;
  line: string;
  base: string;
  gst: string;
  total: string;
  valuetext: string;
} {
  const c = cost(rem);
  return {
    rem: num(rem),
    line: `${num(rem)} × ₹${String(RATE)}`,
    base: inr2(c.base),
    gst: inr2(c.gst),
    total: inr(c.total),
    valuetext: `${num(rem)} reminders`,
  };
}
