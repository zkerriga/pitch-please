# Screenshot tests

These tests compare the app with saved screenshots. Use them to make sure that a change in the code does not change the visuals.

## Run

```bash
npm run test:visual
```

A failed test shows the difference in a report: open `tests/visual/report/index.html`.

## Update the screenshots

```bash
npm run test:visual:update
```

## Limits

- **The screenshots are from Linux, with its fallback font.** They do not look like a real phone, but they find changes. Do not run `npx playwright test` directly on a Mac: macOS draws fonts differently, so each test fails
- **CI runs the tests on each pull request.** If a test fails, CI attaches the report as the artifact `visual-report`
- **Not tested:** the eyes in Idle, landscape (not supported), demo mode (a dev tool), and Safari
