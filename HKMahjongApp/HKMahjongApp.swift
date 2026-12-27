import SwiftUI

@main
public struct HKMahjongApp: App {
    @StateObject private var coordinator = RoomCoordinator()

    public init() {}

    public var body: some Scene {
        WindowGroup {
            Group {
                switch coordinator.screen {
                case .menu:
                    MainMenuView(coordinator: coordinator)
                case .lobby:
                    LobbyView(coordinator: coordinator)
                case .game:
                    GameTableView(coordinator: coordinator)
                }
            }
            .preferredColorScheme(.dark)
        }
    }
}
