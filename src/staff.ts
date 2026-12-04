// Draws the treble staff, the played note, the trace, and the reference note on a 2D canvas.
import type { MajorKey } from './music';

export const TRACE_SECONDS = 3;
export const LOWEST_STEP = 23; // E3
export const HIGHEST_STEP = 46; // G6
const CENTER_STEP = (LOWEST_STEP + HIGHEST_STEP) / 2;

const PAPER = 'rgb(252, 250, 242)';
const INK = 'rgb(26, 26, 26)';
const REFERENCE = 'rgb(0, 122, 255)';

export interface StaffDisplay {
  key: MajorKey;
  /** The note being played, or null when nothing is heard. */
  current: { position: number; cents: number; targetStep: number; opacity: number } | null;
  /** Recent pitches. `age` is in seconds. */
  trace: { age: number; position: number; cents: number }[];
  /** The tapped reference note. */
  reference: { step: number; opacity: number } | null;
}

type Ctx = CanvasRenderingContext2D;

/** Geometry of the staff inside a canvas of the given CSS size. */
export class StaffLayout {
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
    // Narrow screens limit the spacing by the width.
    this.spacing = Math.min(height / ((HIGHEST_STEP - LOWEST_STEP) / 2 + 2), width / 22);
    this.left = this.spacing * 0.8;
    this.right = width - this.spacing * 0.8;
    this.noteX = this.left + (this.right - this.left) * 0.68;
    this.referenceX = this.noteX + this.spacing * 4;
  }

  y(step: number): number {
    return this.height / 2 - ((step - CENTER_STEP) * this.spacing) / 2;
  }

  stepAtY(y: number): number {
    return CENTER_STEP + (this.height / 2 - y) / (this.spacing / 2);
  }
}

/** Green when in tune, through yellow, to red at 45+ cents off. */
export function tuningColor(cents: number): string {
  const t = Math.min(Math.max((Math.abs(cents) - 5) / 40, 0), 1);
  return hsv(0.33 * (1 - t), 0.9, 0.72 + 0.15 * t);
}

function hsv(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `rgb(${f(5)}, ${f(3)}, ${f(1)})`;
}

