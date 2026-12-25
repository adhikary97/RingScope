import Foundation
import Capacitor
import UIKit
import UniformTypeIdentifiers

@objc(OrdnerSicherungPlugin)
public class OrdnerSicherungPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "OrdnerSicherungPlugin"
    public let jsName = "OrdnerSicherung"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ordnerWaehlen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "schreiben", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "vergessen", returnType: CAPPluginReturnPromise),
    ]
    private static let bookmarkKey = "oura_sicherung_bookmark"
    private static let letzteKey = "oura_sicherung_letzte"
    private var offenerCall: CAPPluginCall?

    private func ordnerUrl() -> URL? {
        guard let data = UserDefaults.standard.data(forKey: Self.bookmarkKey) else { return nil }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale) else { return nil }
        if stale {
            let ok = url.startAccessingSecurityScopedResource()
            if let neu = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) {
                UserDefaults.standard.set(neu, forKey: Self.bookmarkKey)
            }
            if ok { url.stopAccessingSecurityScopedResource() }
        }
        return url
    }

    @objc func ordnerWaehlen(_ call: CAPPluginCall) {
        call.keepAlive = true
        offenerCall = call
        DispatchQueue.main.async {
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder])
            picker.delegate = self
            picker.allowsMultipleSelection = false
            picker.shouldShowFileExtensions = true
            guard let vc = self.bridge?.viewController else { call.reject("Keine Ansicht"); self.offenerCall = nil; return }
            vc.present(picker, animated: true)
        }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let call = offenerCall else { return }
        offenerCall = nil
        guard let url = urls.first else { call.resolve(["abgebrochen": true]); return }
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        do {
            let bm = try url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil)
            UserDefaults.standard.set(bm, forKey: Self.bookmarkKey)
            call.resolve(["gewaehlt": true, "ordner": url.lastPathComponent, "pfad": url.path])
        } catch {
            call.reject("Ordner-Lesezeichen: \(error.localizedDescription)")
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        offenerCall?.resolve(["abgebrochen": true])
        offenerCall = nil
    }

    @objc func status(_ call: CAPPluginCall) {
        let url = ordnerUrl()
        var out: [String: Any] = ["gewaehlt": url != nil]
        if let url = url {
            out["ordner"] = url.lastPathComponent
            out["pfad"] = url.path
            let ok = url.startAccessingSecurityScopedResource()
            out["erreichbar"] = FileManager.default.fileExists(atPath: url.path)
            if ok { url.stopAccessingSecurityScopedResource() }
        }
        if let l = UserDefaults.standard.dictionary(forKey: Self.letzteKey) { out["letzte"] = l }
        call.resolve(out)
    }

    @objc func schreiben(_ call: CAPPluginCall) {
        guard let url = ordnerUrl() else { call.reject("Kein Ordner gewählt"); return }
        guard let dateien = call.getArray("dateien") as? [[String: Any]] else { call.reject("dateien fehlen"); return }
        let behaltenStd = max(1, call.getInt("behalten") ?? 3)
        DispatchQueue.global(qos: .utility).async {
            let ok = url.startAccessingSecurityScopedResource()
            defer { if ok { url.stopAccessingSecurityScopedResource() } }
            let fm = FileManager.default
            var geschrieben: [String] = [], fehler: [String] = []
            var geloescht = 0, bytes = 0
            for d in dateien {
                guard let name = d["name"] as? String, !name.contains("/") else { continue }
                let ziel = url.appendingPathComponent(name)
                var koordErr: NSError?
                NSFileCoordinator().coordinate(writingItemAt: ziel, options: .forReplacing, error: &koordErr) { z in
                    do {
                        if let text = d["text"] as? String {
                            try Data(text.utf8).write(to: z, options: .atomic)
                            bytes += text.utf8.count
                        } else if let q = d["quelle"] as? String {
                            let src = q.hasPrefix("file://") ? (URL(string: q) ?? URL(fileURLWithPath: q)) : URL(fileURLWithPath: q)
                            if fm.fileExists(atPath: z.path) { try fm.removeItem(at: z) }
                            try fm.copyItem(at: src, to: z)
                            bytes += (try? fm.attributesOfItem(atPath: z.path)[.size] as? Int) ?? 0
                        } else { return }
                        geschrieben.append(name)
                    } catch { fehler.append("\(name): \(error.localizedDescription)") }
                }
                if let e = koordErr { fehler.append("\(name): \(e.localizedDescription)") }

                let behalten = max(1, (d["behalten"] as? Int) ?? behaltenStd)
                if let praefix = d["praefix"] as? String, !praefix.isEmpty,
                   let inhalt = try? fm.contentsOfDirectory(at: url, includingPropertiesForKeys: [.contentModificationDateKey], options: [.skipsHiddenFiles]) {
                    let alt = inhalt.filter { $0.lastPathComponent.hasPrefix(praefix) }.sorted { a, b in
                        let da = (try? a.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                        let db = (try? b.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                        return da > db
                    }
                    for u in alt.dropFirst(behalten) { if (try? fm.removeItem(at: u)) != nil { geloescht += 1 } }
                }
            }
            let letzte: [String: Any] = ["zeitMs": Int(Date().timeIntervalSince1970 * 1000), "dateien": geschrieben, "bytes": bytes, "fehler": fehler]
            UserDefaults.standard.set(letzte, forKey: Self.letzteKey)
            call.resolve(["geschrieben": geschrieben, "geloescht": geloescht, "bytes": bytes, "fehler": fehler, "ordner": url.lastPathComponent])
        }
    }

    @objc func vergessen(_ call: CAPPluginCall) {
        UserDefaults.standard.removeObject(forKey: Self.bookmarkKey)
        UserDefaults.standard.removeObject(forKey: Self.letzteKey)
        call.resolve(["ok": true])
    }
}
