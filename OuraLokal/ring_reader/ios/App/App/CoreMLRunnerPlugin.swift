import Foundation
import Capacitor
import CoreML

@objc(CoreMLRunnerPlugin)
public class CoreMLRunnerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "CoreMLRunnerPlugin"
    public let jsName = "CoreMLRunner"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "run", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unloadModels", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "crashTest", returnType: CAPPluginReturnPromise)
    ]

    private var cache: [String: MLModel] = [:]

    private let cpuModelle: Set<String> = ["sleepnet_moonstone_net", "sleepnet_bdi_net"]

    private var leerAufEinheiten: Set<String> = []
    private let queue = DispatchQueue(label: "com.example.ringreader.coreml", qos: .userInitiated)

    @objc func run(_ call: CAPPluginCall) {
        guard let modelName = call.getString("model") else {
            call.reject("Fehlender Parameter 'model'"); return
        }
        guard let inputs = call.getObject("inputs") else {
            call.reject("Fehlender Parameter 'inputs'"); return
        }

        let wantB64 = call.getBool("b64out") ?? false

        let cpuOnly = call.getBool("cpu") ?? false
        queue.async {

            autoreleasepool {

                let formen = self.formenVon(inputs)
                var (einheiten, tag) = cpuOnly ? (MLComputeUnits.cpuOnly, "cpu") : self.gewaehlteEinheiten()
                var direktCpu: String? = nil
                if tag != "cpu" {
                    if self.cpuModelle.contains(modelName) { direktCpu = "CPU-Pflichtmodell (GPU/ANE-Ausgaben leer)" }
                    else if self.leerAufEinheiten.contains(modelName + "#" + tag) { direktCpu = "zuvor leere Ausgabe auf '\(tag)' in diesem Prozess" }
                    if direktCpu != nil { einheiten = .cpuOnly; tag = "cpu" }
                }
                let wache = NativWache.shared
                do {
                    wache.stufe("laden", modell: modelName, einheiten: tag, formen: formen)
                    let model = try self.loadModel(modelName, einheiten: einheiten, tag: tag)
                    wache.stufe("eingabe", modell: modelName, einheiten: tag, formen: formen)
                    let provider = try self.makeProvider(inputs)
                    wache.stufe("vorhersage", modell: modelName, einheiten: tag, formen: formen)
                    let out = try model.prediction(from: provider)
                    wache.stufe("ausgabe", modell: modelName, einheiten: tag, formen: formen)
                    var (outputs, leer) = self.readOutputs(out, wantB64: wantB64)
                    var hinweis: String? = direktCpu.map { "direkt auf CPU: \($0)" }

                    if let leerName = leer {
                        wache.stufe("ausgabe-nsnumber-leser", modell: modelName, einheiten: tag, formen: formen)
                        let (outputs1, leer1) = self.readOutputs(out, wantB64: wantB64, viaSubscript: true)
                        if leer1 == nil {
                            outputs = outputs1; leer = nil
                            hinweis = "Ausgabe '\(leerName)' auf '\(tag)' über den Rohpuffer komplett 0, NSNumber-Leser liefert Werte (Puffer-Synchronisation)"
                        }
                    }

                    if let leerName = leer, tag != "cpu" {
                        self.leerAufEinheiten.insert(modelName + "#" + tag)
                        wache.stufe("vorhersage-cpu-wiederholung", modell: modelName, einheiten: "cpu", formen: formen)
                        let cpuModel = try self.loadModel(modelName, einheiten: .cpuOnly, tag: "cpu")
                        let out2 = try cpuModel.prediction(from: provider)
                        wache.stufe("ausgabe-cpu-wiederholung", modell: modelName, einheiten: "cpu", formen: formen)
                        let (outputs2, leer2) = self.readOutputs(out2, wantB64: wantB64)
                        outputs = outputs2
                        hinweis = "Ausgabe '\(leerName)' auf '\(tag)' komplett 0 → auf CPU wiederholt" + (leer2 != nil ? " (dort ebenfalls 0)" : "")
                    }
                    wache.fertig()
                    var antwort: JSObject = ["outputs": outputs, "einheiten": tag as JSValue]
                    if let h = hinweis { antwort["hinweis"] = h as JSValue }
                    call.resolve(antwort)
                } catch {
                    wache.fertig()
                    call.reject("CoreML-Lauf fehlgeschlagen: \(error.localizedDescription)", nil, error)
                }
            }
        }
    }

    @objc func crashTest(_ call: CAPPluginCall) {
        let art = call.getString("art") ?? ""
        queue.async {
            NativWache.shared.stufe("test-\(art)", modell: "selbsttest", einheiten: "test")
            switch art {
            case "segv":
                let p = UnsafeMutablePointer<Int>(bitPattern: 0x10)!
                p.pointee = 1
                call.resolve(["ok": false])
            case "abort":
                abort()
            case "exception":
                NSException(name: .genericException, reason: "Absturz-Schreiber-Selbsttest", userInfo: nil).raise()
                call.resolve(["ok": false])
            case "einheiten":
                NativWache.shared.fertig()
                call.resolve(["ok": true, "einheiten": self.gewaehlteEinheiten().1])
            case "haengen":
                Thread.sleep(forTimeInterval: 30)
                NativWache.shared.fertig()
                call.resolve(["ok": true])
            default:
                NativWache.shared.fertig()
                call.reject("crashTest: unbekannte Art '\(art)' (segv|abort|exception|haengen)")
            }
        }
    }

    private func formenVon(_ inputs: JSObject) -> [String: [Int]] {
        var f: [String: [Int]] = [:]
        for (name, raw) in inputs {
            if let spec = raw as? JSObject, let shapeAny = spec["shape"] as? [Any] {
                f[name] = shapeAny.map { ($0 as? NSNumber)?.intValue ?? 0 }
            }
        }
        return f
    }

    private func gewaehlteEinheiten() -> (MLComputeUnits, String) {
        switch UserDefaults.standard.string(forKey: "CapacitorStorage.oura_coreml_einheiten") ?? "alle" {
        case "cpu": return (.cpuOnly, "cpu")
        case "cpu_gpu": return (.cpuAndGPU, "cpu_gpu")
        default: return (.all, "alle")
        }
    }

    @objc func unloadModels(_ call: CAPPluginCall) {
        let keep = Set(call.getArray("keep", String.self) ?? [])
        queue.async {
            autoreleasepool {
                let vorher = self.cache.count
                self.cache = self.cache.filter { key, _ in
                    let base = key.split(separator: "#").first.map(String.init) ?? key
                    return keep.contains(base) || keep.contains(key)
                }
                call.resolve(["freigegeben": vorher - self.cache.count, "verbleibend": self.cache.count])
            }
        }
    }

    private func loadModel(_ name: String, einheiten: MLComputeUnits, tag: String) throws -> MLModel {
        let key = tag == "alle" ? name : name + "#" + tag
        if let m = cache[key] { return m }

        var url = Bundle.main.url(forResource: name, withExtension: "mlmodelc")
        if url == nil, let pkg = Bundle.main.url(forResource: name, withExtension: "mlpackage") {
            url = try MLModel.compileModel(at: pkg)
        }
        guard let modelURL = url else {
            throw NSError(domain: "CoreMLRunner", code: 404,
                          userInfo: [NSLocalizedDescriptionKey: "Modell '\(name)' nicht im Bundle gefunden (.mlmodelc/.mlpackage)"])
        }
        let config = MLModelConfiguration()
        config.computeUnits = einheiten
        let model = try MLModel(contentsOf: modelURL, configuration: config)
        cache[key] = model
        return model
    }

    private func makeProvider(_ inputs: JSObject) throws -> MLDictionaryFeatureProvider {
        var dict: [String: MLFeatureValue] = [:]
        for (name, raw) in inputs {
            guard let spec = raw as? JSObject,
                  let shapeAny = spec["shape"] as? [Any] else {
                throw NSError(domain: "CoreMLRunner", code: 400,
                              userInfo: [NSLocalizedDescriptionKey: "Eingabe '\(name)' braucht {data|b64, shape}"])
            }
            let shape = shapeAny.map { NSNumber(value: ($0 as? NSNumber)?.intValue ?? 0) }
            let arr = try MLMultiArray(shape: shape, dataType: .float32)
            let count = arr.count

            if let b64 = spec["b64"] as? String {
                guard let bytes = Data(base64Encoded: b64) else {
                    throw NSError(domain: "CoreMLRunner", code: 400,
                                  userInfo: [NSLocalizedDescriptionKey: "Eingabe '\(name)': b64 nicht dekodierbar"])
                }
                if bytes.count != count * MemoryLayout<Float32>.size {
                    throw NSError(domain: "CoreMLRunner", code: 400,
                                  userInfo: [NSLocalizedDescriptionKey: "Eingabe '\(name)': \(bytes.count) Bytes ≠ shape-Produkt \(count) × 4"])
                }
                bytes.withUnsafeBytes { src in
                    _ = memcpy(arr.dataPointer, src.baseAddress!, bytes.count)
                }
            } else if let dataAny = spec["data"] as? [Any] {
                if dataAny.count != count {
                    throw NSError(domain: "CoreMLRunner", code: 400,
                                  userInfo: [NSLocalizedDescriptionKey: "Eingabe '\(name)': data.count \(dataAny.count) ≠ shape-Produkt \(count)"])
                }
                let ptr = arr.dataPointer.bindMemory(to: Float32.self, capacity: count)
                for i in 0..<count {
                    let v = dataAny[i]
                    ptr[i] = (v as? NSNumber)?.floatValue ?? Float((v as? Double) ?? 0)
                }
            } else {
                throw NSError(domain: "CoreMLRunner", code: 400,
                              userInfo: [NSLocalizedDescriptionKey: "Eingabe '\(name)' braucht {data|b64, shape}"])
            }
            dict[name] = MLFeatureValue(multiArray: arr)
        }
        return try MLDictionaryFeatureProvider(dictionary: dict)
    }

    private func readOutputs(_ provider: MLFeatureProvider, wantB64: Bool = false, viaSubscript: Bool = false) -> (JSObject, String?) {
        var outputs: JSObject = [:]
        var leer: String? = nil
        for name in provider.featureNames {
            guard let fv = provider.featureValue(for: name),
                  fv.type == .multiArray, let arr = fv.multiArrayValue else { continue }
            let shape = arr.shape.map { $0.intValue }
            let strides = arr.strides.map { $0.intValue }
            let shapeJS: [JSValue] = shape.map { $0 as JSValue }

            let f32 = viaSubscript ? self.readAllViaSubscript(arr, shape: shape) : self.readAllAsFloat(arr, shape: shape, strides: strides)
            if leer == nil && !f32.isEmpty && !f32.contains(where: { $0 != 0 }) { leer = name }
            if wantB64 {
                let b64 = f32.withUnsafeBytes { Data($0).base64EncodedString() }
                outputs[name] = ["b64": b64, "shape": shapeJS, "dtype": Int(arr.dataType.rawValue) as JSValue] as JSObject
            } else {
                let dataJS: [JSValue] = f32.map { Double($0) as JSValue }
                outputs[name] = ["data": dataJS, "shape": shapeJS, "dtype": Int(arr.dataType.rawValue) as JSValue] as JSObject
            }
        }
        return (outputs, leer)
    }

    private func halfToFloat(_ h: UInt16) -> Float {
        let sign = UInt32(h & 0x8000) << 16
        let exp = UInt32((h >> 10) & 0x1F)
        let mant = UInt32(h & 0x3FF)
        var bits: UInt32
        if exp == 0 {
            if mant == 0 { bits = sign } else {
                var e: UInt32 = 127 - 15 + 1; var m = mant
                while (m & 0x400) == 0 { m <<= 1; e -= 1 }
                m &= 0x3FF
                bits = sign | (e << 23) | (m << 13)
            }
        } else if exp == 0x1F {
            bits = sign | 0x7F800000 | (mant << 13)
        } else {
            bits = sign | ((exp + 127 - 15) << 23) | (mant << 13)
        }
        return Float(bitPattern: bits)
    }

    private func readAllAsFloat(_ arr: MLMultiArray, shape: [Int], strides: [Int]) -> [Float32] {
        let count = arr.count
        var out = [Float32](repeating: 0, count: count)
        if count == 0 { return out }
        let dims = shape.count
        let raw = arr.dataType.rawValue
        let lesen: (UnsafeRawPointer) -> Void = { base in
            var idx = [Int](repeating: 0, count: dims)
            for flat in 0..<count {
                var off = 0
                for d in 0..<dims { off += idx[d] * strides[d] }
                switch raw {
                case 65552:
                    out[flat] = self.halfToFloat(base.load(fromByteOffset: off * 2, as: UInt16.self))
                case 65568:
                    out[flat] = base.load(fromByteOffset: off * 4, as: Float32.self)
                case 65600:
                    out[flat] = Float32(base.load(fromByteOffset: off * 8, as: Double.self))
                case 131104:
                    out[flat] = Float32(base.load(fromByteOffset: off * 4, as: Int32.self))
                default:
                    out[flat] = arr[idx.map { NSNumber(value: $0) }].floatValue
                }
                var dd = dims - 1
                while dd >= 0 {
                    idx[dd] += 1
                    if idx[dd] < shape[dd] { break }
                    idx[dd] = 0; dd -= 1
                }
            }
        }
        if #available(iOS 15.4, *) {
            arr.withUnsafeBytes { buf in if let b = buf.baseAddress { lesen(b) } }
        } else {
            lesen(UnsafeRawPointer(arr.dataPointer))
        }
        return out
    }

    private func readAllViaSubscript(_ arr: MLMultiArray, shape: [Int]) -> [Float32] {
        let count = arr.count
        var out = [Float32](repeating: 0, count: count)
        if count == 0 { return out }
        let dims = shape.count
        var idx = [Int](repeating: 0, count: dims)
        for flat in 0..<count {
            out[flat] = arr[idx.map { NSNumber(value: $0) }].floatValue
            var dd = dims - 1
            while dd >= 0 {
                idx[dd] += 1
                if idx[dd] < shape[dd] { break }
                idx[dd] = 0; dd -= 1
            }
        }
        return out
    }

    private func isContiguous(shape: [Int], strides: [Int]) -> Bool {
        var expected = 1
        for d in stride(from: shape.count - 1, through: 0, by: -1) {
            if strides[d] != expected { return false }
            expected *= shape[d]
        }
        return true
    }
}
