import AVFoundation
import SwiftUI

@main
enum Main {
    static func main() {
        let args = CommandLine.arguments
        if args.contains("--selftest") { exit(SelfTest.run() ? 0 : 1) }
        if let i = args.firstIndex(of: "--snapshot"), i + 1 < args.count {
            MainActor.assumeIsolated { SelfTest.snapshot(to: args[i + 1]) }
            exit(0)
        }
        ViolinHelperApp.main()
    }
}

struct ViolinHelperApp: App {
    var body: some Scene {
        WindowGroup("Violin Helper") {
            ContentView()
                .frame(minWidth: 720, minHeight: 460)
        }
        .defaultSize(width: 1100, height: 680)
    }
}

@MainActor
final class AppModel: ObservableObject {
    @Published var key: MajorKey = MajorKey.all[2]  // D major
    @Published var sensitivity: Double = 0.5 { didSet { applyGate() } }
    @Published var showTrace = true
    @Published var level: Float = 0
    @Published var error: String?

    // Read by the TimelineView on every frame; no need to publish.
    private(set) var lastFrequency: Double?
    private(set) var lastHeard = Date.distantPast
    private(set) var trace: [(time: Date, frequency: Double)] = []
    private(set) var reference: (step: Int, time: Date)?

    private let listener = PitchListener()
    private let tone = TonePlayer()
    private var started = false
    private var awake: NSObjectProtocol?

    func start() async {
        guard !started else { return }
        started = true
        // Keep the display on while the app runs: you play, you do not touch the Mac.
        awake = ProcessInfo.processInfo.beginActivity(
            options: [.idleDisplaySleepDisabled, .userInitiated],
            reason: "Showing the notes you play")
        let granted: Bool
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: granted = true
        case .notDetermined: granted = await AVCaptureDevice.requestAccess(for: .audio)
        default: granted = false
        }
        guard granted else {
            error = "Microphone access is off. Turn it on in System Settings → Privacy & Security → Microphone."
            return
        }
        applyGate()
        listener.onFrame = { [weak self] frame in
            MainActor.assumeIsolated { self?.handle(frame) }
        }
        do { try listener.start() } catch { self.error = error.localizedDescription }
    }

    private func applyGate() {
        // Sensitivity 0 → -20 dBFS gate, 1 → -60 dBFS gate.
        listener.gate = Float(pow(10, -(20 + sensitivity * 40) / 20))
    }

    private func handle(_ frame: PitchFrame) {
        level = frame.level
        let now = Date()
        if let f = frame.frequency {
            lastFrequency = f
            lastHeard = now
            trace.append((now, f))
        }
        trace.removeAll { now.timeIntervalSince($0.time) > StaffDisplay.traceDuration }
    }

    func playReference(step: Int) {
        guard let note = key.note(atStep: step) else { return }
        reference = (step, Date())
        tone.play(frequency: note.frequency)
    }

    func display(at now: Date) -> (StaffDisplay, PitchReading?, Double) {
        var display = StaffDisplay(key: key)
        let age = now.timeIntervalSince(lastHeard)
        let opacity = age < 0.2 ? 1 : max(0, 1 - (age - 0.2) / 1.3)
        var reading: PitchReading?
        if opacity > 0, let f = lastFrequency, let r = key.reading(for: f) {
            reading = r
            display.current = .init(position: r.staffPosition, cents: r.cents, targetStep: r.target.staffStep, opacity: opacity)
        }
        if showTrace {
            display.trace = trace.compactMap { point in
                guard let r = key.reading(for: point.frequency) else { return nil }
                return .init(age: now.timeIntervalSince(point.time), position: r.staffPosition, cents: r.cents)
            }
        }
        if let reference {
            let age = now.timeIntervalSince(reference.time)
            if age < 2 { display.reference = .init(step: reference.step, opacity: 1 - age / 2) }
        }
        return (display, reading, opacity)
    }
}

struct ContentView: View {
    @StateObject private var model = AppModel()

    var body: some View {
        VStack(spacing: 0) {
            controls
                .padding(.horizontal, 16)
                .padding(.vertical, 10)

            TimelineView(.animation) { timeline in
                let (display, reading, opacity) = model.display(at: timeline.date)
                VStack(spacing: 0) {
                    GeometryReader { geo in
                        Canvas { context, size in
                            StaffRenderer.draw(context, size: size, display: display)
                        }
                        .contentShape(Rectangle())
                        .gesture(SpatialTapGesture().onEnded { value in
                            let step = StaffLayout(size: geo.size).step(atY: value.location.y)
                            model.playReference(step: Int(step.rounded()))
                        })
                    }
                    readout(reading, opacity: opacity)
                        .frame(height: 90)
                }
            }

            if let error = model.error {
                Text(error).foregroundStyle(.red).padding(8)
            }
        }
        .task { await model.start() }
    }

    private var controls: some View {
        HStack(spacing: 18) {
            Picker("Major scale", selection: $model.key) {
                ForEach(MajorKey.all) { Text($0.name).tag($0) }
            }
            .pickerStyle(.segmented)
            .frame(maxWidth: 380)

            Toggle("Trace", isOn: $model.showTrace)

            HStack(spacing: 6) {
                Text("Sensitivity")
                Slider(value: $model.sensitivity, in: 0...1).frame(width: 120)
            }

            LevelMeter(level: model.level).frame(width: 80, height: 8)
            Spacer()
            Text("Click the staff to hear a note").foregroundStyle(.secondary).font(.callout)
        }
    }

    @ViewBuilder
    private func readout(_ reading: PitchReading?, opacity: Double) -> some View {
        if let r = reading {
            HStack(alignment: .firstTextBaseline, spacing: 22) {
                Text(r.target.fullName)
                    .font(.system(size: 54, weight: .bold, design: .rounded))
                Text(String(format: "%+.0f¢", r.cents))
                    .font(.system(size: 40, weight: .semibold, design: .rounded).monospacedDigit())
                    .foregroundStyle(Tuning.color(cents: r.cents))
                Text(abs(r.cents) <= 5 ? "in tune" : r.cents < 0 ? "too low" : "too high")
                    .font(.title2)
                    .foregroundStyle(Tuning.color(cents: r.cents))
                Text(String(format: "%.1f Hz (target %.1f)", r.frequency, r.target.frequency))
                    .font(.title3.monospacedDigit())
                    .foregroundStyle(.secondary)
            }
            .opacity(max(opacity, 0.25))
            .frame(maxWidth: .infinity)
        } else {
            Text("Play a note…")
                .font(.system(size: 30, design: .rounded))
                .foregroundStyle(.secondary)
                .frame(maxWidth: .infinity)
        }
    }
}

struct LevelMeter: View {
    let level: Float
    var body: some View {
        GeometryReader { geo in
            let db = 20 * log10(max(Double(level), 1e-6))
            let fraction = min(max((db + 60) / 60, 0), 1)
            ZStack(alignment: .leading) {
                Capsule().fill(Color.secondary.opacity(0.25))
                Capsule().fill(Color.accentColor).frame(width: geo.size.width * fraction)
            }
        }
    }
}
