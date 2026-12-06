// An experiment: finds where the clicks of the reference tone come from. See README.md.
// It plays one steady tone in 3 audio graphs or as a WAV file, and logs the late audio buffers (underruns).
// Open it on the phone with `npm run dev:phone`: https://<computer>:5173/experiments/sound-test/
import toneWorkletUrl from '../../src/tone-worklet.ts?worker&url';
import { TONE_HARMONICS, TONE_LEVEL } from '../../src/tone-synth';

type Mode = 'osc' | 'osc-worklet' | 'synth' | 'file';

const FREQUENCY = 440;
/** A jump of the output clock larger than this may be a late buffer. Only an estimate: the clocks are not exact. */
const JUMP_SECONDS = 0.003;

const $ = (id: string) => document.getElementById(id)!;
/** The chosen option. If none is chosen, the first one. */
function checked(name: string): string {
  const input =
    document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`) ??
    document.querySelector<HTMLInputElement>(`input[name=${name}]`)!;
  input.checked = true;
  return input.value;
}

const SILENT_WORKLET = `registerProcessor('silent', class extends AudioWorkletProcessor { process() { return true; } });`;

/**
 * The steady tone as a 16-bit WAV file: the same harmonics and level as the app, with short fades.
 * It plays through the media path of the browser, or in a native app, without Web Audio.
 */
function toneWav(seconds: number, rate = 48000): Blob {
  const n = seconds * rate;
  const data = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (offset: number, value: string) =>
    [...value].forEach((c, i) => data.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  data.setUint32(4, 36 + n * 2, true);
  text(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true); // PCM
  data.setUint16(22, 1, true); // mono
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  text(36, 'data');
  data.setUint32(40, n * 2, true);
  const fade = 0.05 * rate;
  for (let i = 0; i < n; i++) {
    let x = 0;
    TONE_HARMONICS.forEach((a, k) => (x += a * Math.sin((2 * Math.PI * FREQUENCY * (k + 1) * i) / rate)));
    x *= TONE_LEVEL * Math.min(1, i / fade, (n - 1 - i) / fade);
    data.setInt16(44 + i * 2, Math.round(x * 32767), true);
  }
  return new Blob([data.buffer], { type: 'audio/wav' });
}

/** The WAV file, made at the first use: it takes a moment on a phone. */
let wav: { url: string; audio: HTMLAudioElement } | null = null;
function getWav(): { url: string; audio: HTMLAudioElement } {
  if (!wav) {
    const url = URL.createObjectURL(toneWav(30));
    const audio = new Audio(url);
    audio.loop = true;
    wav = { url, audio };
  }
  return wav;
}

// The link gets its file at the first tap. The download starts after this handler, with the new href.
$('download').addEventListener('click', () => {
  ($('download') as HTMLAnchorElement).href = getWav().url;
});

type Stats = { underrunEvents?: number; underrunDuration?: number } & Record<string, unknown>;
const playbackStats = (ctx: AudioContext) => (ctx as AudioContext & { playbackStats?: Stats }).playbackStats;

let context: AudioContext | null = null;
let timer: number | undefined;
let jumps = 0;
let maxJump = 0;
let log: string[] = [];
let began = 0;
/** Seconds since the start of the tone, for the log. */
const seconds = () => ((performance.now() - began) / 1000).toFixed(1);

async function start(): Promise<void> {
  const mode = checked('mode') as Mode;
  const latencyHint = checked('latency') as AudioContextLatencyCategory;
  began = performance.now();
  log = [`${mode}, ${latencyHint}${($('busy') as HTMLInputElement).checked ? ', busy' : ''}`];
  jumps = 0;
  maxJump = 0;
  const ctx = new AudioContext({ latencyHint });
  context = ctx;
  ctx.addEventListener('statechange', () => {
    log.push(`${seconds()} s: context ${ctx.state}`);
    show();
  });

  if (mode === 'file') {
    // No Web Audio node plays: the context only gives the clock and the stats.
    const { audio } = getWav();
    audio.currentTime = 0;
    await audio.play();
  } else if (mode === 'synth') {
    await ctx.audioWorklet.addModule(toneWorkletUrl);
    const node = new AudioWorkletNode(ctx, 'tone', {
      numberOfInputs: 0,
      outputChannelCount: [1],
    });
    node.connect(ctx.destination);
    node.port.postMessage({ type: 'on', id: 1, frequency: FREQUENCY });
  } else {
    // The same harmonics as the app, with no envelope: a steady tone.
    const real = new Float32Array(TONE_HARMONICS.length + 1);
    const imag = new Float32Array([0, ...TONE_HARMONICS]);
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(ctx.createPeriodicWave(real, imag, { disableNormalization: true }));
    osc.frequency.value = FREQUENCY;
    const gain = ctx.createGain();
    const t = ctx.currentTime + 0.05;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(TONE_LEVEL, t + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    if (mode === 'osc-worklet') {
      // As in the app: the capture worklet is in the graph and writes silence.
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([SILENT_WORKLET], { type: 'text/javascript' })));
      new AudioWorkletNode(ctx, 'silent', {
        numberOfInputs: 0,
        outputChannelCount: [1],
      }).connect(ctx.destination);
    }
  }
  await ctx.resume();

  let offset: number | null = null;
  let underruns = playbackStats(ctx)?.underrunEvents ?? 0;
  timer = window.setInterval(() => {
    // Chrome's own count of late buffers: each new one goes into the log with its time.
    const stats = playbackStats(ctx);
    if (stats?.underrunEvents !== undefined && stats.underrunEvents > underruns) {
      log.push(`${seconds()} s: UNDERRUN (${stats.underrunEvents - underruns})`);
      underruns = stats.underrunEvents;
    }
    // The estimate: the output clock and the page clock run at the same speed. A late buffer moves one against the other.
    const ts = ctx.getOutputTimestamp();
    if (ts.contextTime && ts.performanceTime) {
      const now = ts.performanceTime / 1000 - ts.contextTime;
      if (offset !== null) {
        const jump = Math.abs(now - offset);
        if (jump > JUMP_SECONDS) {
          jumps++;
          maxJump = Math.max(maxJump, jump);
          log.push(`${seconds()} s: clock jump ${(jump * 1000).toFixed(1)} ms`);
        }
      }
      offset = now;
    }
    show();
  }, 50);
  show();
}

async function stop(): Promise<void> {
  window.clearInterval(timer);
  wav?.audio.pause();
  show();
  const ctx = context;
  context = null;
  await ctx?.close();
}

let lastContext: AudioContext | null = null;

function show(): void {
  const ctx = context ?? lastContext;
  if (context) lastContext = context;
  const stats = ctx && playbackStats(ctx);
  $('underruns').textContent =
    stats?.underrunEvents !== undefined
      ? `Underruns: ${stats.underrunEvents} (${((stats.underrunDuration ?? 0) * 1000).toFixed(0)} ms)`
      : 'Underruns: this browser does not tell';
  $('jumps').textContent = `Clock jumps (estimate): ${jumps}${jumps ? `, max ${(maxJump * 1000).toFixed(1)} ms` : ''}`;
  if (!ctx) return;
  const lines = [
    `context: ${ctx.state}`,
    `sampleRate: ${ctx.sampleRate}`,
    `baseLatency: ${(ctx.baseLatency * 1000).toFixed(1)} ms`,
    `outputLatency: ${((ctx.outputLatency ?? 0) * 1000).toFixed(1)} ms`,
  ];
  if (stats)
    for (const key in stats)
      if (typeof stats[key] !== 'function') lines.push(`playbackStats.${key}: ${String(stats[key])}`);
  $('stats').textContent = [...lines, '', ...log].join('\n');
}

function showError(error: unknown): void {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  $('error').textContent = text;
  $('error').hidden = false;
}
window.addEventListener('error', (event) => showError(event.error ?? event.message));
window.addEventListener('unhandledrejection', (event) => showError(event.reason));

$('toggle').addEventListener('click', async () => {
  const button = $('toggle');
  $('error').hidden = true;
  if (context) {
    await stop();
    button.textContent = 'Start tone';
    button.classList.remove('on');
    return;
  }
  button.textContent = 'Stop tone';
  button.classList.add('on');
  try {
    await start();
  } catch (error) {
    showError(error);
    await stop();
    button.textContent = 'Start tone';
    button.classList.remove('on');
  }
});

// A busy main thread, as when the app draws the staff and finds the pitch.
function frame(): void {
  if (($('busy') as HTMLInputElement).checked) {
    const end = performance.now() + 12;
    while (performance.now() < end);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
