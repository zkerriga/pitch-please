import SwiftUI

/// Everything the staff needs to draw one frame.
struct StaffDisplay {
    struct Current {
        var position: Double
        var cents: Double
        var targetStep: Int
        var opacity: Double
    }
    struct TracePoint {
        var age: Double  // seconds
        var position: Double
        var cents: Double
    }
    struct Reference {
        var step: Int
        var opacity: Double
    }

    var key: MajorKey
    var current: Current?
    var trace: [TracePoint] = []
    var reference: Reference?

    static let traceDuration = 3.0
}

/// Geometry of the staff inside a given size.
struct StaffLayout {
    let size: CGSize
    static let lowestStep = 23.0   // E3
    static let highestStep = 46.0  // G6
    private static let centerStep = (lowestStep + highestStep) / 2

    /// Distance between two staff lines.
    var spacing: CGFloat { size.height / CGFloat((Self.highestStep - Self.lowestStep) / 2 + 2) }
    var left: CGFloat { spacing * 0.8 }
    var right: CGFloat { size.width - spacing * 0.8 }
    var noteX: CGFloat { left + (right - left) * 0.68 }
    var referenceX: CGFloat { noteX + spacing * 4 }

    func y(_ step: Double) -> CGFloat {
        size.height / 2 - CGFloat(step - Self.centerStep) * spacing / 2
    }

    func step(atY y: CGFloat) -> Double {
        Self.centerStep + Double((size.height / 2 - y) / (spacing / 2))
    }
}

enum Tuning {
    /// Green when in tune, through yellow, to red at 45+ cents off.
    static func color(cents: Double) -> Color {
        let t = min(max((abs(cents) - 5) / 40, 0), 1)
        return Color(hue: 0.33 * (1 - t), saturation: 0.9, brightness: 0.72 + 0.15 * t)
    }
}

enum StaffRenderer {
    static let ink = Color(white: 0.1)

