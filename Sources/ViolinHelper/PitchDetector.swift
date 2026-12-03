import Accelerate

/// YIN pitch detector (de Cheveigné & Kawahara, 2002).
final class YinPitchDetector {
    let sampleRate: Double
    let windowSize: Int
    let minTau: Int
    let maxTau: Int
    var threshold: Float = 0.12
    var fallbackThreshold: Float = 0.25

    private var diff: [Float]
    private var raw: [Float]
    private var scratch: [Float]

    init(sampleRate: Double, windowSize: Int = 1024, minFrequency: Double = 150, maxFrequency: Double = 3500) {
        self.sampleRate = sampleRate
        self.windowSize = windowSize
        maxTau = min(Int(sampleRate / minFrequency) + 1, windowSize)
        minTau = max(2, Int(sampleRate / maxFrequency))
        diff = .init(repeating: 0, count: maxTau + 2)
        raw = diff
        scratch = .init(repeating: 0, count: windowSize)
    }

    /// Number of samples that `detect` needs.
    var requiredSamples: Int { windowSize + maxTau + 2 }

    /// Returns the fundamental frequency in Hz, or nil when the signal is not periodic.
    func detect(_ samples: UnsafeBufferPointer<Float>) -> Double? {
        guard samples.count >= requiredSamples, let base = samples.baseAddress else { return nil }
        let n = vDSP_Length(windowSize)

        // 1. Difference function.
        scratch.withUnsafeMutableBufferPointer { s in
            for tau in 1...(maxTau + 1) {
                vDSP_vsub(base + tau, 1, base, 1, s.baseAddress!, 1, n)
                var sum: Float = 0
                vDSP_svesq(s.baseAddress!, 1, &sum, n)
                diff[tau] = sum
            }
        }

        // 2. Cumulative mean normalized difference.
        raw = diff
        diff[0] = 1
        var running: Float = 0
        for tau in 1...(maxTau + 1) {
            running += diff[tau]
            diff[tau] = running > 0 ? diff[tau] * Float(tau) / running : 1
        }

        // 3. Absolute threshold: first dip below the threshold.
        var estimate = -1
        var tau = minTau
        while tau <= maxTau {
            if diff[tau] < threshold {
                while tau + 1 <= maxTau && diff[tau + 1] < diff[tau] { tau += 1 }
                estimate = tau
                break
            }
            tau += 1
        }
        if estimate < 0 {
            // No clear dip: accept the global minimum only if it is good enough.
            var best = minTau
            for t in minTau...maxTau where diff[t] < diff[best] { best = t }
            guard diff[best] < fallbackThreshold else { return nil }
            estimate = best
        }

        // 4. Refine with parabolic interpolation. High notes have few samples per
        // period, so also refine at each multiple of the period that fits: the
        // error is divided by the multiple.
        var period = interpolatedMinimum(around: estimate)
        var m = 2
        while Int((period * Double(m)).rounded()) + 1 <= maxTau {
            var center = Int((period * Double(m)).rounded())
            if raw[center - 1] < raw[center] { center -= 1 } else if raw[center + 1] < raw[center] { center += 1 }
            guard center + 1 <= maxTau + 1 else { break }
            period = interpolatedMinimum(around: center) / Double(m)
            m += 1
        }
        return sampleRate / period
    }

    private func interpolatedMinimum(around center: Int) -> Double {
        let s0 = raw[center - 1], s1 = raw[center], s2 = raw[center + 1]
        let denom = s0 - 2 * s1 + s2
        guard abs(denom) > 1e-12 else { return Double(center) }
        let shift = Double((s0 - s2) / (2 * denom))
        return Double(center) + (abs(shift) < 1 ? shift : 0)
    }
}
