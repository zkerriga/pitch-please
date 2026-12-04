// Pitch accuracy over the violin range.
import { describe, expect, test } from 'vitest';
import { YinPitchDetector } from '../src/yin';

function bright(f: number, sampleRate: number, count: number): Float32Array {
  // Sawtooth-like tone (12 harmonics) plus a little noise.
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / sampleRate;
    let s = 0;
    for (let k = 1; k <= 12 && f * k < sampleRate / 2; k++) s += Math.sin(2 * Math.PI * f * k * t + k) / k;
    out[i] = s * 0.3 + (Math.random() * 2 - 1) * 0.01;
  }
  return out;
}

describe.each([44100, 48000])('at %i Hz', (sampleRate) => {
  test('detects G3…E7 within 3 cents', () => {
    const detector = new YinPitchDetector(sampleRate);
    let worst = 0;
    for (let midi = 55; midi <= 100; midi++) {
      for (const detune of [-37, 0, 23]) {
        const f = 440 * 2 ** ((midi - 69 + detune / 100) / 12);
        const got = detector.detect(bright(f, sampleRate, detector.requiredSamples));
        expect(got, `no pitch for ${f.toFixed(2)} Hz`).not.toBeNull();
        const err = Math.abs(1200 * Math.log2(got! / f));
        worst = Math.max(worst, err);
        expect(err, `${f.toFixed(2)} Hz detected as ${got!.toFixed(2)} Hz`).toBeLessThanOrEqual(3);
      }
    }
    console.log(`worst error at ${sampleRate} Hz: ${worst.toFixed(2)} cents`);
  });
});

test('silence gives no pitch', () => {
  const detector = new YinPitchDetector(48000);
  expect(detector.detect(new Float32Array(detector.requiredSamples))).toBeNull();
});