    static func draw(_ context: GraphicsContext, size: CGSize, display: StaffDisplay) {
        let layout = StaffLayout(size: size)
        let sp = layout.spacing

        context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Color(red: 0.99, green: 0.98, blue: 0.95)))

        // Faint helper lines: two ledger-line positions below and above the staff.
        for step in [26, 28, 40, 42] {
            let y = layout.y(Double(step))
            var line = Path()
            line.move(to: CGPoint(x: layout.left, y: y))
            line.addLine(to: CGPoint(x: layout.right, y: y))
            context.stroke(line, with: .color(ink.opacity(0.13)),
                           style: StrokeStyle(lineWidth: max(1, sp * 0.06), dash: [sp * 0.5, sp * 0.35]))
        }

        // Staff lines.
        for step in stride(from: 30, through: 38, by: 2) {
            let y = layout.y(Double(step))
            var line = Path()
            line.move(to: CGPoint(x: layout.left, y: y))
            line.addLine(to: CGPoint(x: layout.right, y: y))
            context.stroke(line, with: .color(ink), lineWidth: max(1, sp * 0.07))
        }

        // Treble clef: the curl wraps the G line (step 32).
        let clef = Text("𝄞").font(.system(size: sp * 9)).foregroundColor(ink)
        context.draw(clef, at: CGPoint(x: layout.left + sp * 1.9, y: layout.y(32) - sp * 1.1), anchor: .center)

        // Key signature.
        for (i, symbol) in display.key.signatureSymbols.enumerated() {
            let x = layout.left + sp * 4.6 + CGFloat(i) * sp * 0.95
            let isSharp = symbol.accidental > 0
            let glyph = Text(isSharp ? "♯" : "♭").font(.system(size: sp * 2.6)).foregroundColor(ink)
            let y = layout.y(Double(symbol.step)) - (isSharp ? 0 : sp * 0.1)
            context.draw(glyph, at: CGPoint(x: x, y: y), anchor: .center)
        }

        // Pitch trace: where the note was during the last seconds.
        let pixelsPerSecond = sp * 5
        let traceStart = layout.left + sp * (5.5 + 0.95 * CGFloat(display.key.signatureSymbols.count))
        for point in display.trace {
            let x = layout.noteX - CGFloat(point.age) * pixelsPerSecond
            guard x > traceStart else { continue }
            let fade = 1 - point.age / StaffDisplay.traceDuration
            let r = sp * 0.13
            let rect = CGRect(x: x - r, y: layout.y(point.position) - r, width: 2 * r, height: 2 * r)
            context.fill(Path(ellipseIn: rect), with: .color(Tuning.color(cents: point.cents).opacity(0.55 * fade)))
        }

        // Reference tone (clicked note).
        if let reference = display.reference {
            let color = Color.blue.opacity(reference.opacity)
            drawLedgerLines(context, layout: layout, x: layout.referenceX, step: reference.step, color: color)
            drawNotehead(context, layout: layout, x: layout.referenceX, step: Double(reference.step), fill: color, stroke: nil)
        }

        guard let current = display.current else { return }

        // Target scale note: hollow notehead.
        let ghost = ink.opacity(0.35 * current.opacity)
        drawLedgerLines(context, layout: layout, x: layout.noteX, step: current.targetStep, color: ghost)
        drawNotehead(context, layout: layout, x: layout.noteX, step: Double(current.targetStep), fill: nil, stroke: ghost)

        // The note being played, at its exact pitch.
        let color = Tuning.color(cents: current.cents).opacity(current.opacity)
        drawLedgerLines(context, layout: layout, x: layout.noteX, step: Int(current.position.rounded()), color: color.opacity(0.6))
        drawNotehead(context, layout: layout, x: layout.noteX, step: current.position, fill: color, stroke: nil)

        // Arrow that shows the direction to correct.
        if abs(current.cents) > 5 {
            let y = layout.y(current.position)
            let up = current.cents < 0
            let x = layout.noteX + sp * 1.4
            let tip = CGPoint(x: x, y: y + (up ? -sp * 0.9 : sp * 0.9))
            var arrow = Path()
            arrow.move(to: CGPoint(x: x, y: y))
            arrow.addLine(to: tip)
            arrow.move(to: CGPoint(x: x - sp * 0.3, y: tip.y + (up ? sp * 0.3 : -sp * 0.3)))
            arrow.addLine(to: tip)
            arrow.addLine(to: CGPoint(x: x + sp * 0.3, y: tip.y + (up ? sp * 0.3 : -sp * 0.3)))
            context.stroke(arrow, with: .color(color), style: StrokeStyle(lineWidth: sp * 0.12, lineCap: .round, lineJoin: .round))
        }
    }

    private static func drawNotehead(_ context: GraphicsContext, layout: StaffLayout, x: CGFloat, step: Double,
                                     fill: Color?, stroke: Color?) {
        let sp = layout.spacing
        var ctx = context
        ctx.translateBy(x: x, y: layout.y(step))
        ctx.rotate(by: .degrees(-20))
        let rect = CGRect(x: -sp * 0.68, y: -sp * 0.47, width: sp * 1.36, height: sp * 0.94)
        if let fill { ctx.fill(Path(ellipseIn: rect), with: .color(fill)) }
        if let stroke { ctx.stroke(Path(ellipseIn: rect), with: .color(stroke), lineWidth: sp * 0.14) }
    }

    private static func drawLedgerLines(_ context: GraphicsContext, layout: StaffLayout, x: CGFloat, step: Int, color: Color) {
        var steps: [Int] = []
        if step <= 28 { steps = Array(stride(from: 28, through: step, by: -2)) }
        if step >= 40 { steps = Array(stride(from: 40, through: step, by: 2)) }
        let sp = layout.spacing
        for s in steps {
            var line = Path()
            line.move(to: CGPoint(x: x - sp * 1.05, y: layout.y(Double(s))))
            line.addLine(to: CGPoint(x: x + sp * 1.05, y: layout.y(Double(s))))
            context.stroke(line, with: .color(color), lineWidth: max(1, sp * 0.08))
        }
    }
}
