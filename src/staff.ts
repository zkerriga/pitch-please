// Draws the treble staff, the played note, the trace, and the reference note on a 2D canvas.
// The look is in docs/styles.html. The rules that a picture does not show are in docs/design.md.
import type { MajorKey } from './music';

export const TRACE_SECONDS = 3;
export const LOWEST_STEP = 23; // E3: the lowest step that the staff shows
export const HIGHEST_STEP = 46; // G6: the highest step that the staff shows
export const TAP_LOWEST_STEP = 25; // G3: the lowest reference tone
export const TAP_HIGHEST_STEP = 43; // D6: the highest reference tone
/** On a wide screen, the app column is at most this many line spaces wide, centered. */
export const COLUMN_SP = 13;

const CENTER_STEP = (LOWEST_STEP + HIGHEST_STEP) / 2;
/** The staff height, in line spaces. */
const RANGE = (HIGHEST_STEP - LOWEST_STEP) / 2 + 1;
// Horizontal units: one unit is one line space at the narrowest. A wider screen stretches the line space up to MAX_STRETCH.
const MAX_STRETCH = 1.6;
const EDGE = 0.4;
const LEDGER = 1.05;
const REF_GAP = 3.0;
const UNITS = EDGE + 0.7 + 3 * 0.85 + 0.45 + 2.2 + LEDGER + REF_GAP + LEDGER + EDGE;

const SIG_STEP = 0.4; // distance between key-signature accidentals, in line spaces
const SIG_SIZE = 0.48; // accidental size, in line spaces
/** Key signature: the base opacity in Idle. */
export const SIG_IDLE = 0.6;
/** Key signature: the base opacity while Playing. */
export const SIG_FAINT = 0.14;
/** Key signature: an accidental that a note matches (the played note, a reference tone, or a new key). */
export const SIG_LIT = 0.8;
/** Everything that ends fades out in this time: the note (with its readout and accidental) and the reference tone. */
export const FADE_SECONDS = 0.5;
/** After the sound stops, the note stays full this long, so a short gap (a bow change) does not show. */
export const NOTE_HOLD_SECONDS = 0.1;
/** A new key lights the key signature for 2 s. The last FADE_SECONDS fade out. */
export const KEY_PULSE_SECONDS = 2;
const REFERENCE_OPACITY = 0.9;
const TRACE_SPEED = 1.5; // line spaces per second

const FG = 'rgba(242, 242, 242, ';
const fg = (alpha: number) => `${FG}${alpha})`;
const ACCENT = '#0a84ff';

export interface StaffDisplay {
  key: MajorKey;
  /** The precision level: the limit in cents. */
  tolerance: number;
  /** The base opacity of the key signature: from SIG_IDLE (Idle) to SIG_FAINT (Playing). */
  signature: number;
  /** 0…1: a new key lights all the accidentals (see keyPulseFade). */
  keyPulse: number;
  /** The note being played, or null when nothing shows. */
  /** cents and inTune: the steady values of the readout (see src/readout.ts), so the color agrees with the status. */
  current: { position: number; cents: number; inTune: boolean; targetStep: number; opacity: number } | null;
  /** Recent pitches. `time` is in seconds, on the same clock as `now`. */
  trace: { time: number; position: number; cents: number }[];
  now: number;
  /** The tapped reference note. `fade`: 0…1, see referenceFade. */
  reference: { step: number; fade: number } | null;
}

type Ctx = CanvasRenderingContext2D;

/** A new key: 1 until the last FADE_SECONDS, then down to 0 at KEY_PULSE_SECONDS. */
export function keyPulseFade(age: number): number {
  if (age < 0 || age >= KEY_PULSE_SECONDS) return 0;
  return Math.min(1, (KEY_PULSE_SECONDS - age) / FADE_SECONDS);
}

/** The reference note, `released` seconds after its tone ends (negative: it still sounds): 1, then down to 0. */
export function referenceFade(released: number): number {
  if (released <= 0) return 1;
  return Math.max(0, 1 - released / FADE_SECONDS);
}

/** The played note, its readout and its accidental, `silence` seconds after the sound stopped: 1, then down to 0. */
export function noteFade(silence: number): number {
  return Math.min(1, Math.max(0, 1 - (silence - NOTE_HOLD_SECONDS) / FADE_SECONDS));
}

/** An accidental: from the base opacity up to SIG_LIT, as much as a matching note is visible (0…1). */
export function signatureOpacity(base: number, lit: number): number {
  return base + (SIG_LIT - base) * lit;
}

/** The width of the app column for a given staff height, in CSS px. */
export function columnWidth(staffHeight: number): number {
  return Math.round((COLUMN_SP * staffHeight) / RANGE);
}

