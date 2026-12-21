/** MP §2.1: the motion durations in seconds, mirrored from tokens.css so CSS and GSAP never drift. */
export const D = {
  press: 0.08,
  micro: 0.16,
  ui: 0.28,
  pill: 0.3,
  instant: 0.1,
  xfade: 0.2,
  morph: 0.4,
  settle: 0.4,
  pulse: 0.6,
  fade: 0.6,
  reveal: 0.8,
} as const;
export const EASE_OUT = 'cubic-bezier(.22,1,.36,1)';
export const EASE_INOUT = 'cubic-bezier(.65,0,.35,1)';
