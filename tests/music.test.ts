import { expect, test } from 'vitest';
import { KEYS, type MajorKey } from '../src/music';

const key = (name: string): MajorKey => {
  const k = KEYS.find((k) => k.name === name);
  if (!k) throw new Error(`no key ${name}`);
  return k;
};

test.each([
  [440, 'A4', 33], // in tune
  [440 * 2 ** (0.5 / 12), 'A4', 33.25], // +50 cents, A→B is 2 semitones
  [369.994 * 2 ** (0.5 / 12), 'F♯4', 31.5], // +50 cents, F♯→G is 1 semitone
  [196, 'G3', 25], // open G string
])('D major: %f Hz → %s at step %f', (f, name, position) => {
  const r = key('D').reading(f);
  expect(r?.target.fullName).toBe(name);
  expect(r?.position).toBeCloseTo(position, 2);
});

test('key signatures', () => {
  expect(key('A').signatureSymbols.map((s) => s.step)).toEqual([38, 35, 39]);
  expect(key('B♭').noteAtStep(34)?.fullName).toBe('B♭4');
  expect(key('E').noteAtStep(30)?.fullName).toBe('E4');
  expect(key('C').reading(10)).toBeNull();
});
