// The harness has one browser open at a time. Every test in it gets a browser of its own and closes it afterwards, so
// that no measurement starts with a graphics process that another has warmed up or left memory in, and none shares
// the machine with a browser that is still open from an earlier test.
import { test as base } from '../support/studio.js';

export const test = base.extend({
  page: async (
    {
      playwright,
      launchOptions,
      channel,
      headless,
      baseURL,
      viewport,
      deviceScaleFactor,
      serviceWorkers,
      locale,
      timezoneId,
      colorScheme,
    },
    use,
  ) => {
    const look = { viewport, deviceScaleFactor, colorScheme, locale, timezoneId };
    const browser = await playwright.chromium.launch({ ...launchOptions, channel, headless });
    const context = await browser.newContext({ baseURL, serviceWorkers, ...look });
    await use(await context.newPage());
    await browser.close();
  },
});
