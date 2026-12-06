import { expect, test } from 'vitest';
import { ToneSynth, TONE_HARMONICS, TONE_LEVEL, TONE_MIN_SECONDS } from '../src/tone-synth';

const RATE = 48000;
const BLOCK = 128; // one Web Audio render quantum

/** Renders `seconds` of sound in audio blocks, as the worklet does. */
function render(synth: ToneSynth, seconds: number): Float32Array {
  const out = new Float32Array(Math.round((seconds * RATE) / BLOCK) * BLOCK);
  for (let i = 0; i < out.length; i += BLOCK) synth.render(out.subarray(i, i + BLOCK));
  return out;
}

/** The largest step between two samples. */
function maxStep(samples: Float32Array): number {
  let max = 0;
  for (let i = 1; i < samples.length; i++) max = Math.max(max, Math.abs(samples[i] - samples[i - 1]));
  return max;
}

/** The largest absolute sample. */
function peak(samples: Float32Array): number {
  let max = 0;
  for (const x of samples) max = Math.max(max, Math.abs(x));
  return max;
}

/** The largest step that one smooth tone at `frequency` can make: the slope of its sum of sines. */
function smoothStep(frequency: number): number {
  const slope = TONE_HARMONICS.reduce((sum, a, k) => sum + a * (k + 1), 0);
  return TONE_LEVEL * slope * ((2 * Math.PI * frequency) / RATE);
}

test('fast note changes make no click', () => {
  const synth = new ToneSynth(RATE);
  const parts: Float32Array[] = [];
  // Taps every 50 ms between G3 and A3, then a held note that the finger releases.
  for (let i = 0; i < 10; i++) {
    synth.noteOn(i, i % 2 ? 220 : 196);
    parts.push(render(synth, 0.05));
    synth.noteOff(i);
  }
  synth.noteOn(99, 196);
  parts.push(render(synth, 1));
  synth.noteOff(99);
  parts.push(render(synth, 1));
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    all.set(p, offset);
    offset += p.length;
  }
  // A cut of a tone is a jump of up to 0.4. Overlapping smooth tones stay under the sum of their slopes.
  expect(maxStep(all)).toBeLessThan(3 * smoothStep(220));
  expect(peak(all)).toBeLessThan(1);
});

test('a held note sounds until it is released, then goes silent', () => {
  const synth = new ToneSynth(RATE);
  synth.noteOn(1, 440);
  const held = render(synth, 3);
  expect(maxStep(held.subarray(held.length - 4800))).toBeGreaterThan(0.001); // still sounds after 3 s
  synth.noteOff(1);
  render(synth, 1);
  expect(synth.active).toBe(0);
  expect(maxStep(render(synth, 0.1))).toBe(0);
});

test('a quick tap still sounds for TONE_MIN_SECONDS', () => {
  const synth = new ToneSynth(RATE);
  synth.noteOn(1, 440);
  synth.noteOff(1);
  const tap = render(synth, TONE_MIN_SECONDS);
  expect(peak(tap.subarray(tap.length - 480))).toBeGreaterThan(0.05);
  render(synth, 1);
  expect(synth.active).toBe(0);
});

test('many fast taps reuse the voices', () => {
  const synth = new ToneSynth(RATE);
  for (let i = 0; i < 40; i++) {
    synth.noteOn(i, 196 + i * 10);
    synth.noteOff(i);
    render(synth, 0.02);
  }
  expect(synth.active).toBeLessThanOrEqual(8);
  render(synth, 1);
  expect(synth.active).toBe(0);
});
