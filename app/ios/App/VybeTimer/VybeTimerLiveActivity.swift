import ActivityKit
import WidgetKit
import SwiftUI

/// Keep identical to the copy in App/CapacitorView.swift (ActivityKit matches the two by name and fields).
struct VybeTimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var title: String      // exercise name, or "Rest"
        var detail: String     // "Set 2 of 3" or "Next: Bench Press · set 2 of 3"
        var mode: String       // "exercise" (counts up), "rest" (counts down) or "paused" (shows the word Paused)
        var start: Date
        var end: Date?
    }
    var workout: String
}

/// Mirrors app/src/theme.ts. Keep in sync.
enum Palette {
    private static func hex(_ r: Double, _ g: Double, _ b: Double) -> Color {
        Color(red: r / 255, green: g / 255, blue: b / 255)
    }
    static let bg = hex(15, 23, 42)            // #0f172a
    static let card = hex(30, 41, 59)          // #1e293b
    static let text = hex(241, 245, 249)       // #f1f5f9
    static let muted = hex(148, 163, 184)      // #94a3b8
    static let accent = hex(15, 163, 163)      // #0fa3a3
    static let accentText = hex(94, 224, 220)  // #5ee0dc (teal text on the dark Lock Screen)
    static let done = hex(15, 163, 163)        // #0fa3a3
    static let gold = hex(255, 122, 89)        // #ff7a59 coral (achievements; no completion state in the Live Activity yet)
}

/// The live clock: a countdown during a break, otherwise time on the current exercise.
struct TimerText: View {
    let state: VybeTimerAttributes.ContentState
    var body: some View {
        if state.mode == "paused" {
            Text("Paused")
        } else if state.mode == "rest", let end = state.end, end > state.start {
            Text(timerInterval: state.start...end, countsDown: true)
        } else {
            Text(state.start, style: .timer)
        }
    }
}

struct VybeTimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: VybeTimerAttributes.self) { context in
            // Lock Screen / banner
            let s = context.state
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(context.attributes.workout.uppercased())
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(Palette.accentText)
                    Text(s.title)
                        .font(.headline.weight(.heavy))
                        .foregroundStyle(Palette.text)
                        .lineLimit(1)
                    Text(s.detail)
                        .font(.subheadline)
                        .foregroundStyle(Palette.muted)
                        .lineLimit(1)
                }
                Spacer(minLength: 8)
                TimerText(state: s)
                    .font(.system(size: 34, weight: .heavy, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(s.mode == "rest" ? Palette.done : Palette.text)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 120, alignment: .trailing)
            }
            .padding(16)
            .activityBackgroundTint(Palette.bg)
            .activitySystemActionForegroundColor(Palette.text)
        } dynamicIsland: { context in
            let s = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: s.mode == "rest" ? "timer" : "figure.strengthtraining.traditional")
                        .font(.title2)
                        .foregroundStyle(s.mode == "rest" ? Palette.done : Palette.accentText)
                        .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    TimerText(state: s)
                        .font(.system(size: 26, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(s.mode == "rest" ? Palette.done : Palette.text)
                        .frame(maxWidth: 96, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(s.title).font(.headline.weight(.heavy)).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text(s.detail).font(.subheadline).foregroundStyle(Palette.muted).lineLimit(1)
                }
            } compactLeading: {
                Image(systemName: s.mode == "rest" ? "timer" : "figure.strengthtraining.traditional")
                    .foregroundStyle(s.mode == "rest" ? Palette.done : Palette.accentText)
            } compactTrailing: {
                TimerText(state: s)
                    .monospacedDigit()
                    .foregroundStyle(s.mode == "rest" ? Palette.done : Palette.text)
                    .frame(maxWidth: 46)
            } minimal: {
                Image(systemName: "timer").foregroundStyle(s.mode == "rest" ? Palette.done : Palette.accentText)
            }
            .keylineTint(Palette.accent)
        }
    }
}
