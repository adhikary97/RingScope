import Foundation

// Ring ticks advance only while the ring is powered. An empty battery stops
// them, so ticks recorded afterwards need a later origin than earlier ones.
struct RingClock: Equatable {
    struct Segment: Equatable {
        let first: UInt32
        let origin: TimeInterval
    }

    struct Span: Equatable {
        let ticks: ClosedRange<UInt32>
        let origin: TimeInterval
    }

    // The newest event is normally a few minutes old at the end of a sync.
    static let tolerance: TimeInterval = 900
    let segments: [Segment]

    init?(_ segments: [Segment]) {
        guard !segments.isEmpty else { return nil }
        self.segments = segments.sorted { $0.first < $1.first }
    }

    var spans: [Span] {
        segments.indices.map { i in
            let last = i + 1 < segments.count ? segments[i+1].first - 1 : UInt32.max
            return Span(ticks: segments[i].first...last, origin: segments[i].origin)
        }
    }

    func origin(at tick: UInt32) -> TimeInterval {
        (segments.last { $0.first <= tick } ?? segments[0]).origin
    }

    func date(at tick: UInt32) -> Date {
        Date(timeIntervalSince1970: origin(at: tick) + Double(tick)/10)
    }

    // Whole ticks with an estimated time in [start, end), oldest first.
    func ticks(in interval: DateInterval) -> [ClosedRange<UInt32>] {
        spans.compactMap { span in
            let from = ceil((interval.start.timeIntervalSince1970 - span.origin) * 10)
            let until = ceil((interval.end.timeIntervalSince1970 - span.origin) * 10) - 1
            let first = max(from, Double(span.ticks.lowerBound))
            let last = min(until, Double(span.ticks.upperBound))
            guard first <= last else { return nil }
            return UInt32(first)...UInt32(last)
        }
    }
}

extension SensorRecord {
    // State-change text following a one-byte state code.
    static let hibernation = "68696265726e617465"
    var stopsClock: Bool { type == 0x45 && payloadHex.dropFirst(2) == Self.hibernation }
}
