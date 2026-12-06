# Sound test

**Question:** On a Pixel 8a, the reference tone clicks now and then, also while one note is held. Where do the clicks come from?

**Result (December 2026):** From the Web Audio engine of Firefox for Android. Not from the app code.

- Firefox: clicks in every audio graph, also with one plain oscillator, with any latency hint, and with the microphone blocked. A random virtual piano site clicks the same way
- Firefox: the same tone as a WAV file (the media path, which buffers ahead) is clean
- Chrome: clean, in every graph
- **Decision:** accept the flaw in Firefox. The app works in Chrome, and the reference tones are a small part of the app. A WAV version of the tones for Firefox was possible (no download: the notes are made in the browser), but not worth the work

Changes in the app from this investigation. They are correct, but they did not fix the clicks:

- The tone is made on the audio thread (`src/tone-synth.ts`, `src/tone-worklet.ts`). The main thread sends only "note on" and "note off"
- The audio thread does not allocate memory: the synth reuses its voices, and the capture worklet reuses its buffers
- `latencyHint: 'balanced'`

## Run

1. `npm run dev:phone`
2. On the phone, open `https://<computer>:5173/experiments/sound-test/`
3. Choose an audio graph and a latency hint, tap **Start tone**, and listen for 30 seconds

The graphs:

1. One oscillator, no worklet
2. One oscillator and a silent worklet, as the app has the capture worklet
3. The app synth (the tone worklet)
4. The same tone as a WAV file in an `<audio>` element: no Web Audio. The link below the log downloads the file, to play it in a native app

**Busy** adds 12 ms of work on the main thread in every frame.

## Read the numbers

- **Underruns:** Chrome's own count of late audio buffers (`playbackStats`). The log shows each one with its time. Other browsers do not tell
- **Clock jumps:** only an estimate from two clocks (`getOutputTimestamp`). It also shows jumps when no buffer is late. In mode 4 it measures the Web Audio clock, not the WAV
- The error text shows in red. Firefox writes "can't access property", Chrome writes "Cannot read properties": so the error also tells the browser
