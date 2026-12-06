// Screenshot tests: they compare the app with saved screenshots (see tests/visual/README.md).
import { defineConfig } from '@playwright/test';

const PORT = 5179;

export default defineConfig({
  testDir: 'tests/visual',
  // The screenshots are from Linux: run the tests with `npm run test:visual` (in Docker)
  snapshotPathTemplate: '{testDir}/screenshots/{projectName}/{arg}{ext}',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'tests/visual/report' }]],
  outputDir: 'tests/visual/results',
  expect: {
    // The canvas has anti-aliased curves: allow a few changed pixels, but no visible change.
    toHaveScreenshot: { maxDiffPixels: 30 },
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    browserName: 'chromium',
    colorScheme: 'dark',
  },
  // Phones: portrait only (see docs/design.md).
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true } },
    { name: 'laptop', use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  ],
  webServer: {
    // The hook for the tests is only in the dev server (see testMode in src/main.ts).
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
  },
});
