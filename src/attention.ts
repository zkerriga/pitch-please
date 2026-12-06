// What the user does now: Idle, Playing, or Adjusting (see "Idleness states" in docs/design.md).
// Pure logic with an explicit clock (seconds), so the timings can be tested. Tested in tests/attention.test.ts.

/** Playing ends (back to Idle) after this long without a note. */
export const PAUSE_SECONDS = 40;
/** Adjusting ends this long after the last interaction stops. */
export const ADJUST_SECONDS = 10;
/** In Idle, the eyes show at its start, then after these gaps. Not again until the next Idle. */
export const EYES_GAPS = [0, 30, 60];

export class Attention {
  playing = false;
  /** When the current Idle started. The eyes count from here. */
  idleSince: number;

  private lastSound = -Infinity;
  private eyesShown = 0;
  private readonly ongoing = new Set<string>();
  private lastInteraction = -Infinity;

  constructor(t: number) {
    this.idleSince = t;
  }

  /** A note is heard at time t. Any note starts Playing: the noise filter keeps out the rest. */
  sound(t: number): void {
    this.lastSound = t;
    this.playing = true;
  }

  /** Call once per frame: ends Playing after a long pause. */
  update(t: number): void {
    if (this.playing && t - this.lastSound >= PAUSE_SECONDS) {
      this.playing = false;
      this.restartIdle(t);
    }
  }

  /** Idle starts again (also when listening starts, or after an error is resolved). */
  restartIdle(t: number): void {
    this.idleSince = t;
    this.eyesShown = 0;
  }

  /** A single interaction, such as a tap on a key. */
  touch(t: number): void {
    this.lastInteraction = t;
  }

  /** A continuous interaction starts, such as an open menu or a drag. */
  begin(name: string, t: number): void {
    this.ongoing.add(name);
    this.lastInteraction = t;
  }

  /** A continuous interaction stops. Nothing happens if it did not start. */
  end(name: string, t: number): void {
    if (this.ongoing.delete(name)) this.lastInteraction = t;
  }

  adjusting(t: number): boolean {
    return this.ongoing.size > 0 || t - this.lastInteraction < ADJUST_SECONDS;
  }

  /** True once for each time the eyes should show. Call it only when they can show (Idle, no note, no error). */
  eyesDue(t: number): boolean {
    if (this.playing || this.eyesShown >= EYES_GAPS.length) return false;
    const at = this.idleSince + EYES_GAPS.slice(0, this.eyesShown + 1).reduce((a, b) => a + b, 0);
    if (t < at) return false;
    this.eyesShown++;
    return true;
  }
}
