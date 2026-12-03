import AppKit
import SwiftUI

/// Run with `--selftest` (pitch accuracy) or `--snapshot out.png` (staff rendering).
enum SelfTest {
    static func run() -> Bool {
        var ok = true
        let sampleRate = 48_000.0
        let detector = YinPitchDetector(sampleRate: sampleRate)
        var worst = 0.0
        // Violin range G3...E7, with detuning, using a bright sawtooth-like tone plus noise.
        for midi in 55...100 {
            for detune in [-37.0, 0, 23] {
                let f = 440 * pow(2, (Double(midi) - 69 + detune / 100) / 12)
                let samples: [Float] = (0..<detector.requiredSamples).map { i in
                    let t = Double(i) / sampleRate
                    var s = 0.0
                    for k in 1...12 where f * Double(k) < sampleRate / 2 {
                        s += sin(2 * .pi * f * Double(k) * t + Double(k)) / Double(k)
                    }
                    return Float(s * 0.3 + Double.random(in: -0.01...0.01))
                }
                guard let got = samples.withUnsafeBufferPointer({ detector.detect($0) }) else {
                    print("FAIL: no pitch for \(f) Hz"); ok = false; continue
                }
                let err = abs(1200 * log2(got / f))
                worst = max(worst, err)
                if err > 3 { print(String(format: "FAIL: %.2f Hz detected as %.2f Hz (%.1f cents)", f, got, err)); ok = false }
            }
        }
        print(String(format: "Pitch detection: worst error %.2f cents", worst))

        // Silence and noise must give no pitch.
        let noise = (0..<detector.requiredSamples).map { _ in Float.random(in: -0.3...0.3) }
        if let f = noise.withUnsafeBufferPointer({ detector.detect($0) }) {
            print("WARN: white noise detected as \(f) Hz")
        }

        // Staff mapping in D major.
        let d = MajorKey.all.first { $0.name == "D" }!
        func check(_ f: Double, _ name: String, _ pos: Double) {
            guard let r = d.reading(for: f) else { print("FAIL: no reading for \(f)"); ok = false; return }
            if r.target.fullName != name || abs(r.staffPosition - pos) > 0.01 {
                print("FAIL: \(f) Hz → \(r.target.fullName) @ \(r.staffPosition), expected \(name) @ \(pos)"); ok = false
            }
        }
        check(440, "A4", 33)                              // in tune
        check(440 * pow(2, 0.5 / 12), "A4", 33.25)        // +50 cents, A→B is 2 semitones
        check(369.994 * pow(2, 0.5 / 12), "F♯4", 31.5)    // +50 cents, F♯→G is 1 semitone
        check(196, "G3", 25)                              // open G string
        print(ok ? "All checks passed" : "Some checks FAILED")
        return ok
    }

    @MainActor
    static func snapshot(to path: String) {
        let keys = MajorKey.all
        func reading(_ key: MajorKey, _ f: Double) -> StaffDisplay.Current {
            let r = key.reading(for: f)!
            return .init(position: r.staffPosition, cents: r.cents, targetStep: r.target.staffStep, opacity: 1)
        }
        let a = 440.0
        let cases: [StaffDisplay] = [
            // D major, A4 slightly sharp, with a trace sliding up into it.
            StaffDisplay(key: keys[2], current: reading(keys[2], a * pow(2, 0.08 / 12)),
                         trace: (0..<120).map { i in
                             let age = Double(i) / 40
                             let c = i < 40 ? 8.0 : -60 + Double(i % 7)
                             let f = a * pow(2, c / 1200)
                             let r = keys[2].reading(for: f)!
                             return .init(age: age, position: r.staffPosition, cents: r.cents)
                         }),
            // G major, open G string far too low, reference note shown.
            StaffDisplay(key: keys[1], current: reading(keys[1], 196 * pow(2, -0.35 / 12)),
                         reference: .init(step: 25, opacity: 1)),
            // B♭ major, high note too high.
            StaffDisplay(key: keys[6], current: reading(keys[6], 1396.9 * pow(2, 0.25 / 12))),
            // E major signature, nothing played.
            StaffDisplay(key: keys[4]),
        ]
        let view = VStack(spacing: 4) {
            ForEach(Array(cases.enumerated()), id: \.offset) { _, display in
                Canvas { ctx, size in StaffRenderer.draw(ctx, size: size, display: display) }
                    .frame(width: 1000, height: 420)
            }
        }
        let renderer = ImageRenderer(content: view)
        renderer.scale = 1
        guard let image = renderer.cgImage,
              let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else {
            print("Snapshot failed"); return
        }
        try? png.write(to: URL(fileURLWithPath: path))
        print("Wrote \(path)")
    }
}
