// Runs on the audio thread. Collects mono input samples and posts them to the
// main thread in chunks of `hop` samples. The main thread sends each chunk back for reuse.
// The output stays silent.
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
  /** Chunks that the main thread sent back. They are reused: the audio thread must not allocate memory,
      because a garbage collection there makes the audio late, and late audio is a click. */
  private readonly free: Float32Array[] = [];

  constructor(options: AudioWorkletNodeOptions) {
    super();
    this.hop = (options.processorOptions as CaptureOptions).hop;
    this.buffer = new Float32Array(this.hop);
    this.port.onmessage = (event: MessageEvent<Float32Array>) => this.free.push(event.data);
  }

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        this.buffer[this.filled++] = channel[i];
        if (this.filled === this.hop) {
          this.port.postMessage(this.buffer, [this.buffer.buffer]);
          this.buffer = this.free.pop() ?? new Float32Array(this.hop); // new only until the pool is full
          this.filled = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('capture', CaptureProcessor);