/** Geometry of the staff inside a canvas of the given CSS size. */
export class StaffLayout {
  /** Horizontal unit. */
  readonly unit: number;
  /** Distance between two staff lines. */
  readonly spacing: number;
  readonly left: number;
  readonly right: number;
  readonly noteX: number;
  readonly referenceX: number;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.unit = Math.min(height / RANGE, width / UNITS);
    this.spacing = Math.min(height / RANGE, this.unit * MAX_STRETCH);
    this.left = EDGE * this.unit;
    this.right = width - EDGE * this.unit;
    this.noteX = this.right - (LEDGER + REF_GAP) * this.unit;
    // The tapped note: midway between the played note and the screen edge.
    this.referenceX = (this.noteX + width) / 2;
  }

  y(step: number): number {
    return this.height / 2 - ((step - CENTER_STEP) * this.spacing) / 2;
  }

  stepAtY(y: number): number {
    return CENTER_STEP + (this.height / 2 - y) / (this.spacing / 2);
  }
}

/**
 * Green inside the limit. Outside the limit, from yellow to red, so a miss never looks green.
 * Red at 35 cents past the limit. The cents are rounded, as in the readout.
 */
export function tuningColor(cents: number, tolerance: number, alpha = 1): string {
  const off = Math.abs(Math.round(cents)) - tolerance;
  const t = off <= 0 ? 0 : Math.min(0.5 + (0.5 * off) / 35, 1);
  const h = 0.33 * (1 - t);
  const s = 0.9;
  const v = 0.72 + 0.15 * t;
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `rgba(${f(5)}, ${f(3)}, ${f(1)}, ${alpha})`;
}

export function isInTune(cents: number, tolerance: number): boolean {
  return Math.abs(Math.round(cents)) <= tolerance;
}

