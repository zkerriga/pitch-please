// App state, controls, and the render loop.
import './style.css';
import { version } from '../package.json';
import { KEYS, MAIN_KEYS, MORE_KEYS, DEFAULT_KEY, type MajorKey, type Reading } from './music';
import {
  StaffLayout,
  drawStaff,
  tuningColor,
  columnWidth,
  TAP_LOWEST_STEP,
  TAP_HIGHEST_STEP,
  keyPulseFade,
  referenceFade,
  noteFade,
  type StaffDisplay,
} from './staff';
import { Attention } from './attention';
import { SteadyReading, type Shown } from './readout';
import {
  openMicrophone,
  PitchListener,
  TonePlayer,
  startDemo,
  type PitchFrame,
  type ToneVoice,
} from './audio';
import { TONE_MIN_SECONDS } from './tone-synth';
import { text, applyTexts } from './text';
import {
  applyTokens,
  TRACE_SECONDS,
  SIG_IDLE,
  SIG_FAINT,
  SIG_DOWN_SECONDS,
  SIG_UP_SECONDS,
  KEYS_IDLE_SECONDS,
  KEYS_FADE_SECONDS,
} from './tokens';

// TODO: put the link of the Tally feedback form here (see docs/specification.md).
const FEEDBACK_URL = 'https://tally.so/r/TODO';
const SOURCE_URL = 'https://github.com/zkerriga/pitch-please';

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}
const now = () => performance.now() / 1000;
const demo = new URLSearchParams(location.search).has('demo');
// Screenshot tests (tests/visual/): ?test opens no microphone and plays no demo tone.
// The test sends the pitch frames with window.pitchPleaseTest. Only in the dev server: the build has no hook.
const testMode = import.meta.env.DEV && new URLSearchParams(location.search).has('test');

// ---- Precision levels ----

type LevelId = 'max' | 'good' | 'ok';
interface Level {
  id: LevelId;
  cents: number;
}
const LEVELS: readonly Level[] = [
  { id: 'max', cents: 5 },
  { id: 'good', cents: 10 },
  { id: 'ok', cents: 20 },
];
const DEFAULT_LEVEL = LEVELS[1];

// ---- Settings (kept on this device only) ----

interface Settings {
  key: MajorKey;
  /** The noise filter, 0…1: from FILTER_MIN_DB to FILTER_MAX_DB. */
  filter: number;
  level: Level;
}

interface SavedSettings {
  key?: string;
  filter?: number;
  level?: string;
}

const STORAGE_KEY = 'pitch-please-settings';
const saved: SavedSettings = (() => {
  try {
    return (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as SavedSettings | null) ?? {};
  } catch {
    return {};
  }
})();

const settings: Settings = {
  key: KEYS.find((k) => k.id === saved.key) ?? DEFAULT_KEY,
  filter: typeof saved.filter === 'number' ? saved.filter : 0.5,
  level: LEVELS.find((l) => l.id === saved.level) ?? DEFAULT_LEVEL,
};

function saveSettings(): void {
  try {
    const value: SavedSettings = {
      key: settings.key.id,
      filter: settings.filter,
      level: settings.level.id,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Private mode: settings are not kept.
  }
}

// ---- Live state ----

let level = 0;
let lastFrequency: number | null = null;
let lastHeard = -Infinity;
/** The readout values: calm, with hysteresis on "in tune". */
const steady = new SteadyReading();
let trace: { time: number; frequency: number }[] = [];
/** The tapped note. `releasedAt`: when its tone starts to fade out, or null while the finger holds it. */
let reference: { step: number; releasedAt: number | null } | null = null;
let keyChosenAt = -Infinity;

// Idle, Playing, or Adjusting (see "Idleness states" in docs/design.md).
const attention = new Attention(now());
/** True after listening started without an error. The eyes show only then. */
let listening = false;

let context: AudioContext | null = null;
let listener: PitchListener | null = null;
let tone: TonePlayer | null = null;
let micTrack: MediaStreamTrack | null = null;

function onFrame(frame: PitchFrame): void {
  const t = now();
  level = frame.level;
  if (frame.frequency) {
    lastFrequency = frame.frequency;
    lastHeard = t;
    attention.sound(t);
    const reading = settings.key.reading(frame.frequency);
    if (reading) steady.push(
        t,
        { note: reading.target, cents: reading.cents, frequency: frame.frequency },
        settings.level.cents,
      );
    trace.push({ time: t, frequency: frame.frequency });
  }
}

// The noise filter and its level line use the same scale (dBFS of the RMS level).
const FILTER_MIN_DB = -60;
const FILTER_MAX_DB = -20;

function applyGate(): void {
  if (listener) listener.gate = 10 ** ((FILTER_MIN_DB + settings.filter * (FILTER_MAX_DB - FILTER_MIN_DB)) / 20);
}

// ---- Audio start ----

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
  interface Navigator {
    /** Safari 17+: Audio Session API. */
    audioSession?: { type: string };
  }
  interface Window {
    /** Only with ?test in the dev server (see testMode). */
    pitchPleaseTest?: { frame: (frame: PitchFrame) => void };
  }
}

