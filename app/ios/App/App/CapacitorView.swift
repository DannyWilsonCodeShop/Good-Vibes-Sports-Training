import SwiftUI
import Capacitor
import HealthKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        VybeBridgeViewController()
    }
    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Registers the app's own native plugins.
class VybeBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(VybeHealthPlugin())
    }
}

/// Apple Health: writes finished workouts only (type, start, end). Reads nothing from Health.
@objc(VybeHealthPlugin)
public class VybeHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VybeHealthPlugin"
    public let jsName = "VybeHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise),
    ]

    private let store = HKHealthStore()

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": HKHealthStore.isHealthDataAvailable()])
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["granted": false])
            return
        }
        let workoutType = HKObjectType.workoutType()
        store.requestAuthorization(toShare: [workoutType], read: nil) { _, error in
            if let error = error {
                call.reject(error.localizedDescription)
                return
            }
            call.resolve(["granted": self.store.authorizationStatus(for: workoutType) == .sharingAuthorized])
        }
    }

    private func activityType(_ type: String) -> HKWorkoutActivityType {
        switch type {
        case "strength": return .traditionalStrengthTraining
        case "jump": return .crossTraining
        case "hoops": return .basketball
        case "run": return .running
        default: return .other
        }
    }

    @objc func saveWorkout(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let type = call.getString("type"),
              let startMs = call.getDouble("start"), let endMs = call.getDouble("end"), endMs > startMs else {
            call.reject("Missing or invalid workout fields")
            return
        }
        guard store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized else {
            call.reject("Not authorized")
            return
        }
        let start = Date(timeIntervalSince1970: startMs / 1000)
        let end = Date(timeIntervalSince1970: endMs / 1000)
        let config = HKWorkoutConfiguration()
        config.activityType = activityType(type)
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())
        builder.beginCollection(withStart: start) { ok, error in
            guard ok else {
                call.reject(error?.localizedDescription ?? "Could not start workout")
                return
            }
            // Sync identifier: saving the same VYBE workout twice replaces it instead of duplicating.
            let metadata: [String: Any] = [
                HKMetadataKeySyncIdentifier: "vybe-\(id)",
                HKMetadataKeySyncVersion: 1,
                HKMetadataKeyWorkoutBrandName: "VYBE Sports",
            ]
            builder.addMetadata(metadata) { _, _ in
                builder.endCollection(withEnd: end) { ok, error in
                    guard ok else {
                        call.reject(error?.localizedDescription ?? "Could not end workout")
                        return
                    }
                    builder.finishWorkout { workout, error in
                        if let error = error {
                            call.reject(error.localizedDescription)
                        } else {
                            call.resolve(["uuid": workout?.uuid.uuidString ?? ""])
                        }
                    }
                }
            }
        }
    }
}
