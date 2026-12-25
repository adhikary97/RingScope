import Foundation

enum AppGruppe {
    static let dateiname = "widget.json"

    static func kandidaten() -> [String] {
        var out: [String] = []
        if let p = Bundle.main.path(forResource: "embedded", ofType: "mobileprovision"),
           let d = FileManager.default.contents(atPath: p), let s = String(data: d, encoding: .isoLatin1),
           let a = s.range(of: "<?xml"), let b = s.range(of: "</plist>") {
            let xml = String(s[a.lowerBound..<b.upperBound])
            if let pl = try? PropertyListSerialization.propertyList(from: Data(xml.utf8), options: [], format: nil) as? [String: Any],
               let ent = pl["Entitlements"] as? [String: Any], let g = ent["com.apple.security.application-groups"] as? [String] {
                out.append(contentsOf: g)
            }
        }
        if var b = Bundle.main.bundleIdentifier {
            if b.hasSuffix(".widget") { b = String(b.dropLast(7)) }
            out.append("group." + b)
        }
        out.append("group.com.example.ringreader")
        var seen = Set<String>()
        return out.filter { seen.insert($0).inserted }
    }

    static func dateiUrl() -> URL? {
        for g in kandidaten() {
            if let u = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: g) {
                return u.appendingPathComponent(dateiname)
            }
        }
        return nil
    }
}

struct WidgetDaten: Codable {
    var datum: String
    var tagesform: Int?
    var schlaf: Int?
    var aktivitaet: Int?
    var ruhepuls: Int?
    var hrv: Int?
    var schritte: Int?
    var standMs: Double
}
