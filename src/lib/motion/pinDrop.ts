/** §8.16 Final CTA pin drop: at `top 60%`, once, the pin drops and the building lights (CSS). */
import { ScrollTrigger } from './clock';

export function initPinDrop(): void {
  document.querySelectorAll<SVGElement>('.mq-night.has-pin').forEach((svg) => {
    const sec = svg.closest<HTMLElement>('.sec') ?? svg;
    ScrollTrigger.create({
      trigger: sec,
      start: 'top 60%',
      once: true,
      onEnter: () => svg.classList.add('is-dropped'),
    });
  });
}