function ensureContext(): { context: AudioContext; tone: TonePlayer } {
  if (!context || !tone) {
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    // 'balanced': a larger audio buffer than 'interactive'. On Android, the smallest buffer leaves no time
    // for a short delay on the audio thread, and a late buffer is a click. The cost is a few milliseconds.
    context = new AudioContextClass({ latencyHint: 'balanced' });
    tone = new TonePlayer(context);
  }
  if (context.state !== 'running') context.resume().catch(() => {});
  return { context, tone };
}

function setAudioSession(type: 'play-and-record' | 'playback'): void {
  // Safari: 'play-and-record' keeps the reference tone audible while the microphone is on.
  if (navigator.audioSession) {
    try {
      navigator.audioSession.type = type;
    } catch {
      // Not supported.
    }
  }
}

// All microphone errors use one pattern: red text in the readout that says what to do.
function micErrorText(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return text.micBlocked;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return text.micNotFound;
    case 'NotReadableError':
    case 'AbortError':
      return text.micBusy;
    default:
      return error instanceof Error && error.message ? error.message : String(error);
  }
}

async function start(): Promise<void> {
  const button = $<HTMLButtonElement>('start-button');
  button.disabled = true;
  showError(null);
  void keepAwake();
  let stream: MediaStream | null = null;
  let error: string | null = null;
  if (!demo && !testMode) {
    setAudioSession('play-and-record');
    try {
      stream = await openMicrophone();
    } catch (e) {
      error = micErrorText(e);
      setAudioSession('playback'); // the reference tone still works
    }
  }
  // Create the audio context after the microphone opens: on iPhone the
  // microphone can change the audio hardware settings.
  try {
    const { context } = ensureContext();
    if (!listener) {
      listener = await PitchListener.create(context, onFrame);
      applyGate();
    }
    if (demo) {
      listener.attach(startDemo(context, () => settings.key));
    } else if (stream) {
      micTrack = stream.getAudioTracks()[0] ?? null;
      micTrack?.addEventListener('ended', () => showError(text.micStopped, true));
      listener.attach(context.createMediaStreamSource(stream));
    }
  } catch (e) {
    error ??= text.audioFailed(e instanceof Error ? e.message : String(e));
  }
  showError(error);
  if (!error) {
    // Idle starts now: errors mean that the app did not start.
    listening = true;
    attention.restartIdle(now());
  }
  $('start').hidden = true;
  button.disabled = false;
}

let errorRetry = false;

function showError(text: string | null, retry = false): void {
  const el = $('error');
  if (text) listening = false;
  errorRetry = !!text && retry;
  el.hidden = !text;
  el.textContent = text ?? '';
  el.classList.toggle('action', errorRetry);
  el.setAttribute('role', errorRetry ? 'button' : 'alert');
  el.tabIndex = errorRetry ? 0 : -1;
  readoutText = null; // redraw the readout
}

// ---- Keep the screen on: you play, you do not touch the device ----

let wakeLock: WakeLockSentinel | null = null;

async function keepAwake(): Promise<void> {
  if (wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => (wakeLock = null));
  } catch {
    // Not allowed now (for example, low battery mode). Try again on the next visit.
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') {
    releaseTone();
    return;
  }
  void keepAwake();
  if (context && context.state !== 'running') context.resume().catch(() => {});
  if (micTrack && micTrack.readyState === 'ended') showError(text.micStopped, true);
});

// ---- Icons ----

const CHEVRON =
  '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5.5 7 9.5 11 5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** Precision: a target. The bigger the center, the easier the level. */
function levelIcon(id: LevelId): string {
  const ring = (r: number) => `<circle cx="12" cy="12" r="${r}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  const dot = { ok: 4.2, good: 2.6, max: 1.3 }[id];
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${ring(10)}${ring(6.2)}<circle cx="12" cy="12" r="${dot}" fill="currentColor"/></svg>`;
}

