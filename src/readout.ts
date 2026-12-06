// A calm readout: the numbers change at most 5 times a second, and "in tune" has hysteresis.
// Pure logic with an explicit clock (seconds). Tested in tests/readout.test.ts.

/** The shown cents and Hz change at most once in this time. They show the mean of the frames in it. */
export const READOUT_SECONDS = 0.2;

/** "In tune" starts inside the limit, but ends only this far past it (in cents). */
export function tuneMargin(limit: number): number {
  return Math.max(2, Math.round(limit / 4));
}

export interface Shown {
  /** The target note: a new note shows at once. */
  name: string;
  /** The frequency of the target note. */
  target: number;
  /** Rounded, as in the readout. */
  cents: number;
  frequency: number;
  inTune: boolean;
}

export class SteadyReading {
  shown: Shown | null = null;

  private since = 0;
  private limit = 0;
  private sumCents = 0;
  private sumFrequency = 0;
  private n = 0;

  /** One analysis frame of the played note, at time t. `limit`: the precision level, in cents. */
  push(t: number, frame: Omit<Shown, 'inTune'>, limit: number): void {
    const { name, target, cents, frequency } = frame;
    if (!this.shown || this.shown.name !== name || this.limit !== limit) {
      // A new note (or a new precision level): show it at once, with no history.
      this.limit = limit;
      this.publish(t, name, target, cents, frequency, null);
      return;
    }
    this.sumCents += cents;
    this.sumFrequency += frequency;
    this.n++;
    if (t - this.since >= READOUT_SECONDS) {
      this.publish(t, name, target, this.sumCents / this.n, this.sumFrequency / this.n, this.shown.inTune);
    }
  }

  /** The note ended: the next one starts fresh. */
  clear(): void {
    this.shown = null;
  }

  private publish(t: number, name: string, target: number, cents: number, frequency: number, wasInTune: boolean | null): void {
    const rounded = Math.round(cents);
    const off = Math.abs(rounded);
    const inTune = wasInTune ? off <= this.limit + tuneMargin(this.limit) : off <= this.limit;
    this.shown = { name, target, cents: rounded === 0 ? 0 : rounded, frequency, inTune };
    this.since = t;
    this.sumCents = 0;
    this.sumFrequency = 0;
    this.n = 0;
  }
}
