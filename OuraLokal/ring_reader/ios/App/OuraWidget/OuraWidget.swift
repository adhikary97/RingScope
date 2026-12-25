import WidgetKit
import SwiftUI

struct Eintrag: TimelineEntry {
    let date: Date
    let daten: WidgetDaten?
}

struct Anbieter: TimelineProvider {
    private var beispiel: WidgetDaten { WidgetDaten(datum: "Heute", tagesform: 82, schlaf: 76, aktivitaet: 64, ruhepuls: 52, hrv: 58, schritte: 6480, standMs: 0) }
    func placeholder(in context: Context) -> Eintrag { Eintrag(date: Date(), daten: beispiel) }
    func getSnapshot(in context: Context, completion: @escaping (Eintrag) -> Void) {
        completion(Eintrag(date: Date(), daten: lesen() ?? beispiel))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Eintrag>) -> Void) {
        let e = Eintrag(date: Date(), daten: lesen())
        completion(Timeline(entries: [e], policy: .after(Date().addingTimeInterval(1800))))
    }
    private func lesen() -> WidgetDaten? {
        guard let u = AppGruppe.dateiUrl(), let d = try? Data(contentsOf: u) else { return nil }
        return try? JSONDecoder().decode(WidgetDaten.self, from: d)
    }
}

struct ScoreRing: View {
    let wert: Int?
    let farbe: Color
    let titel: String
    var body: some View {
        VStack(spacing: 3) {
            ZStack {
                Circle().stroke(farbe.opacity(0.18), lineWidth: 5)
                Circle().trim(from: 0, to: CGFloat(min(100, max(0, wert ?? 0))) / 100)
                    .stroke(farbe, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                Text(wert.map(String.init) ?? "–").font(.system(size: 15, weight: .bold, design: .rounded))
            }.frame(width: 46, height: 46)
            Text(titel).font(.system(size: 9, weight: .medium)).foregroundColor(.secondary).lineLimit(1).minimumScaleFactor(0.7)
        }
    }
}

struct Kennzahl: View {
    let titel: String
    let wert: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(titel).font(.system(size: 9)).foregroundColor(.secondary)
            Text(wert ?? "–").font(.system(size: 13, weight: .semibold, design: .rounded))
        }
    }
}

struct WidgetAnsicht: View {
    let eintrag: Eintrag
    @Environment(\.widgetFamily) private var familie
    var body: some View {
        let d = eintrag.daten
        inhalt(d).padding(12).hintergrund()
    }
    @ViewBuilder private func inhalt(_ d: WidgetDaten?) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack {
                Text("Ring Reader").font(.system(size: 11, weight: .semibold))
                Spacer()
                Text(d?.datum ?? "").font(.system(size: 10)).foregroundColor(.secondary)
            }
            HStack(spacing: familie == .systemSmall ? 6 : 14) {
                ScoreRing(wert: d?.tagesform, farbe: Color(red: 0.42, green: 0.36, blue: 0.91), titel: "Tagesform")
                ScoreRing(wert: d?.schlaf, farbe: Color(red: 0.25, green: 0.55, blue: 0.95), titel: "Schlaf")
                ScoreRing(wert: d?.aktivitaet, farbe: Color(red: 0.18, green: 0.62, blue: 0.42), titel: "Aktivität")
                if familie != .systemSmall {
                    Spacer(minLength: 0)
                    VStack(alignment: .leading, spacing: 5) {
                        Kennzahl(titel: "Ruhepuls", wert: d?.ruhepuls.map { "\($0) bpm" })
                        Kennzahl(titel: "HRV", wert: d?.hrv.map { "\($0) ms" })
                        Kennzahl(titel: "Schritte", wert: d?.schritte.map { $0.formatted() })
                    }
                }
            }
            if d == nil {
                Text("Noch keine Werte – App öffnen").font(.system(size: 9)).foregroundColor(.secondary)
            }
        }
    }
}

extension View {
    @ViewBuilder func hintergrund() -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget) { Color(UIColor.systemBackground) }
        } else {
            self.background(Color(UIColor.systemBackground))
        }
    }
}

struct RingReaderWidget: Widget {
    let kind = "RingReaderWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: Anbieter()) { eintrag in WidgetAnsicht(eintrag: eintrag) }
            .configurationDisplayName("Ring Reader")
            .description("Tagesform, Schlaf und Aktivität von heute — direkt vom Ring, ohne Cloud.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct OuraWidgetBundle: WidgetBundle {
    var body: some Widget { RingReaderWidget() }
}