// ---- Popups: the "more" keys, the precision menu, and the info card ----

interface Popup {
  button: HTMLElement;
  panel: HTMLElement;
}
const popups: Popup[] = [];

function addPopup(button: HTMLElement, panel: HTMLElement): Popup {
  const popup = { button, panel };
  popups.push(popup);
  button.addEventListener('click', () => setOpen(popup, panel.hidden === true));
  return popup;
}

function setOpen(popup: Popup | null, open = true): void {
  for (const p of popups) {
    const show = p === popup && open;
    // An open popup is a continuous interaction: Adjusting lasts until it closes.
    if (show) attention.begin(p.panel.id, now());
    else attention.end(p.panel.id, now());
    p.panel.hidden = !show;
    p.button.setAttribute('aria-expanded', String(show));
  }
}

// A tap outside an open popup closes it.
document.addEventListener(
  'pointerdown',
  (event) => {
    const target = event.target as Node;
    for (const p of popups) {
      if (!p.panel.hidden && !p.panel.contains(target) && !p.button.contains(target)) setOpen(null);
    }
  },
  true,
);

// ---- The second row of keys ----
// It stays open while the user tries keys: taps on keys and reference tones keep it open.
// After KEYS_IDLE_SECONDS without them, the user has decided: the row fades out slowly.
// A tap on the chevron opens or closes it at once.

let keysTimer: number | undefined;

function setKeysOpen(open: boolean): void {
  const row = $('more-keys');
  clearTimeout(keysTimer);
  row.classList.remove('closing');
  row.hidden = !open;
  moreButton.setAttribute('aria-expanded', String(open));
  // The open row is a continuous interaction. It stops when the row is closed (after its fade).
  if (open) attention.begin('more-keys', now());
  else attention.end('more-keys', now());
  if (open) keysTimer = window.setTimeout(fadeKeys, KEYS_IDLE_SECONDS * 1000);
}

function fadeKeys(): void {
  $('more-keys').classList.add('closing');
  keysTimer = window.setTimeout(() => setKeysOpen(false), KEYS_FADE_SECONDS * 1000);
}

/** The user tries a key or a reference tone: the row stays open for another KEYS_IDLE_SECONDS. */
function keepKeysOpen(): void {
  if (!$('more-keys').hidden) setKeysOpen(true);
}

// ---- Controls ----

function keyName(key: MajorKey): string {
  return text.noteName(key.tonic.letter, key.tonic.accidental);
}

function keyButton(key: MajorKey): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = keyName(key);
  button.dataset.key = key.id;
  button.setAttribute('aria-label', text.keyLabel(keyName(key)));
  button.addEventListener('click', () => {
    settings.key = key;
    keyChosenAt = now();
    attention.touch(keyChosenAt);
    saveSettings();
    updateKeyButtons();
    keepKeysOpen();
  });
  return button;
}

const moreButton = document.createElement('button');

function buildControls(): void {
  const keys = $('keys');
  const moreKeys = $('more-keys');
  for (const key of MAIN_KEYS) keys.insertBefore(keyButton(key), moreKeys);
  moreButton.type = 'button';
  moreButton.className = 'more';
  moreButton.setAttribute('aria-label', text.moreKeysLabel);
  keys.insertBefore(moreButton, moreKeys);
  for (const key of MORE_KEYS) moreKeys.append(keyButton(key));
  moreButton.setAttribute('aria-expanded', 'false');
  moreButton.addEventListener('click', () => setKeysOpen(moreKeys.hidden === true));
  updateKeyButtons();

  const filter = $<HTMLInputElement>('filter');
  filter.value = String(settings.filter);
  filter.addEventListener('input', () => {
    settings.filter = Number(filter.value);
    applyGate();
    saveSettings();
    attention.touch(now());
  });
  // A drag on the filter is a continuous interaction: it stops when the finger or the mouse lets go.
  filter.addEventListener('pointerdown', () => attention.begin('filter', now()));
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => attention.end('filter', now()));
  filter.addEventListener('change', () => attention.end('filter', now()));

  // Precision: three levels above the button. A tap on a level chooses it and closes the menu.
  const menu = $('precision-menu');
  for (const l of LEVELS) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'level';
    item.dataset.level = l.id;
    item.innerHTML = `<span class="icon">${levelIcon(l.id)}</span><span class="tip">${text.levels[l.id]}<small>${text.tolerance(l.cents)}</small></span>`;
    item.addEventListener('click', () => {
      settings.level = l;
      saveSettings();
      updateLevel();
      setOpen(null);
    });
    menu.append(item);
  }
  addPopup($('precision-button'), menu);
  updateLevel();

  addPopup($('info-button'), $('info'));
  $<HTMLAnchorElement>('feedback-link').href = FEEDBACK_URL;
  $<HTMLAnchorElement>('source-link').href = SOURCE_URL;
  // 0.1.0 shows as v0.1. A patch release shows all 3 numbers.
  $('version').textContent = text.version(version.replace(/\.0$/, ''));

  $('start-button').addEventListener('click', () => void start());
  $('error').addEventListener('click', () => {
    if (errorRetry) void start();
  });
}

