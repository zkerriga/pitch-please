import { expect, test } from 'vitest';
import { Attention } from '../src/attention';

/** A note heard every 1/50 s from `from` to `to`. */
function play(a: Attention, from: number, to: number): void {
  const n = Math.round((to - from) / 0.02);
  for (let i = 0; i <= n; i++) {
    const t = i === n ? to : from + i * 0.02;
    a.sound(t);
    a.update(t);
  }
}

test('the first note starts Playing', () => {
  const a = new Attention(0);
  a.update(1);
  expect(a.playing).toBe(false);
  a.sound(1.02);
  expect(a.playing).toBe(true);
});

test('Playing ends after 40 s without a note, and Idle starts again', () => {
  const a = new Attention(0);
  play(a, 0, 3);
  a.update(42.9);
  expect(a.playing).toBe(true);
  a.update(43);
  expect(a.playing).toBe(false);
  expect(a.idleSince).toBe(43);
});

test('Adjusting: 10 s after a tap, or after a continuous interaction stops', () => {
  const a = new Attention(0);
  expect(a.adjusting(0)).toBe(false);
  a.touch(5);
  expect(a.adjusting(14.9)).toBe(true);
  expect(a.adjusting(15)).toBe(false);
  a.begin('menu', 20);
  expect(a.adjusting(100)).toBe(true);
  a.end('menu', 100);
  expect(a.adjusting(109.9)).toBe(true);
  expect(a.adjusting(110)).toBe(false);
});

test('Adjusting lasts while any of the interactions goes on', () => {
  const a = new Attention(0);
  a.begin('menu', 0);
  a.begin('drag', 1);
  a.end('menu', 2);
  expect(a.adjusting(50)).toBe(true);
  a.end('drag', 50);
  a.end('drag', 70); // already stopped: no change
  expect(a.adjusting(60)).toBe(false);
});

test('eyes: at the start of Idle, then after 30 s and 60 s more, then not again', () => {
  const a = new Attention(10);
  const due = (t: number) => a.eyesDue(t);
  expect(due(10)).toBe(true);
  expect(due(11)).toBe(false);
  expect(due(39.9)).toBe(false);
  expect(due(40)).toBe(true);
  expect(due(99.9)).toBe(false);
  expect(due(100)).toBe(true);
  expect(due(1000)).toBe(false);
  a.restartIdle(2000);
  expect(due(2000)).toBe(true);
});

test('no eyes while Playing', () => {
  const a = new Attention(0);
  play(a, 0, 3);
  expect(a.eyesDue(10)).toBe(false);
});
