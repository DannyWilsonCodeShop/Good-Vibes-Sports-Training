//
//  VybeTimerBundle.swift
//  VybeTimer
//
//  Created by Danny Wilson on 12/21/26.
//

import WidgetKit
import SwiftUI

@main
struct VybeTimerBundle: WidgetBundle {
    var body: some Widget {
        VybeTimer()
        VybeTimerControl()
        VybeTimerLiveActivity()
    }
}
