import Foundation
import GameKit
import SwiftUI
import UIKit

/// Online multiplayer transport backed by Apple Game Center (`GKMatchmaker` / `GKMatch`).
/// Enables zero-server friend invites and online auto-match across the internet on iOS.
@MainActor
public final class GameKitTransport: NSObject, GameTransport, ObservableObject {

    @Published public private(set) var isAuthenticated: Bool = false
    @Published public private(set) var statusMessage: String = "未登入 Game Center"

    public var localPeerId: String {
        let gcId = GKLocalPlayer.local.gamePlayerID
        return gcId.isEmpty ? fallbackPeerId : gcId
    }

    public private(set) var isHost: Bool = false

    public var onPeerConnected: ((String, String) -> Void)?
    public var onPeerDisconnected: ((String) -> Void)?
    public var onReceiveEnvelope: ((NetworkEnvelope, String) -> Void)?
    public var onStatusChanged: ((String) -> Void)?
    public var onError: ((String) -> Void)?
    public var onMatchReady: ((_ isHost: Bool, _ players: [(id: String, name: String)]) -> Void)?

    private let fallbackPeerId = UUID().uuidString
    private var activeMatch: GKMatch?
    private var playersById: [String: GKPlayer] = [:]

    public override init() {
        super.init()
    }

    /// Authenticates the local Apple Game Center account.
    public func authenticate(presentingViewController: @escaping () -> UIViewController?) {
        GKLocalPlayer.local.authenticateHandler = { [weak self] vc, error in
            Task { @MainActor in
                guard let self else { return }
                if let vc, let presenter = presentingViewController() {
                    presenter.present(vc, animated: true)
                    return
                }
                if let error {
                    self.isAuthenticated = false
                    self.updateStatus("Game Center 登入失敗：\(error.localizedDescription)")
                    self.onError?(error.localizedDescription)
                    return
                }
                self.isAuthenticated = GKLocalPlayer.local.isAuthenticated
                self.updateStatus(self.isAuthenticated ? "已登入：\(GKLocalPlayer.local.displayName)" : "未登入 Game Center")
            }
        }
    }

    /// Presents Apple's native Game Center matchmaking UI (supports 2–4 players, invites, or auto-match).
    public func presentMatchmaker(from presenter: UIViewController, minPlayers: Int = 2, maxPlayers: Int = 4) {
        guard GKLocalPlayer.local.isAuthenticated else {
            onError?("請先登入 Apple Game Center。")
            return
        }
        let request = GKMatchRequest()
        request.minPlayers = minPlayers
        request.maxPlayers = maxPlayers
        request.inviteMessage = "一齊打港式麻雀！三番起糊！"

        guard let mmvc = GKMatchmakerViewController(matchRequest: request) else {
            onError?("無法開啟 Game Center 配對介面。")
            return
        }
        mmvc.matchmakerDelegate = self
        presenter.present(mmvc, animated: true)
    }

    private func attachMatch(_ match: GKMatch) {
        activeMatch = match
        match.delegate = self
        playersById.removeAll()
        for player in match.players {
            playersById[player.gamePlayerID] = player
        }

        // Deterministic host election: lowest gamePlayerID across all connected players is Host
        var allParticipants: [(id: String, name: String)] = [
            (localPeerId, GKLocalPlayer.local.displayName)
        ]
        for player in match.players {
            allParticipants.append((player.gamePlayerID, player.displayName))
        }
        allParticipants.sort { $0.id < $1.id }
        isHost = (allParticipants.first?.id == localPeerId)

        updateStatus("Game Center 對局已建立（\(allParticipants.count) 位玩家）")
        for player in match.players {
            onPeerConnected?(player.gamePlayerID, player.displayName)
        }
        onMatchReady?(isHost, allParticipants)
    }

    // MARK: - GameTransport

    public func send(_ envelope: NetworkEnvelope, to peerId: String) {
        guard let match = activeMatch, let player = playersById[peerId] else { return }
        do {
            let data = try envelope.encoded()
            try match.send(data, to: [player], dataMode: .reliable)
        } catch {
            onError?("Game Center 傳送失敗：\(error.localizedDescription)")
        }
    }

    public func broadcast(_ envelope: NetworkEnvelope) {
        guard let match = activeMatch else { return }
        do {
            let data = try envelope.encoded()
            try match.sendData(toAllPlayers: data, with: .reliable)
        } catch {
            onError?("Game Center 廣播失敗：\(error.localizedDescription)")
        }
    }

    public func disconnect() {
        activeMatch?.disconnect()
        activeMatch = nil
        playersById.removeAll()
        updateStatus(isAuthenticated ? "已登入 Game Center" : "未登入 Game Center")
    }

    private func updateStatus(_ text: String) {
        statusMessage = text
        onStatusChanged?(text)
    }
}

// MARK: - GKMatchmakerViewControllerDelegate

extension GameKitTransport: GKMatchmakerViewControllerDelegate {
    nonisolated public func matchmakerViewControllerWasCancelled(_ viewController: GKMatchmakerViewController) {
        Task { @MainActor in
            viewController.dismiss(animated: true)
            self.updateStatus("已取消配對")
        }
    }

    nonisolated public func matchmakerViewController(_ viewController: GKMatchmakerViewController, didFailWithError error: Error) {
        Task { @MainActor in
            viewController.dismiss(animated: true)
            self.onError?("Game Center 配對失敗：\(error.localizedDescription)")
        }
    }

    nonisolated public func matchmakerViewController(_ viewController: GKMatchmakerViewController, didFind match: GKMatch) {
        Task { @MainActor in
            viewController.dismiss(animated: true)
            self.attachMatch(match)
        }
    }
}

// MARK: - GKMatchDelegate

extension GameKitTransport: GKMatchDelegate {
    nonisolated public func match(_ match: GKMatch, didReceive data: Data, fromRemotePlayer player: GKPlayer) {
        Task { @MainActor in
            do {
                let envelope = try NetworkEnvelope.decoded(from: data)
                self.onReceiveEnvelope?(envelope, player.gamePlayerID)
            } catch {
                self.onError?("解析 Game Center 訊息失敗：\(error.localizedDescription)")
            }
        }
    }

    nonisolated public func match(_ match: GKMatch, player: GKPlayer, didChange state: GKPlayerConnectionState) {
        Task { @MainActor in
            switch state {
            case .connected:
                self.playersById[player.gamePlayerID] = player
                self.onPeerConnected?(player.gamePlayerID, player.displayName)
            case .disconnected:
                self.playersById.removeValue(forKey: player.gamePlayerID)
                self.onPeerDisconnected?(player.gamePlayerID)
            default:
                break
            }
        }
    }

    nonisolated public func match(_ match: GKMatch, didFailWithError error: Error?) {
        Task { @MainActor in
            if let error {
                self.onError?("Game Center 連線錯誤：\(error.localizedDescription)")
            }
        }
    }
}
