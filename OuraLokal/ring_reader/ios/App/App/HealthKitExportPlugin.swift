import Foundation
import Capacitor
import HealthKit
import CoreMotion

@objc(HealthKitExportPlugin)
public class HealthKitExportPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HealthKitExportPlugin"
    public let jsName = "HealthKitExport"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "available", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveSamples", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readSteps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pedometerSteps", returnType: CAPPluginReturnPromise),
    ]
    private let pedometer = CMPedometer()
    private let store = HKHealthStore()

    private var schreibTypen: Set<HKSampleType> {
        var s = Set<HKSampleType>()
        s.insert(HKObjectType.categoryType(forIdentifier: .sleepAnalysis)!)
        for id in [HKQuantityTypeIdentifier.heartRate, .restingHeartRate, .respiratoryRate, .oxygenSaturation, .stepCount, .activeEnergyBurned] {
            if let t = HKObjectType.quantityType(forIdentifier: id) { s.insert(t) }
        }
        s.insert(HKObjectType.workoutType())
        return s
    }

    @objc func available(_ call: CAPPluginCall) {
        call.resolve(["available": HKHealthStore.isHealthDataAvailable()])
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.resolve(["granted": false, "reason": "HealthKit nicht verfügbar"]); return }
        store.requestAuthorization(toShare: schreibTypen, read: []) { ok, err in
            if let err = err { call.reject("Berechtigung: \(err.localizedDescription)"); return }

            let status = self.store.authorizationStatus(for: HKObjectType.categoryType(forIdentifier: .sleepAnalysis)!)
            call.resolve(["granted": ok && status == .sharingAuthorized, "dialog": ok])
        }
    }

    @objc func saveSamples(_ call: CAPPluginCall) {
        guard let arr = call.getArray("samples") as? [[String: Any]] else { call.reject("samples fehlen"); return }
        var objekte: [HKObject] = []
        var uebersprungen = 0
        for s in arr {
            guard let kind = s["kind"] as? String,
                  let startMs = (s["start"] as? NSNumber)?.doubleValue, let endMs = (s["end"] as? NSNumber)?.doubleValue,
                  let syncId = s["syncId"] as? String else { uebersprungen += 1; continue }
            let start = Date(timeIntervalSince1970: startMs / 1000), end = Date(timeIntervalSince1970: max(endMs, startMs + 1000) / 1000)
            let version = (s["syncVersion"] as? NSNumber)?.intValue ?? 1
            let meta: [String: Any] = [HKMetadataKeySyncIdentifier: syncId, HKMetadataKeySyncVersion: version]
            let wert = (s["value"] as? NSNumber)?.doubleValue
            switch kind {
            case "sleep":
                guard let cat = (s["category"] as? NSNumber)?.intValue, let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else { uebersprungen += 1; continue }
                objekte.append(HKCategorySample(type: t, value: cat, start: start, end: end, metadata: meta))
            case "heartRate", "restingHeartRate", "respiratoryRate":
                let id: HKQuantityTypeIdentifier = kind == "heartRate" ? .heartRate : kind == "restingHeartRate" ? .restingHeartRate : .respiratoryRate
                guard let v = wert, let t = HKObjectType.quantityType(forIdentifier: id) else { uebersprungen += 1; continue }
                let q = HKQuantity(unit: HKUnit.count().unitDivided(by: .minute()), doubleValue: v)
                objekte.append(HKQuantitySample(type: t, quantity: q, start: start, end: end, metadata: meta))
            case "oxygenSaturation":
                guard let v = wert, let t = HKObjectType.quantityType(forIdentifier: .oxygenSaturation) else { uebersprungen += 1; continue }
                objekte.append(HKQuantitySample(type: t, quantity: HKQuantity(unit: .percent(), doubleValue: v / 100), start: start, end: end, metadata: meta))
            case "steps":
                guard let v = wert, let t = HKObjectType.quantityType(forIdentifier: .stepCount) else { uebersprungen += 1; continue }
                objekte.append(HKQuantitySample(type: t, quantity: HKQuantity(unit: .count(), doubleValue: v), start: start, end: end, metadata: meta))
            case "activeEnergy":
                guard let v = wert, let t = HKObjectType.quantityType(forIdentifier: .activeEnergyBurned) else { uebersprungen += 1; continue }
                objekte.append(HKQuantitySample(type: t, quantity: HKQuantity(unit: .kilocalorie(), doubleValue: v), start: start, end: end, metadata: meta))
            case "workout":
                let typ = HKWorkoutActivityType(rawValue: UInt((s["workoutType"] as? NSNumber)?.intValue ?? 3000)) ?? .other
                let kcal = (s["kcal"] as? NSNumber)?.doubleValue
                let energie = kcal != nil ? HKQuantity(unit: .kilocalorie(), doubleValue: kcal!) : nil
                objekte.append(HKWorkout(activityType: typ, start: start, end: end, duration: end.timeIntervalSince(start), totalEnergyBurned: energie, totalDistance: nil, metadata: meta))
            default:
                uebersprungen += 1
            }
        }
        if objekte.isEmpty { call.resolve(["saved": 0, "skipped": uebersprungen]); return }
        store.save(objekte) { ok, err in
            if let err = err { call.reject("Health speichern: \(err.localizedDescription)"); return }
            call.resolve(["saved": ok ? objekte.count : 0, "skipped": uebersprungen])
        }
    }

    @objc func readSteps(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable(), let typ = HKObjectType.quantityType(forIdentifier: .stepCount) else {
            call.reject("HealthKit nicht verfügbar"); return
        }
        let jetztMs = Date().timeIntervalSince1970 * 1000
        let von = Date(timeIntervalSince1970: (call.getDouble("vonMs") ?? (jetztMs - 60 * 86_400_000)) / 1000)
        let bis = Date(timeIntervalSince1970: (call.getDouble("bisMs") ?? jetztMs) / 1000)
        store.requestAuthorization(toShare: [], read: [typ]) { _, err in
            if let err = err { call.reject("Berechtigung: \(err.localizedDescription)"); return }
            let pred = HKQuery.predicateForSamples(withStart: von, end: bis, options: [])
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
            let q = HKSampleQuery(sampleType: typ, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: [sort]) { _, samples, err in
                if let err = err { call.reject("Health lesen: \(err.localizedDescription)"); return }
                var out: [[String: Any]] = []
                for s in (samples as? [HKQuantitySample]) ?? [] {
                    out.append([
                        "s": Int(s.startDate.timeIntervalSince1970 * 1000), "e": Int(s.endDate.timeIntervalSince1970 * 1000),
                        "n": s.quantity.doubleValue(for: .count()),
                        "src": s.sourceRevision.source.bundleIdentifier, "name": s.sourceRevision.source.name,
                        "dev": s.device?.name ?? "", "model": s.device?.model ?? "",
                    ])
                }
                call.resolve(["samples": out, "anzahl": out.count])
            }
            self.store.execute(q)
        }
    }

    @objc func pedometerSteps(_ call: CAPPluginCall) {
        let status = CMPedometer.authorizationStatus().rawValue
        guard CMPedometer.isStepCountingAvailable() else {
            call.resolve(["verfuegbar": false, "status": status, "buckets": [] as [[String: Any]], "fehler": "Schrittzählung nicht verfügbar"]); return
        }
        let jetztMs = Date().timeIntervalSince1970 * 1000
        let von = Date(timeIntervalSince1970: (call.getDouble("vonMs") ?? (jetztMs - 7 * 86_400_000)) / 1000)
        let bis = Date(timeIntervalSince1970: (call.getDouble("bisMs") ?? jetztMs) / 1000)
        let bucket = TimeInterval(max(1, call.getInt("bucketMin") ?? 60) * 60)
        var fenster: [(Date, Date)] = []
        var t = von
        while t < bis { let e = min(t.addingTimeInterval(bucket), bis); fenster.append((t, e)); t = e }
        var out: [[String: Any]] = []
        var fehler = ""
        func schritt(_ i: Int) {
            if i >= fenster.count {
                call.resolve(["verfuegbar": true, "status": CMPedometer.authorizationStatus().rawValue, "buckets": out, "fehler": fehler]); return
            }
            let (s, e) = fenster[i]
            self.pedometer.queryPedometerData(from: s, to: e) { data, err in
                if let err = err, fehler.isEmpty { fehler = err.localizedDescription }
                out.append(["s": Int(s.timeIntervalSince1970 * 1000), "e": Int(e.timeIntervalSince1970 * 1000),
                            "n": data?.numberOfSteps.intValue ?? -1, "dist": data?.distance?.doubleValue ?? -1])
                schritt(i + 1)
            }
        }
        schritt(0)
    }
}
