// Notes, major keys, and the mapping from a frequency to the staff.
// Pure logic: no DOM, no audio. Tested in tests/music.test.ts.

/** Letter index: C = 0 … B = 6. */
export type Letter = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** +1 = sharp, -1 = flat, 0 = natural. */
export type Accidental = -1 | 0 | 1;

export interface Note {
  letter: Letter;
  accidental: Accidental;
  octave: number;
  midi: number;
  /** Diatonic staff step: E4 (bottom line of the treble staff) = 30. */
  step: number;
  frequency: number;
  name: string;
  fullName: string;
}

export interface SignatureSymbol {
  step: number;
  accidental: Accidental;
}

export interface Reading {
  frequency: number;
  /** Nearest note of the scale. */
  target: Note;
  /** Deviation from the target note. */
  cents: number;
  /** Continuous staff step of the played pitch. */
  position: number;
}

const LETTER_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const LETTER_SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;
const LETTERS: readonly Letter[] = [0, 1, 2, 3, 4, 5, 6];
const [C, D, E, F, G, A, B] = LETTERS as [Letter, Letter, Letter, Letter, Letter, Letter, Letter];

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function frequencyToMidi(frequency: number): number {
  return 69 + 12 * Math.log2(frequency / 440);
}

export function accidentalSymbol(accidental: Accidental): string {
  return accidental > 0 ? '♯' : accidental < 0 ? '♭' : '';
}

export function makeNote(letter: Letter, accidental: Accidental, octave: number): Note {
  const midi = 12 * (octave + 1) + LETTER_SEMITONES[letter] + accidental;
  const name = LETTER_NAMES[letter] + accidentalSymbol(accidental);
  return {
    letter,
    accidental,
    octave,
    midi,
    step: octave * 7 + letter,
    frequency: midiToFrequency(midi),
    name,
    fullName: name + octave,
  };
}

const SHARP_ORDER: readonly Letter[] = [F, C, G, D, A, E, B];
const FLAT_ORDER: readonly Letter[] = [B, E, A, D, G, C, F];
// Treble clef staff steps of the key-signature symbols.
const SHARP_STEPS = [38, 35, 39, 36, 33, 37, 34];
const FLAT_STEPS = [34, 37, 33, 36, 32, 35, 31];

export class MajorKey {
  /** All notes of the scale from octave 1 to 8, low to high. */
  readonly notes: readonly Note[];

  /** @param signature > 0 sharps, < 0 flats */
  constructor(
    readonly name: string,
    readonly signature: number,
  ) {
    const notes: Note[] = [];
    for (let octave = 1; octave <= 8; octave++) {
      for (const letter of LETTERS) notes.push(makeNote(letter, this.accidental(letter), octave));
    }
    this.notes = notes;
  }

  accidental(letter: Letter): Accidental {
    if (this.signature > 0) return SHARP_ORDER.slice(0, this.signature).includes(letter) ? 1 : 0;
    if (this.signature < 0) return FLAT_ORDER.slice(0, -this.signature).includes(letter) ? -1 : 0;
    return 0;
  }

  get signatureSymbols(): SignatureSymbol[] {
    if (this.signature > 0) return SHARP_STEPS.slice(0, this.signature).map((step) => ({ step, accidental: 1 }));
    if (this.signature < 0) return FLAT_STEPS.slice(0, -this.signature).map((step) => ({ step, accidental: -1 }));
    return [];
  }

  noteAtStep(step: number): Note | null {
    return this.notes.find((note) => note.step === step) ?? null;
  }

  /** Maps a frequency to the nearest scale note and a continuous staff position. */
  reading(frequency: number): Reading | null {
    if (!(frequency > 20)) return null;
    const notes = this.notes;
    const m = frequencyToMidi(frequency);
    let index = 0;
    for (let i = 1; i < notes.length; i++) {
      if (Math.abs(notes[i].midi - m) < Math.abs(notes[index].midi - m)) index = i;
    }
    const target = notes[index];
    const above = notes[index + 1] as Note | undefined;
    const below = notes[index - 1] as Note | undefined;
    const delta = m - target.midi; // semitones
    // Adjacent scale notes are exactly one staff step apart, so the position
    // moves linearly in log-frequency space between them.
    let position = target.step;
    if (delta >= 0 && above) position += delta / (above.midi - target.midi);
    else if (delta < 0 && below) position += delta / (target.midi - below.midi);
    else position += delta / 2;
    return { frequency, target, cents: delta * 100, position };
  }
}

/** The keys in the first row of the key bar. */
export const MAIN_KEYS: readonly MajorKey[] = [
  new MajorKey('C', 0),
  new MajorKey('G', 1),
  new MajorKey('D', 2),
  new MajorKey('A', 3),
  new MajorKey('E', 4),
  new MajorKey('F', -1),
  new MajorKey('B♭', -2),
];

/**
 * The second row of the key bar (SECOND_ROW in docs/styles.html). 11 keys in total: no D♭ major (5 flats, the same
 * notes as C♯ major). It is rare in beginner violin music, and its relative minor (B♭ minor) is rare too.
 */
export const MORE_KEYS: readonly MajorKey[] = [
  new MajorKey('B', 5),
  new MajorKey('F♯', 6),
  new MajorKey('E♭', -3),
  new MajorKey('A♭', -4),
];

export const KEYS: readonly MajorKey[] = [...MAIN_KEYS, ...MORE_KEYS];
export const DEFAULT_KEY = MAIN_KEYS[2]; // D major
