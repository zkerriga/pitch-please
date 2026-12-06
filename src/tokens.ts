// Design tokens: the colors, timings, and opacities of the app, in one place.
// The rules behind them are in docs/design.md (the section names are in the comments).
// The canvas and the scripts use these values directly. The CSS gets some of them as variables (see cssVariables).
// Not here: the staff geometry (src/staff.ts), the sound (src/tone-synth.ts, src/audio.ts), and the precision levels (src/main.ts).

// ---- Colors ----

/** The colors of the app. CSS: var(--bg), var(--fg), ... (camelCase becomes kebab-case: onAccent is --on-accent) */
export const colors = {
  /** The page. index.html (%color.bg%) and public/manifest.webmanifest use it too: tests/tokens.test.ts checks the manifest */
  bg: '#1c1c1e',
  /** Text, and the staff: lines, key signature, target ring (with the opacities below) */
  fg: '#f2f2f2',
  /** Less important text: labels, Hz, the eyes */
  muted: '#9a9a9a',
  /** The key bar, the buttons, and the filter track */
  panel: '#3a3a3c',
  /** The cards and the menu items */
  sheet: '#2c2c2e',
  /** The chosen item, the filter thumb, the Start button, and the reference tone */
  accent: '#0a84ff',
  /** Text and icons on the accent color */
  onAccent: '#fff',
  /** Error text in the readout */
  error: '#ff453a',
  /** The live sound level on the noise filter (the gray line) */
  levelLine: '#6e6e73',
} as const;

export type ColorName = keyof typeof colors;

/** `colors.fg` with an opacity, for the canvas */
export function fg(alpha: number): string {
  return withAlpha(colors.fg, alpha);
}

/** A #rgb or #rrggbb color with an opacity: rgba(…) */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * The note color (Values: Color). Green inside the limit. Outside, from yellow to red, so a miss never looks green.
 * In HSV: the hue goes from green to red, and the brightness goes up a little.
 */
export const TUNING_COLOR = {
  /** Red at this many cents past the limit */
  redCents: 35,
  /** Hue, 0…1: green inside the limit, red at the end. Just past the limit, the color is halfway (yellow) */
  hueInTune: 0.33,
  hueRed: 0,
  saturation: 0.9,
  /** Brightness, 0…1 */
  valueInTune: 0.72,
  valueRed: 0.87,
};

// ---- Staff opacities (0…1, of colors.fg) ----

/** The dotted helper lines at the ledger-line positions */
export const HELPER_LINE_OPACITY = 0.25;
/** The staff lines and the ledger lines */
export const STAFF_LINE_OPACITY = 0.42;
/** The target ring: the exact line or space of the played note */
export const TARGET_RING_OPACITY = 0.45;
/** Key signature: the base opacity in Idle */
export const SIG_IDLE = 0.6;
/** Key signature: the base opacity while Playing */
export const SIG_FAINT = 0.14;
/** Key signature: an accidental that a note matches (the played note, a reference tone, or a new key) */
export const SIG_LIT = 0.8;
/** The reference tone (accent color) while the finger holds it */
export const REFERENCE_OPACITY = 0.9;
/** The newest trace dots. They fade with age */
export const TRACE_OPACITY = 0.95;

// ---- Staff timings (Behavior: Key signature, Fades, Trace) ----

/** Key signature: from the Idle base down to the Playing base, when Playing starts */
export const SIG_DOWN_SECONDS = 0.3;
/** Key signature: from the Playing base up to the Idle base, when Idle comes back */
export const SIG_UP_SECONDS = 1;
/** Everything that ends fades out in this time: the note (with its readout and accidental) and the reference tone */
export const FADE_SECONDS = 0.5;
/** After the sound stops, the note stays full this long, so a short gap (a bow change) does not show */
export const NOTE_HOLD_SECONDS = 0.1;
/** A new key lights the key signature for this long. The last FADE_SECONDS fade out */
export const KEY_PULSE_SECONDS = 2;
/** The trace dots fade out to zero at this age */
export const TRACE_SECONDS = 3;
/** The trace dots move left at this speed, in line spaces per second */
export const TRACE_SPEED = 1.5;

// ---- States and readout (Behavior: Idleness states, Controls, Readout) ----

/** Playing ends (back to Idle) after this long without a note */
export const PAUSE_SECONDS = 40;
/** Adjusting ends this long after the last interaction stops */
export const ADJUST_SECONDS = 10;
/** The controls while Playing (and not Adjusting) */
export const CONTROLS_FAINT_OPACITY = 0.25;
/** The controls change slowly in this time: the fade when Playing starts, when Adjusting ends, and the return in Idle */
export const CONTROLS_FADE_SECONDS = 1;
/** The controls become clear in this time on an interaction ("at once") */
export const CONTROLS_WAKE_SECONDS = 0.15;
/** The shown cents and Hz change at most once in this time. They show the mean of the frames in it */
export const READOUT_SECONDS = 0.2;
/** In Idle, the eyes show at its start, then after these gaps. Not again until the next Idle */
export const EYES_GAPS = [0, 30, 60];
/** One look of the eyes: they look left and right, blink twice, and fade out */
export const EYES_SECONDS = 4.4;

// ---- More keys (Behavior: More keys) ----

/** The second row of keys closes after this long without a key tap or a reference tone */
export const KEYS_IDLE_SECONDS = 10;
/** Then it fades out in this time */
export const KEYS_FADE_SECONDS = 1;

// ---- CSS ----

/** The tokens that the CSS uses, as CSS variables */
export function cssVariables(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [name, value] of Object.entries(colors)) vars[`--${kebab(name)}`] = value;
  vars['--controls-faint'] = String(CONTROLS_FAINT_OPACITY);
  vars['--controls-fade'] = `${CONTROLS_FADE_SECONDS}s`;
  vars['--controls-wake'] = `${CONTROLS_WAKE_SECONDS}s`;
  vars['--keys-fade'] = `${KEYS_FADE_SECONDS}s`;
  vars['--eyes'] = `${EYES_SECONDS}s`;
  return vars;
}

/** Sets the CSS variables on <html>. Call it before the page shows (index.html hides the body until .ready) */
export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(cssVariables())) root.style.setProperty(name, value);
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}
