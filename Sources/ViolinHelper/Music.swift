import Foundation

enum Letter: Int, CaseIterable {
    case C = 0, D, E, F, G, A, B
    var semitone: Int { [0, 2, 4, 5, 7, 9, 11][rawValue] }
    var name: String { ["C", "D", "E", "F", "G", "A", "B"][rawValue] }
}

struct Note: Hashable {
    let letter: Letter
    let accidental: Int  // -1 flat, 0 natural, +1 sharp
    let octave: Int

    var midi: Int { 12 * (octave + 1) + letter.semitone + accidental }
    /// Diatonic staff step. E4 (bottom line of the treble staff) = 30.
    var staffStep: Int { octave * 7 + letter.rawValue }
    var frequency: Double { 440 * pow(2, Double(midi - 69) / 12) }
    var name: String { letter.name + Note.symbol(accidental) }
    var fullName: String { "\(name)\(octave)" }

    static func symbol(_ accidental: Int) -> String {
        accidental > 0 ? "♯" : accidental < 0 ? "♭" : ""
    }
}

struct MajorKey: Identifiable, Hashable {
    let name: String
    let signature: Int  // > 0 sharps, < 0 flats

    var id: String { name }

    static let all: [MajorKey] = [
        MajorKey(name: "C", signature: 0),
        MajorKey(name: "G", signature: 1),
        MajorKey(name: "D", signature: 2),
        MajorKey(name: "A", signature: 3),
        MajorKey(name: "E", signature: 4),
        MajorKey(name: "F", signature: -1),
        MajorKey(name: "B♭", signature: -2),
    ]

    private static let sharpOrder: [Letter] = [.F, .C, .G, .D, .A, .E, .B]
    private static let flatOrder: [Letter] = [.B, .E, .A, .D, .G, .C, .F]
    // Treble clef staff steps of the key-signature symbols.
    private static let sharpSteps = [38, 35, 39, 36, 33, 37, 34]
    private static let flatSteps = [34, 37, 33, 36, 32, 35, 31]

    func accidental(for letter: Letter) -> Int {
        if signature > 0 { return Self.sharpOrder.prefix(signature).contains(letter) ? 1 : 0 }
        if signature < 0 { return Self.flatOrder.prefix(-signature).contains(letter) ? -1 : 0 }
        return 0
    }

    var signatureSymbols: [(step: Int, accidental: Int)] {
        if signature > 0 { return Self.sharpSteps.prefix(signature).map { ($0, 1) } }
        if signature < 0 { return Self.flatSteps.prefix(-signature).map { ($0, -1) } }
        return []
    }

    /// All notes of the scale from octave 1 to 8, low to high.
    var notes: [Note] {
        (1...8).flatMap { octave in
            Letter.allCases.map { Note(letter: $0, accidental: accidental(for: $0), octave: octave) }
        }
    }

    func note(atStep step: Int) -> Note? {
        notes.first { $0.staffStep == step }
    }

    /// Maps a frequency to the nearest scale note and a continuous staff position.
    func reading(for frequency: Double) -> PitchReading? {
        guard frequency > 20 else { return nil }
        let notes = self.notes
        let m = 69 + 12 * log2(frequency / 440)
        var index = 0
        for (i, note) in notes.enumerated() where abs(Double(note.midi) - m) < abs(Double(notes[index].midi) - m) {
            index = i
        }
        let target = notes[index]
        let delta = m - Double(target.midi)  // semitones
        // Adjacent scale notes are exactly one staff step apart, so the position
        // moves linearly in Hz-log space between them.
        var position = Double(target.staffStep)
        if delta >= 0, index + 1 < notes.count {
            position += delta / Double(notes[index + 1].midi - target.midi)
        } else if delta < 0, index > 0 {
            position += delta / Double(target.midi - notes[index - 1].midi)
        } else {
            position += delta / 2
        }
        return PitchReading(frequency: frequency, target: target, cents: delta * 100, staffPosition: position)
    }
}

struct PitchReading {
    let frequency: Double
    let target: Note
    let cents: Double
    let staffPosition: Double
}
