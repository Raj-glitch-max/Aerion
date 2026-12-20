/**
 * Motion entry, loaded on every page. It costs almost nothing: the motion bundle (GSAP, Lenis)
 * is imported only when the head gate allowed motion (§8.3). Under reduced motion or Save-Data
 * nothing loads and the page keeps its final, visible state.
 */
import { motionAllowed } from './reduced';

if (motionAllowed()) {
  void import('./init').then((m) => m.init());
}
