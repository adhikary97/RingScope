import UIKit
import Capacitor
import os
import MetricKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {

        NativWache.shared.start()

        MemWache.shared.start()

        MetricSammler.shared.start()
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {

    }

    func applicationDidEnterBackground(_ application: UIApplication) {

    }

    func applicationWillEnterForeground(_ application: UIApplication) {

    }

    func applicationDidBecomeActive(_ application: UIApplication) {

    }

    func applicationWillTerminate(_ application: UIApplication) {

    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {

        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {

        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

final class MemWache {
    static let shared = MemWache()
    private let queue = DispatchQueue(label: "com.example.ringreader.memwache", qos: .utility)
    private var timer: DispatchSourceTimer?
    private var verlauf: [[Double]] = []
    private var peakMB: Double = 0
    private var warnungen: [[Double]] = []
    private let appStartedAt = Date()
    private let iso = ISO8601DateFormatter()
    private var pausiert = false
    private var docs: URL? { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first }

    func start() {
        guard let docs = docs else { return }

        let last = docs.appendingPathComponent("oura_mem_last.json")
        let prev = docs.appendingPathComponent("oura_mem_prev.json")
        if FileManager.default.fileExists(atPath: last.path) {
            try? FileManager.default.removeItem(at: prev)
            try? FileManager.default.moveItem(at: last, to: prev)
        }
        NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification,
                                               object: nil, queue: nil) { [weak self] _ in
            guard let self = self else { return }
            self.queue.async {
                self.warnungen.append([Date().timeIntervalSince1970, MemWache.footprintMB()])
                if self.warnungen.count > 50 { self.warnungen.removeFirst(self.warnungen.count - 50) }
                self.schreibe()
            }
        }
        let t = DispatchSource.makeTimerSource(queue: queue)
        t.schedule(deadline: .now() + 1, repeating: 2.0, leeway: .milliseconds(300))
        t.setEventHandler { [weak self] in self?.tick() }
        t.resume()
        timer = t

        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification,
                                               object: nil, queue: nil) { [weak self] _ in
            guard let self = self else { return }
            self.queue.async { if !self.pausiert { self.tick(); self.timer?.suspend(); self.pausiert = true } }
        }
        NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification,
                                               object: nil, queue: nil) { [weak self] _ in
            guard let self = self else { return }
            self.queue.async { if self.pausiert { self.timer?.resume(); self.pausiert = false } }
        }
    }

    private func tick() {
        let fp = MemWache.footprintMB(), av = MemWache.availableMB()
        if fp > peakMB { peakMB = fp }
        verlauf.append([Date().timeIntervalSince1970, fp, av])
        if verlauf.count > 60 { verlauf.removeFirst(verlauf.count - 60) }
        schreibe()
    }

    static func footprintMB() -> Double {
        var info = task_vm_info_data_t()
        var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let kr = withUnsafeMutablePointer(to: &info) {
            $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
                task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
            }
        }
        return kr == KERN_SUCCESS ? Double(info.phys_footprint) / 1048576.0 : -1
    }

    static func availableMB() -> Double {
        return Double(os_proc_available_memory()) / 1048576.0
    }

    private func schreibe() {
        guard let docs = docs else { return }
        let obj: [String: Any] = [
            "appStartedAt": iso.string(from: appStartedAt),
            "at": iso.string(from: Date()),
            "physMB": Double(ProcessInfo.processInfo.physicalMemory) / 1048576.0,
            "footprintMB": verlauf.last?[1] ?? -1,
            "availableMB": verlauf.last?[2] ?? -1,
            "peakMB": peakMB,
            "warnungen": warnungen,
            "verlauf": verlauf,
            "thermal": ProcessInfo.processInfo.thermalState.rawValue,
            "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: obj) else { return }
        let url = docs.appendingPathComponent("oura_mem_last.json")
        try? data.write(to: url, options: .atomic)
    }
}

private var nativSignalPfad: UnsafeMutablePointer<CChar>? = nil
private var nativExceptionPfad: UnsafeMutablePointer<CChar>? = nil

private let nativStufeC: UnsafeMutablePointer<CChar> = {
    let p = UnsafeMutablePointer<CChar>.allocate(capacity: 256)
    p.initialize(repeating: 0, count: 256)
    return p
}()

@inline(__always) private func nativSchreibe(_ fd: Int32, _ s: StaticString) {
    s.withUTF8Buffer { buf in _ = write(fd, buf.baseAddress, buf.count) }
}

private func nativSchreibeZahl(_ fd: Int32, _ wert: UInt, hex: Bool) {
    withUnsafeTemporaryAllocation(of: UInt8.self, capacity: 24) { buf in
        var n = wert
        var i = 23
        let basis: UInt = hex ? 16 : 10
        if n == 0 { buf[i] = 48; i -= 1 }
        while n > 0 && i >= 0 {
            let d = n % basis
            buf[i] = UInt8(d < 10 ? 48 + d : 87 + d)
            n /= basis
            i -= 1
        }
        _ = write(fd, buf.baseAddress! + (i + 1), 23 - i)
    }
}

private let nativSignalHandler: @convention(c) (Int32, UnsafeMutablePointer<siginfo_t>?, UnsafeMutableRawPointer?) -> Void = { sig, info, _ in
    if let pfad = nativSignalPfad {
        let fd = open(pfad, O_WRONLY | O_CREAT | O_TRUNC, 0o644)
        if fd >= 0 {
            nativSchreibe(fd, "signal="); nativSchreibeZahl(fd, UInt(sig), hex: false)
            nativSchreibe(fd, " code="); nativSchreibeZahl(fd, UInt(bitPattern: Int(info?.pointee.si_code ?? 0)), hex: false)
            nativSchreibe(fd, " addr=0x"); nativSchreibeZahl(fd, UInt(bitPattern: info?.pointee.si_addr), hex: true)
            nativSchreibe(fd, " pid="); nativSchreibeZahl(fd, UInt(getpid()), hex: false)
            nativSchreibe(fd, "\nstufe="); _ = write(fd, nativStufeC, strlen(nativStufeC))
            nativSchreibe(fd, "\nrueckverfolgung:\n")
            withUnsafeTemporaryAllocation(of: UnsafeMutableRawPointer?.self, capacity: 64) { frames in
                let n = backtrace(frames.baseAddress, 64)
                backtrace_symbols_fd(frames.baseAddress, n, fd)
            }
            close(fd)
        }
    }

    signal(sig, SIG_DFL)
    raise(sig)
}

private let nativExceptionHandler: @convention(c) (NSException) -> Void = { ex in
    guard let pfadC = nativExceptionPfad else { return }
    let text = "name=\(ex.name.rawValue)\ngrund=\(ex.reason ?? "")\nstufe=\(String(cString: nativStufeC))\nrueckverfolgung:\n"
        + ex.callStackSymbols.joined(separator: "\n")
    try? text.write(toFile: String(cString: pfadC), atomically: true, encoding: .utf8)
}

final class NativWache {
    static let shared = NativWache()
    static let MARKER = "oura_nativ_phase.json"
    static let SIGNAL = "oura_nativ_signal.txt"
    static let EXCEPTION = "oura_nativ_exception.txt"
    static let ABSTURZ = "oura_nativ_absturz.json"
    private let queue = DispatchQueue(label: "com.example.ringreader.nativwache", qos: .userInitiated)
    private var timer: DispatchSourceTimer?
    private var aktiv: [String: Any]? = nil
    private var proben: [[Double]] = []
    private let iso = ISO8601DateFormatter()
    private var docs: URL? { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first }

    func start() {
        guard let docs = docs else { return }
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        sichereHinterlassenes(docs)
        nativSignalPfad = strdup(docs.appendingPathComponent(NativWache.SIGNAL).path)
        nativExceptionPfad = strdup(docs.appendingPathComponent(NativWache.EXCEPTION).path)
        installiereSignalFallen()
        NSSetUncaughtExceptionHandler(nativExceptionHandler)
    }

    func stufe(_ name: String, modell: String, einheiten: String, formen: [String: [Int]] = [:]) {
        "\(name) \(modell) [\(einheiten)]".withCString { _ = strlcpy(nativStufeC, $0, 256) }
        queue.sync {
            var m: [String: Any] = [
                "stufe": name, "modell": modell, "einheiten": einheiten, "formen": formen,
                "seit": iso.string(from: Date()), "pid": Int(getpid()),
                "footprintMB": MemWache.footprintMB(), "availableMB": MemWache.availableMB(),
            ]
            if aktiv == nil { proben = []; starteProben() }
            m["proben"] = proben
            aktiv = m
            schreibeMarker()
        }
    }

    func fertig() {
        "".withCString { _ = strlcpy(nativStufeC, $0, 256) }
        queue.sync {
            aktiv = nil
            timer?.cancel(); timer = nil
            if let docs = docs { try? FileManager.default.removeItem(at: docs.appendingPathComponent(NativWache.MARKER)) }
        }
    }

    private func starteProben() {
        let t = DispatchSource.makeTimerSource(queue: queue)
        t.schedule(deadline: .now() + 0.1, repeating: 0.1, leeway: .milliseconds(20))
        t.setEventHandler { [weak self] in self?.probe() }
        t.resume()
        timer = t
    }

    private func probe() {
        guard aktiv != nil else { return }
        proben.append([Date().timeIntervalSince1970, MemWache.footprintMB(), MemWache.availableMB()])
        if proben.count > 30 { proben.removeFirst(proben.count - 30) }
        aktiv?["proben"] = proben
        schreibeMarker()
    }

    private func schreibeMarker() {
        guard let docs = docs, let m = aktiv, let d = try? JSONSerialization.data(withJSONObject: m) else { return }
        try? d.write(to: docs.appendingPathComponent(NativWache.MARKER), options: .atomic)
    }

    private func sichereHinterlassenes(_ docs: URL) {
        let fm = FileManager.default
        var neu: [[String: Any]] = []
        let jetzt = iso.string(from: Date())
        let marker = docs.appendingPathComponent(NativWache.MARKER)
        if let d = try? Data(contentsOf: marker), let m = try? JSONSerialization.jsonObject(with: d) as? [String: Any] {
            neu.append(["art": "stufe-hinterlassen", "gefunden": jetzt, "marker": m])
        }
        try? fm.removeItem(at: marker)
        for (name, art) in [(NativWache.SIGNAL, "signal"), (NativWache.EXCEPTION, "exception")] {
            let url = docs.appendingPathComponent(name)
            if let t = try? String(contentsOf: url, encoding: .utf8) {
                neu.append(["art": art, "gefunden": jetzt, "text": String(t.prefix(16000))])
            }
            try? fm.removeItem(at: url)
        }
        guard !neu.isEmpty else { return }
        let liste = docs.appendingPathComponent(NativWache.ABSTURZ)
        var alle: [[String: Any]] = []
        if let d = try? Data(contentsOf: liste), let a = try? JSONSerialization.jsonObject(with: d) as? [[String: Any]] { alle = a }
        alle.append(contentsOf: neu)
        if alle.count > 10 { alle.removeFirst(alle.count - 10) }
        if let d = try? JSONSerialization.data(withJSONObject: alle) { try? d.write(to: liste, options: .atomic) }
    }

    private func installiereSignalFallen() {

        let groesse = 128 * 1024
        var alt = stack_t()
        alt.ss_sp = UnsafeMutableRawPointer.allocate(byteCount: groesse, alignment: 16)
        alt.ss_size = groesse
        alt.ss_flags = 0
        _ = sigaltstack(&alt, nil)
        var sa = sigaction()
        sa.__sigaction_u.__sa_sigaction = nativSignalHandler
        sa.sa_flags = SA_SIGINFO | SA_ONSTACK
        sigemptyset(&sa.sa_mask)
        for s in [SIGSEGV, SIGBUS, SIGILL, SIGFPE, SIGABRT, SIGTRAP, SIGSYS] {
            _ = sigaction(s, &sa, nil)
        }
    }
}

final class MetricSammler: NSObject, MXMetricManagerSubscriber {
    static let shared = MetricSammler()
    static let DIAG = "oura_metrickit_diag.json"
    static let METRIK = "oura_metrickit_metrik.json"
    private var docs: URL? { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first }

    func start() {
        MXMetricManager.shared.add(self)
    }

    func didReceive(_ payloads: [MXDiagnosticPayload]) {
        haengeAn(MetricSammler.DIAG, payloads.map { $0.jsonRepresentation() }, max: 5)
    }

    func didReceive(_ payloads: [MXMetricPayload]) {
        haengeAn(MetricSammler.METRIK, payloads.map { $0.jsonRepresentation() }, max: 3)
    }

    private func haengeAn(_ name: String, _ daten: [Data], max: Int) {
        guard let docs = docs else { return }
        let url = docs.appendingPathComponent(name)
        var alle: [Any] = []
        if let d = try? Data(contentsOf: url), let a = try? JSONSerialization.jsonObject(with: d) as? [Any] { alle = a }
        let jetzt = ISO8601DateFormatter().string(from: Date())
        for d in daten {
            if let o = try? JSONSerialization.jsonObject(with: d) { alle.append(["empfangen": jetzt, "nutzlast": o]) }
        }
        if alle.count > max { alle.removeFirst(alle.count - max) }
        if let d = try? JSONSerialization.data(withJSONObject: alle) { try? d.write(to: url, options: .atomic) }
    }
}
