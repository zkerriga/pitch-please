import { expect, test } from 'vitest';
import { columnWidth, isInTune, tuningColor, keyPulseFade, referenceFade, noteFade, signatureOpacity } from '../src/staff';
import { SIG_FAINT, SIG_IDLE, SIG_LIT } from '../src/tokens';

const rgb = (color: string) => color.match(/\d+/g)!.slice(0, 3).map(Number);
const isGreen = (color: string) => {
  const [r, g] = rgb(color);
  return g > 2 * r;
};

test.each([5, 10, 20])('level ±%i¢: green inside the limit, never green outside', (tolerance) => {
  expect(isGreen(tuningColor(0, tolerance))).toBe(true);
  expect(isGreen(tuningColor(-tolerance, tolerance))).toBe(true);
  expect(isGreen(tuningColor(tolerance + 1, tolerance))).toBe(false);
  expect(isGreen(tuningColor(-(tolerance + 1), tolerance))).toBe(false);
});

test('red at 35 cents past the limit', () => {
  expect(tuningColor(45, 10)).toBe(tuningColor(80, 10));
  const [r, g] = rgb(tuningColor(45, 10));
  expect(r).toBeGreaterThan(200);
  expect(g).toBeLessThan(40);
});

test('in tune uses the rounded cents, as the readout', () => {
  expect(isInTune(10.4, 10)).toBe(true);
  expect(isInTune(-10.6, 10)).toBe(false);
});

test('the column is 13 line spaces wide', () => {
  expect(columnWidth(125)).toBe(130); // 12.5 line spaces high → 10 px each
});

test('new key timing: 1 for 1.5 s, then down to 0 at 2 s', () => {
  expect(keyPulseFade(0)).toBe(1);
  expect(keyPulseFade(1.5)).toBe(1);
  expect(keyPulseFade(1.75)).toBeCloseTo(0.5);
  expect(keyPulseFade(2)).toBe(0);
  expect(keyPulseFade(-1)).toBe(0);
});

test('reference note: 1 while its tone sounds, then down to 0 in 0.5 s', () => {
  expect(referenceFade(-0.2)).toBe(1);
  expect(referenceFade(0)).toBe(1);
  expect(referenceFade(0.25)).toBeCloseTo(0.5);
  expect(referenceFade(0.5)).toBe(0);
  expect(referenceFade(3)).toBe(0);
});

test('a matched accidental goes from its base up to 80%', () => {
  expect(signatureOpacity(SIG_FAINT, 0)).toBe(SIG_FAINT);
  expect(signatureOpacity(SIG_FAINT, 1)).toBe(SIG_LIT);
  expect(signatureOpacity(SIG_IDLE, 1)).toBe(SIG_LIT);
  expect(signatureOpacity(SIG_IDLE, 0.5)).toBeCloseTo(0.7);
});

test('the note: full for 0.1 s after the sound stops, then out in 0.5 s', () => {
  expect(noteFade(0)).toBe(1);
  expect(noteFade(0.1)).toBe(1);
  expect(noteFade(0.35)).toBeCloseTo(0.5);
  expect(noteFade(0.6)).toBe(0);
  expect(noteFade(5)).toBe(0);
});