function updateKeyButtons(): void {
  for (const button of document.querySelectorAll<HTMLElement>('[data-key]')) {
    button.setAttribute('aria-pressed', String(button.dataset.key === settings.key.id));
  }
  const inMore = MORE_KEYS.includes(settings.key);
  moreButton.innerHTML = (inMore ? keyName(settings.key) : '') + CHEVRON;
  moreButton.setAttribute('aria-pressed', String(inMore));
}

function updateLevel(): void {
  $('precision-button').innerHTML = levelIcon(settings.level.id);
  $('precision-button').setAttribute('aria-label', text.precisionButtonLabel(text.levels[settings.level.id], settings.level.cents));
  for (const item of $('precision-menu').children) {
    item.setAttribute('aria-pressed', String((item as HTMLElement).dataset.level === settings.level.id));
  }
  readoutText = null;
}

// ---- Staff ----

const canvas = $<HTMLCanvasElement>('staff');
const ctx = canvas.getContext('2d')!;
let layout = new StaffLayout(1, 1);

function resize(): void {
  const box = $('staff-box');
  // The staff height sets the line space. On a wide screen, the column is at most COLUMN_SP line spaces wide.
  $('column').style.maxWidth = `${columnWidth(box.clientHeight)}px`;
  const width = box.clientWidth;
  const height = box.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = new StaffLayout(width, height);
}

/** The tone that a finger holds now. */
let held: { pointerId: number; voice: ToneVoice; time: number } | null = null;

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const step = Math.round(layout.stepAtY(event.clientY - rect.top));
  const clamped = Math.min(Math.max(step, TAP_LOWEST_STEP), TAP_HIGHEST_STEP);
  const note = settings.key.noteAtStep(clamped);
  if (!note) return;
  // The tone sounds while the finger holds it. The capture sends the release here, even off the staff.
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    // The pointer is already gone: pointerup comes anyway.
  }
  held = { pointerId: event.pointerId, voice: ensureContext().tone.start(note.frequency), time: now() };
  reference = { step: clamped, releasedAt: null };
  keepKeysOpen();
});

/** Stops the held tone. With `pointerId`, only if that finger holds it (another finger can start a new tone). */
function releaseTone(pointerId?: number): void {
  if (!held || (pointerId !== undefined && held.pointerId !== pointerId)) return;
  held.voice.release();
  if (reference && reference.releasedAt === null) reference.releasedAt = Math.max(now(), held.time + TONE_MIN_SECONDS);
  held = null;
  keepKeysOpen();
}

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
  canvas.addEventListener(type, (event) => releaseTone(event.pointerId));
}
window.addEventListener('blur', () => releaseTone());

// ---- Render loop ----

let readoutText: string | null = null;

// The base opacity of the key signature: down quickly when Playing starts, up slowly when Idle comes back.
let signatureBase = SIG_IDLE;
let lastRender = now();
let shownState = '';

function updateSignatureBase(t: number): void {
  const dt = Math.min(0.1, Math.max(0, t - lastRender));
  lastRender = t;
  const target = attention.playing ? SIG_FAINT : SIG_IDLE;
  const span = SIG_IDLE - SIG_FAINT;
  if (target < signatureBase) signatureBase = Math.max(target, signatureBase - (span / SIG_DOWN_SECONDS) * dt);
  else signatureBase = Math.min(target, signatureBase + (span / SIG_UP_SECONDS) * dt);
}

// The controls (keys, noise filter, precision, info) are faint while Playing, and clear while Adjusting.
function updateState(t: number): void {
  attention.update(t);
  const state = `${attention.playing}|${attention.adjusting(t)}`;
  if (state === shownState) return;
  shownState = state;
  document.body.classList.toggle('playing', attention.playing);
  document.body.classList.toggle('adjusting', attention.adjusting(t));
}

