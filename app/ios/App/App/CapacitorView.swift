import ActivityKit
import AVFoundation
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
        bridge?.registerPluginInstance(VybeTimerPlugin())
        bridge?.registerPluginInstance(VybeAudioPlugin())
    }
}

/// Lower other apps' audio (Spotify, Apple Music) only while the coach speaks.
@objc(VybeAudioPlugin)
public class VybeAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VybeAudioPlugin"
    public let jsName = "VybeAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "duck", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unduck", returnType: CAPPluginReturnPromise),
    ]

    @objc func duck(_ call: CAPPluginCall) {
        let s = AVAudioSession.sharedInstance()
        do {
            try s.setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers, .duckOthers])
            try s.setActive(true)
            call.resolve()
        } catch {
            call.reject(error.localizedDescription)
        }
    }

    @objc func unduck(_ call: CAPPluginCall) {
        let s = AVAudioSession.sharedInstance()
        // Deactivating tells other apps to come back to full volume.
        try? s.setActive(false, options: [.notifyOthersOnDeactivation])
        try? s.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        call.resolve()
    }
}

/// Keep identical to the copy in VybeTimer/VybeTimerLiveActivity.swift.
struct VybeTimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var title: String
        var detail: String
        var mode: String
        var start: Date
        var end: Date?
    }
    var workout: String
}

/// Live Activity: the workout timer in the Dynamic Island and on the Lock Screen. iOS keeps the clock
/// running while the app is in the background; the app updates it when the exercise or break changes.
@objc(VybeTimerPlugin)
public class VybeTimerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VybeTimerPlugin"
    public let jsName = "VybeTimer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "show", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
    ]

    private func state(_ call: CAPPluginCall) -> VybeTimerAttributes.ContentState {
        let start = Date(timeIntervalSince1970: (call.getDouble("start") ?? Date().timeIntervalSince1970 * 1000) / 1000)
        let end = call.getDouble("end").map { Date(timeIntervalSince1970: $0 / 1000) }
        return .init(title: call.getString("title") ?? "", detail: call.getString("detail") ?? "",
                     mode: call.getString("mode") ?? "exercise", start: start, end: end)
    }

    /// Start the activity, or update the running one.
    @objc func show(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(["shown": false]); return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { call.resolve(["shown": false]); return }
        let s = state(call)
        let stale = s.end ?? Date().addingTimeInterval(60 * 60)
        let content = ActivityContent(state: s, staleDate: stale.addingTimeInterval(5 * 60))
        Task {
            if let current = Activity<VybeTimerAttributes>.activities.first {
                await current.update(content)
                call.resolve(["shown": true])
                return
            }
            do {
                _ = try Activity.request(attributes: VybeTimerAttributes(workout: call.getString("workout") ?? "Workout"),
                                         content: content, pushType: nil)
                call.resolve(["shown": true])
            } catch {
                call.resolve(["shown": false, "error": error.localizedDescription])
            }
        }
    }

    @objc func end(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        Task {
            for activity in Activity<VybeTimerAttributes>.activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            call.resolve()
        }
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
                HKMetadataKeyWorkoutBrandName: "Starting Line",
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
