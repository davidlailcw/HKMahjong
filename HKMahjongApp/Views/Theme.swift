import SwiftUI
import UIKit

/// Classic Hong Kong Mahjong parlor visual palette.
public enum HKTheme {
    public static let feltCenter = Color(red: 0.06, green: 0.36, blue: 0.26)
    public static let feltEdge = Color(red: 0.03, green: 0.21, blue: 0.15)
    public static let woodFrame = Color(red: 0.24, green: 0.12, blue: 0.07)
    public static let woodHighlight = Color(red: 0.38, green: 0.20, blue: 0.11)
    public static let brassGold = Color(red: 0.86, green: 0.70, blue: 0.32)
    public static let tileIvory = Color(red: 0.98, green: 0.96, blue: 0.91)
    public static let tileIvoryEdge = Color(red: 0.87, green: 0.83, blue: 0.75)
    public static let tileJadeBack = Color(red: 0.08, green: 0.49, blue: 0.34)
    public static let tileJadeBorder = Color(red: 0.05, green: 0.34, blue: 0.23)

    public static let inkCrimson = Color(red: 0.77, green: 0.14, blue: 0.16)
    public static let inkCobalt = Color(red: 0.11, green: 0.28, blue: 0.56)
    public static let inkBamboo = Color(red: 0.10, green: 0.48, blue: 0.26)
    public static let inkCharcoal = Color(red: 0.13, green: 0.14, blue: 0.16)

    public static var tableBackground: some View {
        ZStack {
            RadialGradient(
                colors: [feltCenter, feltEdge],
                center: .center,
                startRadius: 40,
                endRadius: 520
            )
            .ignoresSafeArea()
        }
    }
}

/// Helper to obtain the topmost UIViewController for presenting Apple GameKit UI.
public enum TopViewController {
    @MainActor
    public static func current() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let root = scenes.first(where: { $0.activationState == .foregroundActive })?.windows.first(where: { $0.isKeyWindow })?.rootViewController
            ?? scenes.first?.windows.first?.rootViewController
        var top = root
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }
}