// ---- Eyes: in Idle, instead of a "Play a note" text ----

function showEyes(): void {
  const eyes = $('eyes');
  eyes.hidden = false;
  eyes.classList.remove('look');
  void eyes.getBoundingClientRect(); // restart the animation
  eyes.classList.add('look');
}

function hideEyes(): void {
  const eyes = $('eyes');
  if (eyes.hidden) return;
  eyes.hidden = true;
  eyes.classList.remove('look');
}

$('eyes').addEventListener('animationend', (event) => {
  if (event.target === event.currentTarget) hideEyes();
});

function render(): void {
  const t = now();
  const tolerance = settings.level.cents;
  updateState(t);
  updateSignatureBase(t);
  const display: StaffDisplay = {
    key: settings.key,
    tolerance,
    signature: signatureBase,
    keyPulse: keyPulseFade(t - keyChosenAt),
    current: null,
    trace: [],
    now: t,
    reference: null,
  };

  // The note, its readout and its accidental fade together after the sound stops.
  const opacity = noteFade(t - lastHeard);
  let reading: Reading | null = null;
  if (opacity > 0 && lastFrequency) {
    reading = settings.key.reading(lastFrequency);
    const shown = steady.shown;
    if (reading && shown) {
      // The position is live. The color and the chevron follow the readout.
      display.current = { position: reading.position, cents: shown.cents, inTune: shown.inTune, targetStep: reading.target.step, opacity };
    }
  } else steady.clear();

  while (trace.length && t - trace[0].time > TRACE_SECONDS) trace.shift();
  for (const point of trace) {
    const r = settings.key.reading(point.frequency);
    if (r) display.trace.push({ time: point.time, position: r.position, cents: r.cents });
  }

  // The tapped note: blue while its tone sounds, then it fades out with the tone.
  if (reference) {
    const fade = reference.releasedAt === null ? 1 : referenceFade(t - reference.releasedAt);
    if (fade > 0) display.reference = { step: reference.step, fade };
    else reference = null;
  }

  // A note replaces the eyes at once.
  if (display.current || !listening || !$('error').hidden) hideEyes();
  else if (attention.eyesDue(t)) showEyes();

  drawStaff(ctx, layout, display);
  updateReadout(reading && steady.shown, opacity, tolerance);
  updateLevelLine();
  requestAnimationFrame(render);
}

function updateReadout(shown: Shown | null, opacity: number, tolerance: number): void {
  const hasError = !$('error').hidden;
  const show = shown && !hasError ? shown : null;
  const shownKey = show ? `${show.note.id}|${show.cents}|${show.frequency.toFixed(1)}|${show.inTune}` : hasError ? 'error' : 'idle';
  if (shownKey !== readoutText) {
    readoutText = shownKey;
    $('reading').hidden = !show;
    if (show) {
      const { cents, inTune } = show;
      const status = $('status');
      status.textContent = inTune ? text.inTune : cents < 0 ? text.tooLow : text.tooHigh;
      status.style.color = tuningColor(inTune ? 0 : cents, tolerance);
      $('note').textContent = text.noteName(show.note.letter, show.note.accidental, show.note.octave);
      $('cents').textContent = text.cents(cents);
      $('hz-target').textContent = text.hertz(show.note.frequency);
      $('hz-played').textContent = text.hertz(show.frequency);
    }
  }
  if (show) $('reading').style.opacity = String(opacity);
}

// The gray line on the noise filter: the live sound level, on the scale of the thumb.
let levelShown = -1;
function updateLevelLine(): void {
  const db = 20 * Math.log10(Math.max(level, 1e-6));
  const x = Math.round(Math.min(Math.max((db - FILTER_MIN_DB) / (FILTER_MAX_DB - FILTER_MIN_DB), 0), 1) * 200) / 200;
  if (x !== levelShown) {
    levelShown = x;
    $('filter-row').style.setProperty('--level', String(x));
  }
}

// ---- Boot ----

applyTokens();
applyTexts();
buildControls();
new ResizeObserver(resize).observe($('staff-box'));
resize();
requestAnimationFrame(render);
if (demo) $('start-text').textContent = text.startDemo;
if (testMode) window.pitchPleaseTest = { frame: onFrame };
// Show the page (index.html hides it until now). The first render runs before the next paint.
document.documentElement.classList.add('ready');
