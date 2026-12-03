import AVFoundation
import Accelerate
import os

struct PitchFrame {
    let frequency: Double?
    let level: Float  // RMS, 0...1
}

/// Listens to the default microphone and reports the detected pitch.
/// Not actor-isolated: the tap callback runs on an audio thread.
final class PitchListener {
    private let engine = AVAudioEngine()
    private var detector: YinPitchDetector?
    private var ring: [Float] = []
    private var pending = 0
    private let hop = 512
    private var recent: [Double] = []  // recent pitches in MIDI units, for a median filter

    /// RMS level below which the input is treated as silence.
    var gate: Float = 0.01
    /// Called on the main thread.
    var onFrame: ((PitchFrame) -> Void)?

    func start() throws {
        let input = engine.inputNode
        let format = input.inputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else {
            throw NSError(domain: "ViolinHelper", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "No microphone input found."])
        }
        detector = YinPitchDetector(sampleRate: format.sampleRate)
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
            self?.process(buffer)
        }
        engine.prepare()
        try engine.start()
    }

    private func process(_ buffer: AVAudioPCMBuffer) {
        guard let channel = buffer.floatChannelData?[0], let detector else { return }
        let count = Int(buffer.frameLength)
        ring.append(contentsOf: UnsafeBufferPointer(start: channel, count: count))
        pending += count

        let size = detector.requiredSamples
        var last: PitchFrame?
        while pending >= hop {
            pending -= hop
            let end = ring.count - pending
            guard end >= size else { continue }
            last = ring[(end - size)..<end].withUnsafeBufferPointer { analyze($0, detector) }
        }
        let keep = size + pending
        if ring.count > keep { ring.removeFirst(ring.count - keep) }

        if let last {
            DispatchQueue.main.async { [weak self] in self?.onFrame?(last) }
        }
    }

    private func analyze(_ samples: UnsafeBufferPointer<Float>, _ detector: YinPitchDetector) -> PitchFrame {
        var rms: Float = 0
        vDSP_rmsqv(samples.baseAddress!, 1, &rms, vDSP_Length(samples.count))
        guard rms >= gate, let frequency = detector.detect(samples) else {
            if rms < gate { recent.removeAll() }
            return PitchFrame(frequency: nil, level: rms)
        }
        recent.append(69 + 12 * log2(frequency / 440))
        if recent.count > 5 { recent.removeFirst() }
        let median = recent.sorted()[recent.count / 2]
        return PitchFrame(frequency: 440 * pow(2, (median - 69) / 12), level: rms)
    }
}

/// Plays a short piano-like reference tone.
final class TonePlayer {
    private let engine = AVAudioEngine()
    private let voice = Voice()

    init() {
        let sampleRate = engine.outputNode.outputFormat(forBus: 0).sampleRate
        let rate = sampleRate > 0 ? sampleRate : 48_000
        let voice = self.voice
        let node = AVAudioSourceNode { _, _, frameCount, bufferList in
            voice.render(UnsafeMutableAudioBufferListPointer(bufferList), frames: Int(frameCount), sampleRate: rate)
            return noErr
        }
        engine.attach(node)
        let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1)
        engine.connect(node, to: engine.mainMixerNode, format: format)
        engine.mainMixerNode.outputVolume = 0.6
    }

    func play(frequency: Double) {
        if !engine.isRunning { try? engine.start() }
        voice.trigger(frequency)
    }
}

private final class Voice {
    private let request = OSAllocatedUnfairLock<Double?>(initialState: nil)
    private var frequency: Double = 0
    private var time: Double = 10  // seconds since note start; large = silent
    private static let harmonics: [Double] = [1, 0.45, 0.3, 0.15, 0.1, 0.06]

    func trigger(_ frequency: Double) {
        request.withLock { $0 = frequency }
    }

    func render(_ buffers: UnsafeMutableAudioBufferListPointer, frames: Int, sampleRate: Double) {
        if let new = request.withLockIfAvailable({ state -> Double? in
            defer { state = nil }
            return state
        }) ?? nil {
            frequency = new
            time = 0
        }
        let dt = 1 / sampleRate
        for i in 0..<frames {
            var sample = 0.0
            if time < 2.5 {
                let attack = min(time / 0.008, 1)
                for (k, amp) in Self.harmonics.enumerated() {
                    let n = Double(k + 1)
                    sample += amp * exp(-time * (0.9 + n * 0.5)) * sin(2 * .pi * frequency * n * time)
                }
                sample *= attack * 0.25
                time += dt
            }
            for buffer in buffers {
                buffer.mData?.assumingMemoryBound(to: Float.self)[i] = Float(sample)
            }
        }
    }
}
