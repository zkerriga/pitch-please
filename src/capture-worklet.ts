// Runs on the audio thread. Collects mono input samples and posts them to the
// main thread in chunks of `hop` samples. The output stays silent.
// Vite bundles this file on its own (see the `?worker&url` import in audio.ts).

// The AudioWorklet global scope is not in the TypeScript DOM library.
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(
  name: string,
  processor: new (options: AudioWorkletNodeOptions) => AudioWorkletProcessor,
): void;

export interface CaptureOptions {
  hop: number;
}

class CaptureProcessor extends AudioWorkletProcessor {
  private readonly hop: number;
  private buffer: Float32Array;
  private filled = 0;

  constructor(options: AudioWorkletNodeOptions) {
    super();
    this.hop = (options.processorOptions as CaptureOptions).hop;
    this.buffer = new Float32Array(this.hop);
  }

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        this.buffer[this.filled++] = channel[i];
        if (this.filled === this.hop) {
          this.port.postMessage(this.buffer, [this.buffer.buffer]);
          this.buffer = new Float32Array(this.hop);
          this.filled = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('capture', CaptureProcessor);
