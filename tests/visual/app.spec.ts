// Screenshot tests: each test puts the app into one situation and compares it with a saved screenshot.
// Time is fake and stopped: only page.clock.runFor moves it. So the animations are the same in each run.
// The pitch frames come from the test (?test), not from a microphone. See README.md here.
import { test, expect, type Page } from '@playwright/test';

/** A typical level of a played note: above the default noise filter. */
const NOTE_LEVEL = 0.05;
/** The audio thread sends a frame about this often (in ms). */
const FRAME_MS = 20;

/** Opens the app with the clock stopped, and draws the first frames. */
async function open(page: Page, query = '?test'): Promise<void> {
  await page.clock.install({ time: new Date('2026-01-01T12:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T12:00:01Z'));
  await page.goto(query);
  await page.clock.runFor(100);
}

/** Opens the app and taps Start: Idle begins. */
async function listen(page: Page): Promise<void> {
  await open(page);
  await page.locator('#start-button').click();
  await expect(page.locator('#start')).toBeHidden();
  await page.clock.runFor(100);
}

/** Plays a note for `ms`. `hz` can change in time: `progress` goes from 0 to 1. */
async function play(page: Page, hz: number | ((progress: number) => number), ms: number): Promise<void> {
  for (let t = 0; t < ms; t += FRAME_MS) {
    const frequency = typeof hz === 'number' ? hz : hz(t / ms);
    await page.evaluate((frame) => window.pitchPleaseTest!.frame(frame), { frequency, level: NOTE_LEVEL });
    await page.clock.runFor(FRAME_MS);
  }
}

/** Takes the screenshot. The CSS animations and transitions show their end state. */
async function shot(page: Page, name: string): Promise<void> {
  await expect(page).toHaveScreenshot(`${name}.png`);
}

test('start card', async ({ page }) => {
  await open(page);
  await shot(page, 'start');
});

test('microphone blocked', async ({ page }) => {
  // No ?test: the app asks for the microphone, and the user refuses.
  // Headless Chromium has no microphone, so a stub refuses in the same way as a browser.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  await open(page, './');
  await page.locator('#start-button').click();
  await expect(page.locator('#error')).toBeVisible();
  await page.clock.runFor(100);
  await shot(page, 'mic-blocked');
});

test('idle', async ({ page }) => {
  await listen(page);
  // After the eyes: they look around for 4.4 s at the start of Idle (not tested).
  await page.clock.runFor(5000);
  await shot(page, 'idle');
});

test('playing: in tune', async ({ page }) => {
  await listen(page);
  await play(page, 440, 1000); // A4
  await shot(page, 'in-tune');
});

test('playing: too high, after a slide up', async ({ page }) => {
  await listen(page);
  await play(page, (p) => 415 + 37 * Math.min(1, p * 1.5), 2000); // up to A4 +47 cents
  await shot(page, 'too-high');
});

test('playing: too low', async ({ page }) => {
  await listen(page);
  await play(page, 432, 1000); // A4 −32 cents
  await shot(page, 'too-low');
});

test('more keys: a flat key', async ({ page }) => {
  await listen(page);
  await page.locator('button.more').click();
  await page.locator('#more-keys [data-key]').nth(3).click(); // A♭ major
  await page.clock.runFor(3000); // after the key pulse; the row stays open for 10 s
  await shot(page, 'more-keys');
});

test('reference tone: a finger holds a note', async ({ page }) => {
  await listen(page);
  const box = (await page.locator('#staff').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.clock.runFor(500);
  await shot(page, 'reference');
  await page.mouse.up();
});

test('precision menu', async ({ page }) => {
  await listen(page);
  await page.locator('#precision-button').click();
  await page.clock.runFor(500);
  await shot(page, 'precision');
});

test('info card', async ({ page }) => {
  await listen(page);
  await page.locator('#info-button').click();
  await page.clock.runFor(500);
  await shot(page, 'info');
});
