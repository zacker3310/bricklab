// Browser tests for the studio. They are kept out of `npm test` on purpose: Vercel runs that command during a deploy with
// dependency installation switched off, so anything that needs Playwright has to live behind its own script and CI job.
//
//   npm run test:e2e                       the whole suite against a local server
//   BASE_URL=https://host/studio/ npm run test:e2e -- --grep @smoke     the smoke test against a deployed studio
import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 4173);
const deployed = process.env.BASE_URL;
const ci = !!process.env.CI;

// The studio draws its whole interface with the 3D renderer, so the browser needs a working GPU path. Every run uses the
// full browser in its new headless mode (channel: 'chromium'): on a Mac it draws on the GPU through Metal, as a person's
// browser does, and it can start WebGPU. The default headless shell draws the studio too, but in software (SwiftShader)
// even on a Mac, about three times slower to a first frame. Linux has no GPU in CI, so it draws in software there, which
// recent Chromium only allows when asked.
const gpu =
  process.platform === 'linux'
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--ignore-gpu-blocklist'];

const phone = { hasTouch: true, isMobile: true };

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.js',
  outputDir: 'e2e/.results',
  fullyParallel: true,
  forbidOnly: ci,
  // No retries: a test that only passes the second time is a bug in the test or the studio, and should say so.
  retries: 0,
  // One test at a time on a CI machine: it draws in software on four cores, and two tests sharing them ran orbits
  // past their time limits. CI runs more shards instead.
  workers: Number(process.env.E2E_WORKERS || (ci ? 1 : 4)),
  timeout: ci ? 180_000 : 60_000,
  // The JSON report says which baseline each failed picture belongs to; tools/baselines.mjs reads it.
  reporter: ci
    ? [
        ['github'],
        ['list'],
        ['html', { open: 'never', outputFolder: 'e2e/.report' }],
        ['json', { outputFile: 'e2e/.results/results.json' }],
      ]
    : [['list']],
  expect: {
    timeout: ci ? 30_000 : 10_000,
    toHaveScreenshot: {
      // Baselines are per platform, because fonts and rasterisers differ: -darwin from a Mac, -linux from the Playwright
      // container that CI also runs in.
      pathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}-{projectName}-{platform}{ext}',
      maxDiffPixelRatio: 0.01,
      animations: 'disabled',
    },
  },
  use: {
    baseURL: deployed || `http://127.0.0.1:${port}/`,
    channel: 'chromium',
    launchOptions: { args: gpu },
    // The service worker is exercised by its own test; everywhere else it would only add a second copy of every file.
    serviceWorkers: 'block',
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'dark',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', testIgnore: /phone[^/]*\.spec\.js$/, use: { viewport: { width: 1440, height: 900 } } },
    {
      name: 'phone-portrait',
      testMatch: /phone[^/]*\.spec\.js$/,
      use: { ...phone, viewport: { width: 390, height: 844 } },
    },
    {
      name: 'phone-landscape',
      testMatch: /phone[^/]*\.spec\.js$/,
      use: { ...phone, viewport: { width: 844, height: 390 } },
    },
  ],
  webServer: deployed
    ? undefined
    : {
        command: `node e2e/support/serve.mjs dist ${port}`,
        url: `http://127.0.0.1:${port}/`,
        // A server already on the port may be serving another checkout, and the tests would then pass or fail for that
        // one. Playwright stops instead and says the port is taken: set E2E_PORT to a free one.
        reuseExistingServer: false,
        stdout: 'ignore',
        stderr: 'pipe',
      },
});
