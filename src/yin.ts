// YIN pitch detector (de Cheveigné & Kawahara, 2002).
// Pure logic: no DOM, no audio. Tested in tests/yin.test.ts.

export interface YinOptions {
  windowSize?: number;
  minFrequency?: number;
  maxFrequency?: number;
}

export class YinPitchDetector {
  readonly windowSize: number;
  readonly minTau: number;
  readonly maxTau: number;
  threshold = 0.12;
  fallbackThreshold = 0.25;
  private readonly diff: Float64Array;
  private readonly raw: Float64Array;

  constructor(
    readonly sampleRate: number,
    { windowSize = 1024, minFrequency = 150, maxFrequency = 3500 }: YinOptions = {},
  ) {
    this.windowSize = windowSize;
    this.maxTau = Math.min(Math.floor(sampleRate / minFrequency) + 1, windowSize);
    this.minTau = Math.max(2, Math.floor(sampleRate / maxFrequency));
    this.diff = new Float64Array(this.maxTau + 2);
    this.raw = new Float64Array(this.maxTau + 2);
  }

  /** Number of samples that `detect` needs. */
  get requiredSamples(): number {
    return this.windowSize + this.maxTau + 2;
  }

  /** Returns the fundamental frequency in Hz, or null when the signal is not periodic. */
  detect(samples: Float32Array): number | null {
    if (samples.length < this.requiredSamples) return null;
    const { windowSize: n, minTau, maxTau, diff: d, raw: r } = this;
    const s = samples;

    // 1. Difference function.
    for (let tau = 1; tau <= maxTau + 1; tau++) {
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const x = s[i] - s[i + tau];
        sum += x * x;
      }
      r[tau] = sum;
    }
    r[0] = 0;

    // 2. Cumulative mean normalized difference.
    d[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= maxTau + 1; tau++) {
      running += r[tau];
      d[tau] = running > 0 ? (r[tau] * tau) / running : 1;
    }

    // 3. Absolute threshold: first dip below the threshold.
    let estimate = -1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (d[tau] < this.threshold) {
        while (tau + 1 <= maxTau && d[tau + 1] < d[tau]) tau++;
        estimate = tau;
        break;
      }
    }
    if (estimate < 0) {
      // No clear dip: accept the global minimum only if it is good enough.
      let best = minTau;
      for (let t = minTau; t <= maxTau; t++) if (d[t] < d[best]) best = t;
      if (!(d[best] < this.fallbackThreshold)) return null;
      estimate = best;
    }

    // 4. Refine with parabolic interpolation. High notes have few samples per
    // period, so also refine at each multiple of the period that fits: the
    // error is divided by the multiple.
    let period = this.interpolatedMinimum(estimate);
    for (let m = 2; Math.round(period * m) + 1 <= maxTau; m++) {
      let center = Math.round(period * m);
      if (r[center - 1] < r[center]) center -= 1;
      else if (r[center + 1] < r[center]) center += 1;
      if (center + 1 > maxTau + 1) break;
      period = this.interpolatedMinimum(center) / m;
    }
    return this.sampleRate / period;
  }

  private interpolatedMinimum(center: number): number {
    const s0 = this.raw[center - 1];
    const s1 = this.raw[center];
    const s2 = this.raw[center + 1];
    const denom = s0 - 2 * s1 + s2;
    if (Math.abs(denom) <= 1e-12) return center;
    const shift = (s0 - s2) / (2 * denom);
    return center + (Math.abs(shift) < 1 ? shift : 0);
  }
}
