import Foundation
import Capacitor
import WidgetKit

@objc(WidgetBridgePlugin)
public class WidgetBridgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetBridgePlugin"
    public let jsName = "WidgetBridge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "schreiben", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
    ]

    @objc func schreiben(_ call: CAPPluginCall) {
        guard let json = call.getString("json") else { call.reject("json fehlt"); return }
        guard let u = AppGruppe.dateiUrl() else { call.resolve(["ok": false, "grund": "keine App-Gruppe erreichbar", "gruppen": AppGruppe.kandidaten()]); return }
        do {
            try Data(json.utf8).write(to: u, options: .atomic)
            if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
            call.resolve(["ok": true, "pfad": u.path])
        } catch { call.reject("Widget-Datei: \(error.localizedDescription)") }
    }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["gruppen": AppGruppe.kandidaten(), "pfad": AppGruppe.dateiUrl()?.path ?? ""])
    }
}
