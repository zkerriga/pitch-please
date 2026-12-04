// App state, controls, and the render loop.
import './style.css';
import { KEYS, type MajorKey, type Reading } from './music';
import {
  StaffLayout,
  drawStaff,
  tuningColor,
  TRACE_SECONDS,
  LOWEST_STEP,
  HIGHEST_STEP,
  type StaffDisplay,
} from './staff';
import { openMicrophone, PitchListener, TonePlayer, startDemo, type PitchFrame } from './audio';

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}
const now = () => performance.now() / 1000;
const demo = new URLSearchParams(location.search).has('demo');

// ---- Settings (kept on this device only) ----

interface Settings {
  key: MajorKey;
  sensitivity: number;
  showTrace: boolean;
}

interface SavedSettings {
  key?: string;
  sensitivity?: number;
  showTrace?: boolean;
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
  key: KEYS.find((k) => k.name === saved.key) ?? KEYS[2], // D major
  sensitivity: typeof saved.sensitivity === 'number' ? saved.sensitivity : 0.5,
  showTrace: saved.showTrace ?? true,
};

function saveSettings(): void {
  try {
    const value: SavedSettings = {
      key: settings.key.name,
      sensitivity: settings.sensitivity,
      showTrace: settings.showTrace,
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
let trace: { time: number; frequency: number }[] = [];
let reference: { step: number; time: number } | null = null;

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
    trace.push({ time: t, frequency: frame.frequency });
  }
}

function applyGate(): void {
  // Sensitivity 0 → -20 dBFS gate, 1 → -60 dBFS gate.
  if (listener) listener.gate = 10 ** (-(20 + settings.sensitivity * 40) / 20);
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
}

function ensureContext(): { context: AudioContext; tone: TonePlayer } {
  if (!context || !tone) {
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    context = new AudioContextClass({ latencyHint: 'interactive' });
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

function micErrorText(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access is blocked. Allow the microphone for this site in your browser settings, then reload the page.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No microphone was found.';
    case 'NotReadableError':
      return 'Another app uses the microphone. Close it, then reload the page.';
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
  if (!demo) {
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
      micTrack?.addEventListener('ended', () => showStart('Listening stopped. Tap Start to continue.'));
      listener.attach(context.createMediaStreamSource(stream));
    }
  } catch (e) {
    error ??= `Audio does not work in this browser: ${e instanceof Error ? e.message : String(e)}`;
  }
  showError(error);
  $('start').hidden = true;
  button.disabled = false;
}

function showStart(text: string): void {
  $('start-text').textContent = text;
  $('start').hidden = false;
}

function showError(text: string | null): void {
  const el = $('error');
  el.hidden = !text;
  el.textContent = text ?? '';
  $('readout').classList.toggle('has-error', !!text);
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
  if (document.visibilityState !== 'visible') return;
  void keepAwake();
  if (context && context.state !== 'running') context.resume().catch(() => {});
  if (micTrack && micTrack.readyState === 'ended') showStart('Listening stopped. Tap Start to continue.');
});

// ---- Controls ----

function buildControls(): void {
  const keys = $('keys');
  for (const key of KEYS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = key.name;
    button.setAttribute('aria-label', `${key.name} major`);
    button.addEventListener('click', () => {
      settings.key = key;
      saveSettings();
      updateKeyButtons();
    });
    keys.append(button);
  }
  updateKeyButtons();

  const traceBox = $<HTMLInputElement>('trace');
  traceBox.checked = settings.showTrace;
  traceBox.addEventListener('change', () => {
    settings.showTrace = traceBox.checked;
    saveSettings();
  });

  const slider = $<HTMLInputElement>('sensitivity');
  slider.value = String(settings.sensitivity);
  slider.addEventListener('input', () => {
    settings.sensitivity = Number(slider.value);
    applyGate();
    saveSettings();
  });

  $('start-button').addEventListener('click', () => void start());
}

function updateKeyButtons(): void {
  [...$('keys').children].forEach((button, i) => {
    button.setAttribute('aria-pressed', String(KEYS[i] === settings.key));
  });
}

// ---- Staff ----

const canvas = $<HTMLCanvasElement>('staff');
const ctx = canvas.getContext('2d')!;
let layout = new StaffLayout(1, 1);

function resize(): void {
  const box = $('staff-box');
  const width = box.clientWidth;
  const height = box.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = new StaffLayout(width, height);
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  const rect = canvas.getBoundingClientRect();
  const step = Math.round(layout.stepAtY(event.clientY - rect.top));
  const clamped = Math.min(Math.max(step, LOWEST_STEP), HIGHEST_STEP);
  const note = settings.key.noteAtStep(clamped);
  if (!note) return;
  ensureContext().tone.play(note.frequency);
  reference = { step: clamped, time: now() };
});

