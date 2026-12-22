import ActivityKit
import WidgetKit
import SwiftUI

/// Keep identical to the copy in App/CapacitorView.swift (ActivityKit matches the two by name and fields).
struct VybeTimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var title: String      // exercise name, or "Rest"
        var detail: String     // "Set 2 of 3" or "Next: Bench Press · set 2 of 3"
        var mode: String       // "exercise" (counts up) or "rest" (counts down)
        var start: Date
        var end: Date?
    }
    var workout: String
}

private let navy = Color(red: 15 / 255, green: 23 / 255, blue: 42 / 255)
private let purple = Color(red: 125 / 255, green: 39 / 255, blue: 189 / 255)
private let lilac = Color(red: 201 / 255, green: 163 / 255, blue: 234 / 255)
private let orange = Color(red: 235 / 255, green: 129 / 255, blue: 33 / 255)

/// The live clock: a countdown during a break, otherwise time on the current exercise.
struct TimerText: View {
    let state: VybeTimerAttributes.ContentState
    var body: some View {
        if state.mode == "rest", let end = state.end, end > state.start {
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
                        .foregroundStyle(lilac)
                    Text(s.title)
                        .font(.headline.weight(.heavy))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Text(s.detail)
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.7))
                        .lineLimit(1)
                }
                Spacer(minLength: 8)
                TimerText(state: s)
                    .font(.system(size: 34, weight: .heavy, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(s.mode == "rest" ? orange : .white)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 120, alignment: .trailing)
            }
            .padding(16)
            .activityBackgroundTint(navy)
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            let s = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: s.mode == "rest" ? "timer" : "figure.strengthtraining.traditional")
                        .font(.title2)
                        .foregroundStyle(s.mode == "rest" ? orange : lilac)
                        .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    TimerText(state: s)
                        .font(.system(size: 26, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundStyle(s.mode == "rest" ? orange : .white)
                        .frame(maxWidth: 96, alignment: .trailing)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(s.title).font(.headline.weight(.heavy)).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text(s.detail).font(.subheadline).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
                }
            } compactLeading: {
                Image(systemName: s.mode == "rest" ? "timer" : "figure.strengthtraining.traditional")
                    .foregroundStyle(s.mode == "rest" ? orange : lilac)
            } compactTrailing: {
                TimerText(state: s)
                    .monospacedDigit()
                    .foregroundStyle(s.mode == "rest" ? orange : .white)
                    .frame(maxWidth: 46)
            } minimal: {
                Image(systemName: "timer").foregroundStyle(s.mode == "rest" ? orange : lilac)
            }
            .keylineTint(purple)
        }
    }
}