export function drawStaff(ctx: Ctx, layout: StaffLayout, display: StaffDisplay): void {
  const L = layout;
  const sp = L.spacing;
  const symbols = display.key.signatureSymbols;
  ctx.save();
  ctx.clearRect(0, 0, L.width, L.height);

  // Helper lines at the ledger-line positions: dotted.
  ctx.strokeStyle = fg(0.25);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.setLineDash([0, 9]);
  for (const s of [26, 28, 40, 42]) line(ctx, L.left, L.y(s), L.right, L.y(s));
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  if (display.reference) clearDots(ctx, L, L.referenceX, display.reference.step, REFERENCE_OPACITY * display.reference.fade);
  if (display.current) clearDots(ctx, L, L.noteX, display.current.targetStep, display.current.opacity);

  // Staff lines: hairlines.
  ctx.strokeStyle = fg(0.42);
  ctx.lineWidth = 1.5;
  for (let s = 30; s <= 38; s += 2) line(ctx, L.left, L.y(s), L.right, L.y(s));

  // Trace, under the key signature.
  for (const b of beads(L, display, sigEnd(L, symbols.length))) {
    ctx.globalAlpha = b.alpha;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Key signature. Each accidental is one path, so the crossings are not darker.
  // An accidental lights up when a note matches it (in any octave): the played note, the reference tone, or a new key.
  const current = display.current;
  const reference = display.reference;
  const matches = (symbol: { step: number }, step: number) => symbol.step % 7 === step % 7;
  symbols.forEach((symbol, i) => {
    const lit = Math.max(
      display.keyPulse,
      current && matches(symbol, current.targetStep) ? current.opacity : 0,
      reference && matches(symbol, reference.step) ? reference.fade : 0,
    );
    ctx.globalAlpha = signatureOpacity(display.signature, lit);
    const x = L.left + 0.45 * sp + i * SIG_STEP * sp;
    (symbol.accidental > 0 ? drawSharp : drawFlat)(ctx, x, L.y(symbol.step), SIG_SIZE * sp, fg(1));
  });
  ctx.globalAlpha = 1;

  // Reference tone (tapped), in its own column on the right.
  if (reference) {
    ctx.globalAlpha = REFERENCE_OPACITY * reference.fade;
    drawLedgerLines(ctx, L, L.referenceX, reference.step, ACCENT);
    ctx.fillStyle = ACCENT;
    notehead(ctx, L, L.referenceX, L.y(reference.step));
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (current) {
    const color = tuningColor(current.inTune ? 0 : current.cents, display.tolerance);
    const y = L.y(current.position);
    ctx.globalAlpha = current.opacity;

    // Target: a ring at the exact line or space.
    drawLedgerLines(ctx, L, L.noteX, current.targetStep, fg(0.42));
    ctx.strokeStyle = fg(0.45);
    ctx.lineWidth = 1.75;
    notehead(ctx, L, L.noteX, L.y(current.targetStep));
    ctx.stroke();

    // The played note, at its exact pitch.
    ctx.fillStyle = color;
    notehead(ctx, L, L.noteX, y);
    ctx.fill();

    // Chevron: the way to go, when outside the limit.
    if (!current.inTune) {
      const dir = current.cents < 0 ? -1 : 1; // −1: play higher, the chevron points up
      const tipY = y + dir * sp * 0.95;
      const a = 0.3 * sp;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2.5, sp * 0.07);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(L.noteX - a, tipY - dir * a * 0.7);
      ctx.lineTo(L.noteX, tipY);
      ctx.lineTo(L.noteX + a, tipY - dir * a * 0.7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Where the key signature ends: the trace fades out fast from here to the start of the lines. */
function sigEnd(L: StaffLayout, count: number): number {
  return L.left + Math.max(0.6, 0.45 + (count - 1) * SIG_STEP + 0.5 * SIG_SIZE + 0.15) * L.spacing;
}

/**
 * Equal dots. Each dot is the mean pitch of a short time slice, so vibrato and noise do not show,
 * but a correction does. The dots move left at a fixed speed. They fade slowly with age (to 0 at 3 s),
 * and fast over the key signature, so that no dot goes past the start of the lines.
 */
function beads(L: StaffLayout, display: StaffDisplay, fastFrom: number) {
  const speed = TRACE_SPEED * L.spacing; // px per second
  const r = Math.max(2.5, 0.085 * L.spacing);
  const slice = (3.4 * r) / speed; // seconds per dot
  const stop = L.left + r; // the dot edge touches the line start
  const fastStart = Math.max(fastFrom, stop + 1);
  // Slices are fixed in time, so a dot keeps its pitch while it moves.
  const slices = new Map<number, { position: number; cents: number; n: number }>();
  for (const p of display.trace) {
    const i = Math.floor(p.time / slice);
    const s = slices.get(i);
    if (s) {
      s.position += p.position;
      s.cents += p.cents;
      s.n++;
    } else {
      slices.set(i, { position: p.position, cents: p.cents, n: 1 });
    }
  }
  const out: { x: number; y: number; r: number; color: string; alpha: number }[] = [];
  for (const [i, s] of slices) {
    const age = Math.max(0, display.now - (i + 0.5) * slice);
    const x = L.noteX - age * speed;
    if (x <= stop || age >= TRACE_SECONDS) continue;
    const slow = 1 - (age / TRACE_SECONDS) ** 2;
    const fast = Math.min(1, (x - stop) / (fastStart - stop));
    out.push({
      x,
      y: L.y(s.position / s.n),
      r,
      color: tuningColor(s.cents / s.n, display.tolerance),
      alpha: 0.95 * slow * fast,
    });
  }
  return out;
}

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function notehead(ctx: Ctx, L: StaffLayout, x: number, y: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, 0.56 * L.spacing, 0.44 * L.spacing, 0, 0, 2 * Math.PI);
}

function ledgerSteps(step: number): number[] {
  return [26, 28, 40, 42].filter((s) => (s <= 28 && s >= step) || (s >= 40 && s <= step));
}

/** Ledger lines: solid, the same as the staff lines. */
function drawLedgerLines(ctx: Ctx, L: StaffLayout, x: number, step: number, color: string): void {
  const half = LEDGER * L.unit;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  for (const s of ledgerSteps(step)) line(ctx, x - half, L.y(s), x + half, L.y(s));
}

/** Removes the helper dots where a ledger line goes, so that the line looks solid. */
function clearDots(ctx: Ctx, L: StaffLayout, x: number, step: number, opacity: number): void {
  const half = LEDGER * L.unit + 3;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.globalAlpha = opacity;
  for (const s of ledgerSteps(step)) ctx.fillRect(x - half, L.y(s) - 3, 2 * half, 6);
  ctx.restore();
}

// Monoline accidentals, drawn as paths so they look the same on every device.
// Units: the accidental size.

function scaled(ctx: Ctx, x: number, y: number, k: number, color: string, draw: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.15;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  draw();
  ctx.stroke();
  ctx.restore();
}

function drawSharp(ctx: Ctx, x: number, y: number, k: number, color: string): void {
  scaled(ctx, x, y, k, color, () => {
    ctx.moveTo(-0.22, -1.0);
    ctx.lineTo(-0.22, 1.15);
    ctx.moveTo(0.22, -1.15);
    ctx.lineTo(0.22, 1.0);
    ctx.moveTo(-0.5, -0.28);
    ctx.lineTo(0.5, -0.5);
    ctx.moveTo(-0.5, 0.5);
    ctx.lineTo(0.5, 0.28);
  });
}

function drawFlat(ctx: Ctx, x: number, y: number, k: number, color: string): void {
  scaled(ctx, x, y, k, color, () => {
    ctx.moveTo(-0.3, -1.8);
    ctx.lineTo(-0.3, 0.55);
    ctx.bezierCurveTo(0.1, 0.35, 0.6, 0.05, 0.45, -0.22);
    ctx.bezierCurveTo(0.3, -0.5, -0.05, -0.35, -0.3, -0.05);
  });
}
