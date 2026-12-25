// The performance harness. It measures the studio and records what it found; it is not part of the browser tests, so
// it has a configuration of its own and file names the main one does not match. See README.md beside this file.
//
//   npx playwright test --config=e2e/perf/playwright.config.js                       all four measurements
//   npx playwright test --config=e2e/perf/playwright.config.js -g '2000 pieces'      just the large build
//   npx playwright test --config=e2e/perf/playwright.config.js --repeat-each=3       medians of three
import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 4173);
const deployed = process.env.BASE_URL;
const ci = !!process.env.CI;

// The same graphics path as the browser tests: the full browser in its new headless mode, on the real GPU where there
// is one, and in software on Linux, where a number only means something next to another from the same machine.
const gpu =
  process.platform === 'linux'
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: '.',
  testMatch: '*.perf.js',
  // Playwright empties this folder at the start of every run; the results go beside it, in .out, and are kept.
  outputDir: '.out/playwright',
  // One browser at a time, and each measurement once: two at once would be timing each other.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: ci,
  // A measurement takes about a minute. On a very busy machine it has taken six, and it still has to finish.
  timeout: 600_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['./reporter.js']],
  use: {
    baseURL: deployed || `http://127.0.0.1:${port}/`,
    channel: 'chromium',
    launchOptions: { args: gpu },
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'dark',
    // Nothing that records the page: a trace or a video would be measured along with the studio.
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  // The harness has a server of its own, which serves dist/ cross-origin isolated: that is what makes the page's clock
  // fine enough for the shortest things timed here. Nothing may already be listening on the port.
  webServer: deployed
    ? undefined
    : {
        command: `node serve.mjs ../../dist ${port}`,
        url: `http://127.0.0.1:${port}/`,
        reuseExistingServer: false,
        stdout: 'ignore',
        stderr: 'pipe',
      },
});
