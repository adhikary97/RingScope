import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(CoreMLRunnerPlugin())
        bridge?.registerPluginInstance(PdfExportPlugin())
        bridge?.registerPluginInstance(HealthKitExportPlugin())
        bridge?.registerPluginInstance(OrdnerSicherungPlugin())
        bridge?.registerPluginInstance(WidgetBridgePlugin())
    }
}
