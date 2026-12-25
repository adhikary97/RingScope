import Foundation
import Capacitor
import WebKit

@objc(PdfExportPlugin)
public class PdfExportPlugin: CAPPlugin, CAPBridgedPlugin, WKNavigationDelegate {
    public let identifier = "PdfExportPlugin"
    public let jsName = "PdfExport"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "render", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "renderPng", returnType: CAPPluginReturnPromise)
    ]
    private var renderer: WKWebView?
    private var pending: (call: CAPPluginCall, filename: String)?

    private var alsPng = false
    private var breite: CGFloat = 595

    @objc func renderPng(_ call: CAPPluginCall) {
        guard let html = call.getString("html"), let filename = call.getString("filename"), !filename.isEmpty else {
            call.reject("PdfExport.renderPng braucht {html, filename}"); return
        }
        let w = CGFloat(call.getInt("width") ?? 420)
        DispatchQueue.main.async {
            if self.pending != nil { call.reject("Export läuft bereits"); return }
            self.alsPng = true; self.breite = w
            let wv = WKWebView(frame: CGRect(x: 0, y: 0, width: w, height: 600), configuration: WKWebViewConfiguration())
            wv.navigationDelegate = self
            wv.alpha = 0.01
            wv.isUserInteractionEnabled = false
            self.bridge?.viewController?.view.insertSubview(wv, at: 0)
            self.renderer = wv
            self.pending = (call, filename)
            wv.loadHTMLString(html, baseURL: nil)
        }
    }

    @objc func render(_ call: CAPPluginCall) {
        guard let html = call.getString("html"), let filename = call.getString("filename"), !filename.isEmpty else {
            call.reject("PdfExport.render braucht {html, filename}"); return
        }
        DispatchQueue.main.async {
            if self.pending != nil { call.reject("PDF-Export läuft bereits"); return }
            let wv = WKWebView(frame: CGRect(x: 0, y: 0, width: 595, height: 842), configuration: WKWebViewConfiguration())
            wv.navigationDelegate = self
            wv.alpha = 0.01
            wv.isUserInteractionEnabled = false

            self.bridge?.viewController?.view.insertSubview(wv, at: 0)
            self.renderer = wv
            self.pending = (call, filename)
            wv.loadHTMLString(html, baseURL: nil)
        }
    }

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { [weak self] in
            guard let self = self, let p = self.pending else { return }
            if self.alsPng {
                let hp = max(200, webView.scrollView.contentSize.height)
                webView.frame = CGRect(x: 0, y: 0, width: self.breite, height: hp)
                let cfg = WKSnapshotConfiguration()
                cfg.rect = CGRect(x: 0, y: 0, width: self.breite, height: hp)
                if #available(iOS 13.0, *) { cfg.afterScreenUpdates = true }
                webView.takeSnapshot(with: cfg) { image, err in
                    defer { self.alsPng = false; self.aufraeumen() }
                    guard let img = image, let data = img.pngData() else { p.call.reject("Bild fehlgeschlagen: \(err?.localizedDescription ?? "kein Bild")"); return }
                    do {
                        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                        let url = dir.appendingPathComponent(p.filename)
                        try data.write(to: url, options: .atomic)
                        p.call.resolve(["path": p.filename, "bytes": data.count, "height": Int(hp)])
                    } catch { p.call.reject("PNG schreiben fehlgeschlagen: \(error.localizedDescription)") }
                }
                return
            }
            let h = max(842, webView.scrollView.contentSize.height)
            webView.frame = CGRect(x: 0, y: 0, width: 595, height: h)
            let cfg = WKPDFConfiguration()
            cfg.rect = CGRect(x: 0, y: 0, width: 595, height: h)
            webView.createPDF(configuration: cfg) { result in
                defer { self.aufraeumen() }
                switch result {
                case .success(let data):
                    do {
                        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
                        let url = dir.appendingPathComponent(p.filename)
                        try data.write(to: url, options: .atomic)
                        p.call.resolve(["path": p.filename, "bytes": data.count, "height": Int(h)])
                    } catch {
                        p.call.reject("PDF schreiben fehlgeschlagen: \(error.localizedDescription)")
                    }
                case .failure(let err):
                    p.call.reject("PDF fehlgeschlagen: \(err.localizedDescription)")
                }
            }
        }
    }

    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        pending?.call.reject("HTML laden fehlgeschlagen: \(error.localizedDescription)"); aufraeumen()
    }
    public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        pending?.call.reject("HTML laden fehlgeschlagen: \(error.localizedDescription)"); aufraeumen()
    }
    private func aufraeumen() {
        renderer?.removeFromSuperview(); renderer = nil; pending = nil
    }
}