export function drawStaff(ctx: Ctx, layout: StaffLayout, display: StaffDisplay): void {
  const sp = layout.spacing;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, layout.width, layout.height);

  // Faint helper lines: two ledger-line positions below and above the staff.
  ctx.strokeStyle = 'rgba(26, 26, 26, 0.13)';
  ctx.lineWidth = Math.max(1, sp * 0.06);
  ctx.setLineDash([sp * 0.5, sp * 0.35]);
  for (const step of [26, 28, 40, 42]) line(ctx, layout.left, layout.y(step), layout.right, layout.y(step));
  ctx.setLineDash([]);

  // Staff lines.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, sp * 0.07);
  for (let step = 30; step <= 38; step += 2) line(ctx, layout.left, layout.y(step), layout.right, layout.y(step));

  // Treble clef: the curl wraps the G line (step 32).
  drawClef(ctx, layout.left + sp * 1.9, layout.y(32), sp);

  // Key signature.
  const symbols = display.key.signatureSymbols;
  symbols.forEach((symbol, i) => {
    const x = layout.left + sp * 4.6 + i * sp * 0.95;
    const y = layout.y(symbol.step);
    if (symbol.accidental > 0) drawSharp(ctx, x, y, sp);
    else drawFlat(ctx, x, y, sp);
  });

  // Pitch trace: where the note was during the last seconds.
  const pixelsPerSecond = sp * 5;
  const traceStart = layout.left + sp * (5.5 + 0.95 * symbols.length);
  const r = sp * 0.13;
  for (const point of display.trace) {
    const x = layout.noteX - point.age * pixelsPerSecond;
    if (x <= traceStart) continue;
    ctx.globalAlpha = 0.55 * Math.max(0, 1 - point.age / TRACE_SECONDS);
    ctx.fillStyle = tuningColor(point.cents);
    ctx.beginPath();
    ctx.arc(x, layout.y(point.position), r, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Reference tone (tapped note).
  const reference = display.reference;
  if (reference) {
    ctx.globalAlpha = reference.opacity;
    drawLedgerLines(ctx, layout, layout.referenceX, reference.step, REFERENCE);
    drawNotehead(ctx, layout, layout.referenceX, reference.step, REFERENCE, null);
    ctx.globalAlpha = 1;
  }

  const current = display.current;
  if (current) {
    // Target scale note: hollow notehead.
    ctx.globalAlpha = 0.35 * current.opacity;
    drawLedgerLines(ctx, layout, layout.noteX, current.targetStep, INK);
    drawNotehead(ctx, layout, layout.noteX, current.targetStep, null, INK);

    // The note being played, at its exact pitch.
    const color = tuningColor(current.cents);
    ctx.globalAlpha = 0.6 * current.opacity;
    drawLedgerLines(ctx, layout, layout.noteX, Math.round(current.position), color);
    ctx.globalAlpha = current.opacity;
    drawNotehead(ctx, layout, layout.noteX, current.position, color, null);

    // Arrow that shows the direction to correct.
    if (Math.abs(Math.round(current.cents)) > 5) {
      const y = layout.y(current.position);
      const dir = current.cents < 0 ? -1 : 1; // -1 = go up
      const x = layout.noteX + sp * 1.4;
      const tipY = y + dir * sp * 0.9;
      ctx.strokeStyle = color;
      ctx.lineWidth = sp * 0.12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, tipY);
      ctx.moveTo(x - sp * 0.3, tipY - dir * sp * 0.3);
      ctx.lineTo(x, tipY);
      ctx.lineTo(x + sp * 0.3, tipY - dir * sp * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function drawNotehead(
  ctx: Ctx,
  layout: StaffLayout,
  x: number,
  step: number,
  fill: string | null,
  stroke: string | null,
): void {
  const sp = layout.spacing;
  ctx.beginPath();
  ctx.ellipse(x, layout.y(step), sp * 0.68, sp * 0.47, (-20 * Math.PI) / 180, 0, 2 * Math.PI);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = sp * 0.14;
    ctx.stroke();
  }
}

function drawLedgerLines(ctx: Ctx, layout: StaffLayout, x: number, step: number, color: string): void {
  const sp = layout.spacing;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, sp * 0.08);
  const steps: number[] = [];
  for (let s = 28; s >= step; s -= 2) steps.push(s);
  for (let s = 40; s <= step; s += 2) steps.push(s);
  for (const s of steps) line(ctx, x - sp * 1.05, layout.y(s), x + sp * 1.05, layout.y(s));
}

// The glyphs below are drawn as paths, so they look the same on every device
// (many phones have no font with a treble clef). Units: one staff spacing.

function drawClef(ctx: Ctx, x: number, y: number, sp: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sp, sp);
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.17;
  ctx.beginPath();
  ctx.moveTo(-0.55, 2.1); // ball
  ctx.bezierCurveTo(-0.45, 2.75, 0.25, 2.65, 0.25, 1.9); // hook
  ctx.lineTo(0.1, -3.2); // stem
  ctx.bezierCurveTo(0.05, -4.0, 0.25, -4.6, 0.45, -4.65); // top loop
  ctx.bezierCurveTo(0.75, -4.6, 0.85, -4.0, 0.6, -3.5);
  ctx.bezierCurveTo(0.3, -3.0, -0.9, -2.2, -0.95, -0.4); // down through the staff
  ctx.bezierCurveTo(-1.0, 0.6, -0.4, 1.1, 0.15, 1.05); // spiral around the G line
  ctx.bezierCurveTo(0.7, 1.0, 0.95, 0.5, 0.9, 0.0);
  ctx.bezierCurveTo(0.85, -0.6, 0.3, -0.95, -0.1, -0.85);
  ctx.bezierCurveTo(-0.55, -0.7, -0.65, -0.05, -0.2, 0.25);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-0.55, 2.1, 0.3, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
}

function drawSharp(ctx: Ctx, x: number, y: number, sp: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sp, sp);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.1;
  line(ctx, -0.2, -1.1, -0.2, 1.4);
  line(ctx, 0.2, -1.4, 0.2, 1.1);
  ctx.lineWidth = 0.26;
  line(ctx, -0.45, -0.25, 0.45, -0.55);
  line(ctx, -0.45, 0.55, 0.45, 0.25);
  ctx.restore();
}

function drawFlat(ctx: Ctx, x: number, y: number, sp: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sp, sp);
  ctx.strokeStyle = INK;
  ctx.lineCap = 'butt';
  ctx.lineWidth = 0.1;
  line(ctx, -0.3, -2.1, -0.3, 0.6);
  ctx.lineWidth = 0.16;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.3, 0.0);
  ctx.bezierCurveTo(0.0, -0.5, 0.75, -0.45, 0.45, 0.05);
  ctx.bezierCurveTo(0.3, 0.3, 0.0, 0.45, -0.3, 0.55);
  ctx.stroke();
  ctx.restore();
}