// ---- Render loop ----

let readoutText: string | null = null;

function render(): void {
  const t = now();
  const display: StaffDisplay = { key: settings.key, current: null, trace: [], reference: null };

  const age = t - lastHeard;
  const opacity = age < 0.2 ? 1 : Math.max(0, 1 - (age - 0.2) / 1.3);
  let reading: Reading | null = null;
  if (opacity > 0 && lastFrequency) {
    reading = settings.key.reading(lastFrequency);
    if (reading) {
      display.current = { position: reading.position, cents: reading.cents, targetStep: reading.target.step, opacity };
    }
  }

  while (trace.length && t - trace[0].time > TRACE_SECONDS) trace.shift();
  if (settings.showTrace) {
    for (const point of trace) {
      const r = settings.key.reading(point.frequency);
      if (r) display.trace.push({ age: t - point.time, position: r.position, cents: r.cents });
    }
  }

  if (reference) {
    const refAge = t - reference.time;
    if (refAge < 2) display.reference = { step: reference.step, opacity: 1 - refAge / 2 };
    else reference = null;
  }

  drawStaff(ctx, layout, display);
  updateReadout(reading, opacity);
  updateMeter();
  requestAnimationFrame(render);
}

function updateReadout(reading: Reading | null, opacity: number): void {
  const el = $('readout');
  if (!reading) {
    if (readoutText !== null) {
      el.classList.add('empty');
      el.style.opacity = '1';
      readoutText = null;
    }
    return;
  }
  const cents = Math.round(reading.cents);
  const text = `${reading.target.fullName}|${cents}|${reading.frequency.toFixed(1)}`;
  if (text !== readoutText) {
    readoutText = text;
    const color = tuningColor(reading.cents);
    el.classList.remove('empty');
    $('note').textContent = reading.target.fullName;
    $('cents').textContent = `${cents >= 0 ? '+' : '−'}${Math.abs(cents)}¢`;
    $('cents').style.color = color;
    $('status').textContent = Math.abs(cents) <= 5 ? 'in tune' : cents < 0 ? 'too low' : 'too high';
    $('status').style.color = color;
    $('hz').textContent = `${reading.frequency.toFixed(1)} Hz (target ${reading.target.frequency.toFixed(1)})`;
  }
  el.style.opacity = String(Math.max(opacity, 0.25));
}

let meterWidth = -1;
function updateMeter(): void {
  const db = 20 * Math.log10(Math.max(level, 1e-6));
  const width = Math.round(Math.min(Math.max((db + 60) / 60, 0), 1) * 100);
  if (width !== meterWidth) {
    meterWidth = width;
    $('level').style.width = `${width}%`;
  }
}

// ---- Boot ----

buildControls();
$('readout').classList.add('empty');
new ResizeObserver(resize).observe($('staff-box'));
resize();
requestAnimationFrame(render);
if (demo) $('start-text').textContent = 'Demo mode: a built-in tone plays the scale instead of the microphone.';
