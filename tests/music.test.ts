import { expect, test } from 'vitest';
import { KEYS, type MajorKey } from '../src/music';

const key = (id: string): MajorKey => {
  const k = KEYS.find((k) => k.id === id);
  if (!k) throw new Error(`no key ${id}`);
  return k;
};

test.each([
  [440, 'A4', 33], // in tune
  [440 * 2 ** (0.5 / 12), 'A4', 33.25], // +50 cents, A→B is 2 semitones
  [369.994 * 2 ** (0.5 / 12), 'F#4', 31.5], // +50 cents, F♯→G is 1 semitone
  [196, 'G3', 25], // open G string
])('D major: %f Hz → %s at step %f', (f, id, position) => {
  const r = key('D').reading(f);
  expect(r?.target.id).toBe(id);
  expect(r?.position).toBeCloseTo(position, 2);
});

test('keys: the tonic comes from the key signature', () => {
  expect(KEYS.map((k) => k.id)).toEqual(['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'B', 'F#', 'Eb', 'Ab']);
});

test('key signatures', () => {
  expect(key('A').signatureSymbols.map((s) => s.step)).toEqual([38, 35, 39]);
  expect(key('Bb').noteAtStep(34)?.id).toBe('Bb4');
  expect(key('E').noteAtStep(30)?.id).toBe('E4');
  expect(key('C').reading(10)).toBeNull();
});
