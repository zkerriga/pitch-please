import { expect, test } from 'vitest';
import { SteadyReading, tuneMargin } from '../src/readout';
import { makeNote } from '../src/music';

const A4 = makeNote(5, 0, 4);
const B4 = makeNote(6, 0, 4);
const frame = (cents: number, note = A4) => ({ note, cents, frequency: note.frequency * 2 ** (cents / 1200) });

test('the margin: 2 cents at Max, 3 at Good, 5 at Ok', () => {
  expect([5, 10, 20].map(tuneMargin)).toEqual([2, 3, 5]);
});

test('a new note shows at once', () => {
  const s = new SteadyReading();
  s.push(0, frame(4), 10);
  expect(s.shown).toMatchObject({ note: { id: 'A4' }, cents: 4, inTune: true });
});

test('the numbers change at most once in 0.2 s, and show the mean', () => {
  const s = new SteadyReading();
  s.push(0, frame(0), 10);
  s.push(0.05, frame(6), 10);
  s.push(0.1, frame(-6), 10);
  expect(s.shown?.cents).toBe(0);
  s.push(0.2, frame(9), 10);
  expect(s.shown?.cents).toBe(3); // mean of 6, −6, 9
});

test('"in tune" starts inside the limit, and ends only past the margin', () => {
  const s = new SteadyReading();
  s.push(0, frame(12), 10);
  expect(s.shown?.inTune).toBe(false);
  s.push(0.25, frame(10), 10);
  expect(s.shown?.inTune).toBe(true);
  s.push(0.5, frame(13), 10);
  expect(s.shown).toMatchObject({ cents: 13, inTune: true }); // inside the margin: no change
  s.push(0.75, frame(14), 10);
  expect(s.shown?.inTune).toBe(false);
  s.push(1, frame(12), 10);
  expect(s.shown?.inTune).toBe(false); // back in only inside the limit
});

test('a new note, a new level, or a cleared note starts with no history', () => {
  const s = new SteadyReading();
  s.push(0, frame(10), 10);
  s.push(0.2, frame(12), 10);
  expect(s.shown?.inTune).toBe(true);
  s.push(0.25, frame(12), 5); // new level: at once, judged fresh
  expect(s.shown).toMatchObject({ cents: 12, inTune: false });
  s.push(0.3, frame(-3, B4), 5); // new note: at once
  expect(s.shown).toMatchObject({ note: { id: 'B4' }, cents: -3 });
  s.clear();
  expect(s.shown).toBe(null);
});
