// The reference tone synthesizer. Pure logic: it runs on the audio thread (tone-worklet.ts),
// so every change starts at the next audio block and is calculated sample by sample.
// No event is scheduled on the main thread clock, so no event can come late and make a click.
// Tested in tests/tone-synth.test.ts.

/** The shortest reference tone, so a quick tap still gives a clear note. */
export const TONE_MIN_SECONDS = 0.3;
/** The output level of one tone. With the harmonics, the peak is about 0.41. */
export const TONE_LEVEL = 0.2;
/** Piano-like harmonics: the amplitude of each multiple of the frequency. */
export const TONE_HARMONICS = [1, 0.45, 0.3, 0.15, 0.1, 0.06];
const ATTACK_SECONDS = 0.012;
/** The release time constant: the tone is silent about 0.3 s after the release starts. */
const RELEASE_SECONDS = 0.06;
/** Below this gain (−80 dB) a released tone is removed. */
const SILENT = 1e-4;

export type ToneMessage = { type: 'on'; id: number; frequency: number } | { type: 'off'; id: number };

/** At most this many tones sound at once (the held one and the ones that fade out). */
const MAX_VOICES = 8;

/**
 * One tone. The synth makes all voices once and reuses them: the audio thread must not allocate memory,
 * because a garbage collection there makes the audio late, and late audio is a click.
 */
class Voice {
  active = false;
  id = 0;
  /** The phase step of the fundamental, in radians per sample. */
  step = 0;
  phase = 0;
  /** Per harmonic: the attack peak, the steady level after it, the decay coefficient, and the current level. */
  readonly peak = new Float64Array(TONE_HARMONICS.length);
  readonly sustain = new Float64Array(TONE_HARMONICS.length);
  readonly decay = new Float64Array(TONE_HARMONICS.length);
  readonly level = new Float64Array(TONE_HARMONICS.length);
  /** Samples since the start. */
  age = 0;
  /** The age when the release starts, or -1 while the tone is held. */
  releaseAt = -1;
  gain = 1;
}

export class ToneSynth {
  private readonly voices: Voice[] = [];
  private readonly attack: number;
  private readonly minAge: number;
  private readonly release: number;

  constructor(readonly sampleRate: number) {
    this.attack = Math.max(1, Math.round(ATTACK_SECONDS * sampleRate));
    this.minAge = Math.round(TONE_MIN_SECONDS * sampleRate);
    this.release = Math.exp(-1 / (RELEASE_SECONDS * sampleRate));
    for (let i = 0; i < MAX_VOICES; i++) this.voices.push(new Voice());
  }

  /** The number of tones that still sound. */
  get active(): number {
    let n = 0;
    for (let i = 0; i < this.voices.length; i++) if (this.voices[i].active) n++;
    return n;
  }

  handle(message: ToneMessage): void {
    if (message.type === 'on') this.noteOn(message.id, message.frequency);
    else this.noteOff(message.id);
  }

  /** Starts a tone. Only one tone is held: the others start their release now. */
  noteOn(id: number, frequency: number): void {
    // A free voice, or else the quietest one (it fades out, so the cut is small).
    let voice = this.voices[0];
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (!v.active) {
        voice = v;
        break;
      }
      if (v.gain < voice.gain) voice = v;
    }
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v.active && (v.releaseAt < 0 || v.releaseAt > v.age)) v.releaseAt = v.age;
    }
    voice.active = true;
    voice.id = id;
    voice.step = (2 * Math.PI * frequency) / this.sampleRate;
    voice.phase = 0;
    voice.age = 0;
    voice.releaseAt = -1;
    voice.gain = 1;
    for (let k = 0; k < TONE_HARMONICS.length; k++) {
      const h = k + 1;
      const amplitude = frequency * h < this.sampleRate / 2 ? TONE_HARMONICS[k] : 0; // above Nyquist: silent
      voice.peak[k] = amplitude;
      // The strike fades to a steady level. Higher harmonics fade faster and lower, so the held tone is softer.
      voice.sustain[k] = (amplitude * 0.5) / h;
      voice.decay[k] = 1 - Math.exp(-(0.9 + h * 0.5) / this.sampleRate);
      voice.level[k] = 0;
    }
  }

  /** Releases a tone, but not before TONE_MIN_SECONDS after its start. */
  noteOff(id: number): void {
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      if (v.active && v.id === id && v.releaseAt < 0) v.releaseAt = Math.max(v.age, this.minAge);
    }
  }

  /** Writes the next samples of all tones into `out`. */
  render(out: Float32Array): void {
    out.fill(0);
    const { attack, release } = this;
    const twoPi = 2 * Math.PI;
    const harmonics = TONE_HARMONICS.length;
    for (let j = 0; j < this.voices.length; j++) {
      const v = this.voices[j];
      if (!v.active) continue;
      const { peak, sustain, decay, level } = v;
      for (let i = 0; i < out.length; i++) {
        let sample = 0;
        for (let k = 0; k < harmonics; k++) {
          let l = level[k];
          if (v.age < attack) l = (peak[k] * (v.age + 1)) / attack;
          else l += (sustain[k] - l) * decay[k];
          level[k] = l;
          sample += l * Math.sin((k + 1) * v.phase);
        }
        if (v.releaseAt >= 0 && v.age >= v.releaseAt) v.gain *= release;
        out[i] += sample * v.gain * TONE_LEVEL;
        v.phase += v.step;
        if (v.phase >= twoPi) v.phase -= twoPi;
        v.age++;
      }
      if (v.gain < SILENT) v.active = false;
    }
  }
}
