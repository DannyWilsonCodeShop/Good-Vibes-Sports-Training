//
//  VybeTimerLiveActivity.swift
//  VybeTimer
//
//  Created by Danny Wilson on 12/21/26.
//

import ActivityKit
import WidgetKit
import SwiftUI

struct VybeTimerAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        // Dynamic stateful properties about your activity go here!
        var emoji: String
    }

    // Fixed non-changing properties about your activity go here!
    var name: String
}

struct VybeTimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: VybeTimerAttributes.self) { context in
            // Lock screen/banner UI goes here
            VStack {
                Text("Hello \(context.state.emoji)")
            }
            .activityBackgroundTint(Color.cyan)
            .activitySystemActionForegroundColor(Color.black)

        } dynamicIsland: { context in
            DynamicIsland {
                // Expanded UI goes here.  Compose the expanded UI through
                // various regions, like leading/trailing/center/bottom
                DynamicIslandExpandedRegion(.leading) {
                    Text("Leading")
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text("Trailing")
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("Bottom \(context.state.emoji)")
                    // more content
                }
            } compactLeading: {
                Text("L")
            } compactTrailing: {
                Text("T \(context.state.emoji)")
            } minimal: {
                Text(context.state.emoji)
            }
            .widgetURL(URL(string: "http://www.apple.com"))
            .keylineTint(Color.red)
        }
    }
}

extension VybeTimerAttributes {
    fileprivate static var preview: VybeTimerAttributes {
        VybeTimerAttributes(name: "World")
    }
}

extension VybeTimerAttributes.ContentState {
    fileprivate static var smiley: VybeTimerAttributes.ContentState {
        VybeTimerAttributes.ContentState(emoji: "😀")
     }
     
     fileprivate static var starEyes: VybeTimerAttributes.ContentState {
         VybeTimerAttributes.ContentState(emoji: "🤩")
     }
}

#Preview("Notification", as: .content, using: VybeTimerAttributes.preview) {
   VybeTimerLiveActivity()
} contentStates: {
    VybeTimerAttributes.ContentState.smiley
    VybeTimerAttributes.ContentState.starEyes
}
