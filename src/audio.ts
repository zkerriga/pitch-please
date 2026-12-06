// Microphone capture, pitch listening, and the reference tone.
import captureWorkletUrl from './capture-worklet.ts?worker&url';
import toneWorkletUrl from './tone-worklet.ts?worker&url';
import type { ToneMessage } from './tone-synth';
import type { CaptureOptions } from './capture-worklet';
import { YinPitchDetector } from './yin';
import { frequencyToMidi, midiToFrequency, type MajorKey } from './music';

export interface PitchFrame {
  /** Detected pitch in Hz, or null for silence or noise. */
  frequency: number | null;
  /** RMS level of the analysis window. */
  level: number;
}

// Browsers tune the microphone for speech by default: echo cancellation, noise
// suppression and automatic gain. These filters treat a sustained violin tone
// as noise or echo and damage it, so turn all of them off.
const MIC_CONSTRAINTS: MediaTrackConstraints & { voiceIsolation?: boolean } = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  voiceIsolation: false, // newer Chrome; other browsers ignore unknown constraints
  channelCount: { ideal: 1 },
};

/** Opens the microphone without voice processing. */
export async function openMicrophone(): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new Error('The microphone needs a secure page. Open the app over HTTPS or on localhost.');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot use the microphone.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: MIC_CONSTRAINTS, video: false });
  const [track] = stream.getAudioTracks();
  // Some browsers ignore the constraints when they open the device. Ask again on the live track.
  const s = track.getSettings?.() ?? {};
  if (s.echoCancellation || s.noiseSuppression || s.autoGainControl) {
    try {
      await track.applyConstraints(MIC_CONSTRAINTS);
    } catch {
      // Keep the track as it is.
    }
  }
  console.info('Microphone settings:', track.getSettings?.());
  return stream;
}

/** Receives audio, finds the pitch every `hop` samples, and calls `onFrame`. */
export class PitchListener {
  /** RMS level below which the input is treated as silence. */
  gate = 0.01;

  private readonly detector: YinPitchDetector;
  private readonly ring: Float32Array;
  private readonly node: AudioWorkletNode;
  private filled = 0;
  private recent: number[] = []; // recent pitches in MIDI units, for a median filter
  private source: AudioNode | null = null;

  static async create(context: AudioContext, onFrame: (frame: PitchFrame) => void): Promise<PitchListener> {
    await context.audioWorklet.addModule(captureWorkletUrl);
    return new PitchListener(context, onFrame);
  }

  private constructor(
    context: AudioContext,
    private readonly onFrame: (frame: PitchFrame) => void,
    hop = 512,
  ) {
    this.detector = new YinPitchDetector(context.sampleRate);
    this.ring = new Float32Array(this.detector.requiredSamples);
    this.node = new AudioWorkletNode(context, 'capture', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit', // the browser mixes stereo input down to mono
      processorOptions: { hop } satisfies CaptureOptions,
    });
    this.node.port.onmessage = (event: MessageEvent<Float32Array>) => this.process(event.data);
    // The node writes only silence. The connection keeps it running in every browser.
    this.node.connect(context.destination);
  }

  /** Listens to a new source node (the microphone, or the demo tone). */
  attach(source: AudioNode): void {
    this.source?.disconnect(this.node);
    this.source = source;
    source.connect(this.node);
    this.filled = 0;
    this.recent = [];
  }

  private process(chunk: Float32Array): void {
    const ring = this.ring;
    ring.copyWithin(0, chunk.length);
    ring.set(chunk, ring.length - chunk.length);
    this.filled = Math.min(this.filled + chunk.length, ring.length);
    this.node.port.postMessage(chunk, [chunk.buffer]); // back to the worklet, for reuse
    if (this.filled < ring.length) return;

    let sum = 0;
    for (let i = 0; i < ring.length; i++) sum += ring[i] * ring[i];
    const level = Math.sqrt(sum / ring.length);

    let frequency: number | null = null;
    if (level < this.gate) {
      this.recent = [];
    } else {
      const f = this.detector.detect(ring);
      if (f) {
        this.recent.push(frequencyToMidi(f));
        if (this.recent.length > 5) this.recent.shift();
        const median = [...this.recent].sort((a, b) => a - b)[this.recent.length >> 1];
        frequency = midiToFrequency(median);
      }
    }
    this.onFrame({ frequency, level });
  }
}

/** One reference tone. It sounds until `release`. */
export interface ToneVoice {
  /** Fades the tone out, but not before TONE_MIN_SECONDS after its start. */
  release(): void;
}

/**
 * Plays the reference tones. The sound is made on the audio thread (tone-worklet.ts):
 * this class only sends "note on" and "note off" messages, so the timing of the main thread cannot make a click.
 */
export class TonePlayer {
  private node: AudioWorkletNode | null = null;
  private queue: ToneMessage[] = [];
  private nextId = 1;

  constructor(context: AudioContext) {
    context.audioWorklet
      .addModule(toneWorkletUrl)
      .then(() => {
        const node = new AudioWorkletNode(context, 'tone', { numberOfInputs: 0, outputChannelCount: [1] });
        node.connect(context.destination);
        for (const message of this.queue) node.port.postMessage(message);
        this.queue = [];
        this.node = node;
      })
      .catch((error: unknown) => console.error('The reference tones do not work:', error));
  }

  private send(message: ToneMessage): void {
    if (this.node) this.node.port.postMessage(message);
    else this.queue.push(message);
  }

  /** Starts a tone. A new tone fades the previous one out. */
  start(frequency: number): ToneVoice {
    const id = this.nextId++;
    this.send({ type: 'on', id, frequency });
    return { release: () => this.send({ type: 'off', id }) };
  }
}

/**
 * Demo input (open the page with ?demo): a violin-like tone that walks the scale
 * and slides into each note. Use it to test the app without a microphone.
 * The tone goes only to the listener, not to the speakers.
 */
export function startDemo(context: AudioContext, getKey: () => MajorKey): AudioNode {
  const osc = context.createOscillator();
  osc.type = 'sawtooth';
  const vibrato = context.createOscillator();
  vibrato.frequency.value = 5.5;
  const depth = context.createGain();
  depth.gain.value = 8; // cents
  vibrato.connect(depth).connect(osc.detune);
  const filter = context.createBiquadFilter();
  filter.frequency.value = 3000;
  const amp = context.createGain();
  amp.gain.value = 0;
  osc.connect(filter).connect(amp);
  osc.start();
  vibrato.start();

  const steps = [25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41];
  const sequence = [...steps, ...steps.slice(1, -1).reverse()];
  let i = 0;
  const next = () => {
    const t = context.currentTime;
    const note = getKey().noteAtStep(sequence[i++ % sequence.length]);
    if (!note) return;
    const start = (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 40);
    osc.frequency.setValueAtTime(note.frequency, t);
    osc.detune.cancelScheduledValues(t);
    osc.detune.setValueAtTime(start, t);
    osc.detune.linearRampToValueAtTime((Math.random() * 2 - 1) * 4, t + 0.7);
    amp.gain.cancelScheduledValues(t);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(0.3, t + 0.05);
    amp.gain.setValueAtTime(0.3, t + 1.25);
    amp.gain.linearRampToValueAtTime(0, t + 1.35);
  };
  next();
  setInterval(next, 1500);
  return amp;
}
