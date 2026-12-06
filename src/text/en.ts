// All texts that the user sees, in English. Another language uses the same keys (see index.ts).
// Not here: the brand name "Pitch, Please!".
// index.html uses the plain texts by key: data-text, data-text-aria-label, and %text.key%.
import type { Accidental, Letter } from '../music';

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

export const en = {
  /** The language of these texts: <html lang>. */
  lang: 'en',

  /** The meta description, the start card, and the info card. */
  tagline: 'Play a violin and see whether you are in tune',

  // ---- Start card ----

  startButton: 'Start',
  startPrivacy: 'The microphone is used only inside this page. Nothing is recorded or sent anywhere',
  /** Replaces the tagline in demo mode (?demo). */
  startDemo: 'Demo mode: a built-in tone plays the scale instead of the microphone',

  // ---- Notes ----

  /**
   * A note name: "B♭4", "F♯3". With no octave, the name of a key: "B♭".
   * `letter`: C = 0 … B = 6. `accidental`: +1 sharp, −1 flat, 0 natural.
   */
  noteName: (letter: Letter, accidental: Accidental, octave?: number) =>
    LETTERS[letter] + (accidental > 0 ? '♯' : accidental < 0 ? '♭' : '') + (octave ?? ''),

  // ---- Controls ----

  keysLabel: 'Major key',
  moreKeysLabel: 'More keys',
  /** A key button, for screen readers. `name`: "D", "B♭". */
  keyLabel: (name: string) => `${name} major`,
  filter: 'Noise filter',
  staffLabel: 'Music staff. Tap to hear a note',

  // ---- Readout ----

  inTune: 'in tune',
  tooLow: 'too low',
  tooHigh: 'too high',
  /** The error of the played note: "+4¢", "−12¢". */
  cents: (cents: number) => `${cents >= 0 ? '+' : '-'}${Math.abs(cents)}¢`,
  /** A frequency: "440.0 Hz". */
  hertz: (hertz: number) => `${hertz.toFixed(1)} Hz`,

  // ---- Precision ----

  precisionLabel: 'Precision',
  /** The precision button, for screen readers. */
  precisionButtonLabel: (level: string, cents: number) => `Precision: ${level}, ±${cents} cents`,
  levels: { max: 'Max', good: 'Good', ok: 'Ok' },
  /** The limit of "in tune", under a level name: "±10¢". */
  tolerance: (cents: number) => `±${cents}¢`,

  // ---- Info card ----

  infoLabel: 'About',
  infoTap: 'Tap a line or a space to hear its note',
  infoPrivacy: 'The sound stays on this device. Nothing is recorded or sent',
  feedback: 'Send feedback',
  source: 'Source code',
  /** `version`: "0.1", "0.1.2". */
  version: (version: string) => `v${version}`,

  // ---- Errors: red text in the readout that says what to do ----

  micBlocked: 'The microphone is blocked. Allow it in the site settings, then reload the page',
  micNotFound: 'No microphone found. Connect a microphone, then reload the page',
  micBusy: 'Another app uses the microphone. Close that app, then reload the page',
  micInsecure: 'The microphone needs a secure page. Open the app over HTTPS or on localhost',
  micUnsupported: 'This browser cannot use the microphone. Try Chrome, Safari, or Firefox',
  /** The user can tap this error. */
  micStopped: 'Listening stopped. Tap here to listen again',
  /** `detail`: the browser's error message, in English. */
  audioFailed: (detail: string) => `Audio does not work in this browser: ${detail}`,
};
