import { expect, test } from 'vitest';
import { columnWidth, isInTune, tuningColor } from '../src/staff';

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
