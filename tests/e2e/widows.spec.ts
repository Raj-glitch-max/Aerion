/** §20.1.2, D-117: the build keeps the last two words of every heading together. */
import { test, expect } from '@playwright/test';
import { widows } from '../../src/integrations/widows.mjs';

test('the last two words of a heading stay together; breaks and single words are left', () => {
  expect(widows('<h1>\n Smile Dental assistant.\n</h1>')).toBe(
    '<h1>\n Smile <span class="hw">Dental assistant.</span>\n</h1>',
  );
  expect(widows('<h1>Get found.<br>Get <span class="sr">booked.</span> </h1>')).toBe(
    '<h1>Get found.<br><span class="hw">Get <span class="sr">booked.</span></span> </h1>',
  );
  expect(widows('<h2>Word</h2>')).toBe('<h2>Word</h2>');
  // a serif accent word starts the pair: wrap from its tag (Firefox broke after it)
  expect(widows('<h1>\nScope in writing. <span class="sr">No</span> surprises.\n</h1>')).toBe(
    '<h1>\nScope in writing. <span class="hw"><span class="sr">No</span> surprises.</span>\n</h1>',
  );
  expect(widows('<h3><span>One</span> two</h3>')).toBe('<h3><span>One</span> two</h3>');
  expect(widows('<h2>on the <span class="sr">map and more</span></h2>')).toBe(
    '<h2>on the <span class="sr">map and more</span></h2>',
  );
  expect(widows('<p>Not a heading at all</p>')).toBe('<p>Not a heading at all</p>');
});
