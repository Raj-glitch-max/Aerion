/**
 * The motion bundle (§8). Loaded by boot.ts only when motion is allowed. Initialises after fonts
 * are ready (max 600ms wait, §8.5) so line splits match the final layout, then clears the
 * head gate's 3s safety net. If the safety net already fired, it does nothing.
 */
import { motionAllowed, markMotionReady } from './reduced';
import { startClock, initAnchors, requestRefresh, stopClock, ScrollTrigger } from './clock';
import { initReveals, initFooterWord } from './reveals';
import { initCounters } from './counters';
import { initNightScrub } from './nightScrub';
import { initMagnetic } from './magnetic';
import { initTransitions } from './transitions';
import { initStoryPin } from './story';
import { initWorkTrack } from './work';
import { initSetup } from './setup';
import { initPinDrop } from './pinDrop';
import { initHero } from './hero';
import { initFlow } from './flow';
import { initMask } from './mask';
import { initExploded } from './exploded';

let started = false;

export async function init(): Promise<void> {
  if (started || !motionAllowed()) return;
  started = true;
  markMotionReady();
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 600))]);
  await new Promise((r) => setTimeout(r, 120));
  if (!motionAllowed()) return;
  startClock();
  initAnchors();
  initHero();
  initStoryPin();
  initWorkTrack();
  initNightScrub();
  initReveals();
  initCounters();
  initSetup();
  initExploded();
  initPinDrop();
  initFlow();
  initMagnetic();
  initFooterWord();
  // MP §6.4 / §10: depth.ts loads only on the pages that have a depth root
  if (document.querySelector('[data-depth-root]'))
    void import('./depth').then((m) => m.initDepth());
  initMask();
  initTransitions(stopClock);
  ScrollTrigger.refresh();
  void document.fonts.ready.then(requestRefresh);
  document.addEventListener('aerion:layout', requestRefresh);
  document.documentElement.classList.add('motion-ready');
}
