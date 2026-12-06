// Runs on the audio thread. Plays the reference tones (see tone-synth.ts).
// The main thread sends only ToneMessage: a note starts or ends at the next audio block.
// Vite bundles this file on its own (see the `?worker&url` import in audio.ts).
import { ToneSynth, type ToneMessage } from './tone-synth';

// The AudioWorklet global scope is not in the TypeScript DOM library.
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;
declare const sampleRate: number;

class ToneProcessor extends AudioWorkletProcessor {
  private readonly synth = new ToneSynth(sampleRate);

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<ToneMessage>) => this.synth.handle(event.data);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const channel = outputs[0]?.[0];
    if (channel) this.synth.render(channel);
    return true;
  }
}

registerProcessor('tone', ToneProcessor);
