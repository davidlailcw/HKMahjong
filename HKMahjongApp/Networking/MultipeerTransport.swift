import Foundation
import MultipeerConnectivity
import HKMahjongEngine

/// Airplane-hardened Bluetooth & AWDL Peer-to-Peer Wi-Fi multiplayer transport (藍牙／點對點直連區域對戰).
/// Features:
/// - Strict Star Topology (1 Host <-> up to 3 Guests)
/// - Persisted `MCPeerID` + `stablePlayerId` (eliminates Bonjour ghost peers & allows exact seat reclaim)
/// - Match-time Whitelist Advertising (keeps advertising for dropped original players while blocking strangers)
/// - Automatic Guest Reconnect Loop with exponential backoff if signal drops or screen locks briefly
@MainActor
public final class MultipeerTransport: NSObject, GameTransport, ObservableObject {

    /// Bonjour service type (must match Info.plist NSBonjourServices: `_hkmj-p2p._tcp`).
    public static let serviceType = "hkmj-p2p"

    public let localPeerId: String
    public private(set) var isHost: Bool = false

    @Published public private(set) var discoveredHosts: [DiscoveredNearbyHost] = []
    @Published public private(set) var connectionStatus: String = "未連線"
    @Published public private(set) var isReconnecting: Bool = false

    public var onPeerConnected: ((String, String) -> Void)?
    public var onPeerDisconnected: ((String) -> Void)?
    public var onReceiveEnvelope: ((NetworkEnvelope, String) -> Void)?
    public var onStatusChanged: ((String) -> Void)?
    public var onError: ((String) -> Void)?

    private let myMCPeerID: MCPeerID
    private let localDisplayName: String
    private var session: MCSession?
    private var advertiser: MCNearbyServiceAdvertiser?
    private var browser: MCNearbyServiceBrowser?

    private var peerMap: [String: MCPeerID] = [:]
    private var discoveredPeerObjects: [String: MCPeerID] = [:]

    // Airplane resilience state
    private var hostRoomTitle: String = ""
    private var hostRuleSummary: String = ""
    private var reconnectWhitelist: Set<String>? = nil
    private var targetHostIdForAutoReconnect: String? = nil
    private var shouldAutoReconnect: Bool = false
    private var reconnectTask: Task<Void, Never>? = nil

    public init(displayName: String) {
        let sanitized = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        let finalName = sanitized.isEmpty ? "雀友" : String(sanitized.prefix(24))
        self.localDisplayName = finalName
        self.localPeerId = DeviceIdentity.stablePlayerId
        self.myMCPeerID = DeviceIdentity.persistedMCPeerID(displayName: finalName)
        super.init()
    }

    // MARK: - Hosting & Whitelist Reconnect Mode

    /// Starts advertising a local Bluetooth/AWDL table as Host.
    public func startHosting(
        roomTitle: String,
        ruleSummary: String,
        currentPlayers: Int = 1,
        reconnectWhitelist: Set<String>? = nil
    ) {
        disconnect()
        isHost = true
        self.hostRoomTitle = roomTitle
        self.hostRuleSummary = ruleSummary
        self.reconnectWhitelist = reconnectWhitelist

        let session = MCSession(peer: myMCPeerID, securityIdentity: nil, encryptionPreference: .required)
        session.delegate = self
        self.session = session

        restartAdvertiser(currentPlayers: currentPlayers)
        updateStatus(reconnectWhitelist == nil ? "正在透過藍牙／直連 Wi-Fi 廣播牌檯…" : "已恢復牌檯，等待原雀友自動重連…")
    }

    /// Switches an active Host into match-time whitelist-only advertising so dropped players can seamlessly rejoin
    /// while preventing strangers on the plane from joining mid-match.
    public func enterMatchReconnectMode(allowedPeerIds: Set<String>) {
        guard isHost else { return }
        reconnectWhitelist = allowedPeerIds
        restartAdvertiser(currentPlayers: 4)
    }

    private func restartAdvertiser(currentPlayers: Int) {
        advertiser?.stopAdvertisingPeer()
        advertiser = nil

        let discoveryInfo: [String: String] = [
            "hostId": localPeerId,
            "roomTitle": String(hostRoomTitle.prefix(32)),
            "players": "\(currentPlayers)/4",
            "rules": String(hostRuleSummary.prefix(32)),
            "reconnectOnly": reconnectWhitelist == nil ? "0" : "1"
        ]
        let adv = MCNearbyServiceAdvertiser(
            peer: myMCPeerID,
            discoveryInfo: discoveryInfo,
            serviceType: Self.serviceType
        )
        adv.delegate = self
        adv.startAdvertisingPeer()
        self.advertiser = adv
    }

    // MARK: - Browsing & Guest Auto-Reconnect

    /// Starts browsing for nearby Bluetooth/AWDL Mahjong tables as Guest.
    public func startBrowsing() {
        disconnect()
        isHost = false
        shouldAutoReconnect = false
        targetHostIdForAutoReconnect = nil
        discoveredHosts = []
        discoveredPeerObjects = [:]

        let session = MCSession(peer: myMCPeerID, securityIdentity: nil, encryptionPreference: .required)
        session.delegate = self
        self.session = session

        startBrowserInternal()
        updateStatus("正在搜尋附近的藍牙／直連 Wi-Fi 牌檯…")
    }

    /// Sends a join invitation to a discovered nearby host and remembers it for automatic reconnects.
    public func join(host: DiscoveredNearbyHost) {
        guard let targetPeer = discoveredPeerObjects[host.id],
              let browser,
              let session else {
            onError?("找不到目標房間，請重新搜尋。")
            return
        }
        targetHostIdForAutoReconnect = host.id
        shouldAutoReconnect = true
        let context = try? JSONEncoder().encode(["peerId": localPeerId, "name": localDisplayName])
        browser.invitePeer(targetPeer, to: session, withContext: context, timeout: 12)
        updateStatus("正在連線至「\(host.roomTitle)」…")
    }

    private func startBrowserInternal() {
        browser?.stopBrowsingForPeers()
        let br = MCNearbyServiceBrowser(peer: myMCPeerID, serviceType: Self.serviceType)
        br.delegate = self
        br.startBrowsingForPeers()
        self.browser = br
    }

    /// Automatically searches for the previously connected Host and re-invites with exponential backoff.
    private func triggerGuestAutoReconnectIfNeeded() {
        guard !isHost, shouldAutoReconnect, let targetHostId = targetHostIdForAutoReconnect else { return }
        guard reconnectTask == nil else { return }

        isReconnecting = true
        updateStatus("連線中斷，正在自動重連房主…")

        reconnectTask = Task { [weak self] in
            var delaySeconds: Double = 1.5
            while !Task.isCancelled {
                guard let self else { break }
                if let session = self.session, !session.connectedPeers.isEmpty {
                    self.isReconnecting = false
                    break
                }

                // Refresh browser session cleanly so AWDL/Bluetooth re-discovers host after screen wake
                self.session?.disconnect()
                let freshSession = MCSession(peer: self.myMCPeerID, securityIdentity: nil, encryptionPreference: .required)
                freshSession.delegate = self
                self.session = freshSession
                self.startBrowserInternal()

                // If host already cached in discoveredPeerObjects, attempt invite immediately
                if let mcPeer = self.discoveredPeerObjects[targetHostId],
                   let br = self.browser {
                    let context = try? JSONEncoder().encode(["peerId": self.localPeerId, "name": self.localDisplayName])
                    br.invitePeer(mcPeer, to: freshSession, withContext: context, timeout: 10)
                }

                try? await Task.sleep(for: .seconds(delaySeconds))
                delaySeconds = min(delaySeconds * 1.4, 5.0)
            }
            self?.reconnectTask = nil
        }
    }

    // MARK: - GameTransport

    public func send(_ envelope: NetworkEnvelope, to peerId: String) {
        guard let session, let target = peerMap[peerId] else { return }
        guard session.connectedPeers.contains(target) else { return }
        do {
            let data = try envelope.encoded()
            try session.send(data, toPeers: [target], with: .reliable)
        } catch {
            onError?("傳送資料失敗：\(error.localizedDescription)")
        }
    }

    public func broadcast(_ envelope: NetworkEnvelope) {
        guard let session, !session.connectedPeers.isEmpty else { return }
        do {
            let data = try envelope.encoded()
            try session.send(data, toPeers: session.connectedPeers, with: .reliable)
        } catch {
            onError?("廣播資料失敗：\(error.localizedDescription)")
        }
    }

    public func disconnect() {
        shouldAutoReconnect = false
        targetHostIdForAutoReconnect = nil
        reconnectWhitelist = nil
        reconnectTask?.cancel()
        reconnectTask = nil
        isReconnecting = false
        advertiser?.stopAdvertisingPeer()
        advertiser = nil
        browser?.stopBrowsingForPeers()
        browser = nil
        session?.disconnect()
        session = nil
        peerMap.removeAll()
        discoveredPeerObjects.removeAll()
        discoveredHosts.removeAll()
        updateStatus("未連線")
    }

    private func updateStatus(_ text: String) {
        connectionStatus = text
        onStatusChanged?(text)
    }

    private func peerId(for mcPeer: MCPeerID) -> String {
        if let existing = peerMap.first(where: { $0.value == mcPeer })?.key {
            return existing
        }
        let generated = mcPeer.displayName + "#" + String(mcPeer.hashValue)
        peerMap[generated] = mcPeer
        return generated
    }
}

// MARK: - MCSessionDelegate

extension MultipeerTransport: MCSessionDelegate {
    nonisolated public func session(_ session: MCSession, peer peerID: MCPeerID, didChange state: MCSessionState) {
        Task { @MainActor in
            let mappedId = self.peerId(for: peerID)
            switch state {
            case .connected:
                self.peerMap[mappedId] = peerID
                if !self.isHost {
                    self.isReconnecting = false
                    self.reconnectTask?.cancel()
                    self.reconnectTask = nil
                    self.browser?.stopBrowsingForPeers()
                }
                self.updateStatus("已連線：\(peerID.displayName)")
                self.onPeerConnected?(mappedId, peerID.displayName)
                // Always send hello + state sync request upon (re)connect
                self.send(.hello(peerId: self.localPeerId, displayName: self.localDisplayName), to: mappedId)
                if !self.isHost {
                    self.send(.requestStateSync(peerId: self.localPeerId), to: mappedId)
                }

            case .connecting:
                self.updateStatus("連線中：\(peerID.displayName)…")

            case .notConnected:
                self.peerMap.removeValue(forKey: mappedId)
                self.onPeerDisconnected?(mappedId)
                if !self.isHost && session.connectedPeers.isEmpty {
                    self.triggerGuestAutoReconnectIfNeeded()
                }

            @unknown default:
                break
            }
        }
    }

    nonisolated public func session(_ session: MCSession, didReceive data: Data, fromPeer peerID: MCPeerID) {
        Task { @MainActor in
            do {
                let envelope = try NetworkEnvelope.decoded(from: data)
                var senderId = self.peerId(for: peerID)
                // Rebind peerMap to sender's canonical stablePlayerId upon hello or sync request
                switch envelope {
                case let .hello(canonicalId, _), let .requestStateSync(canonicalId):
                    if senderId != canonicalId {
                        self.peerMap.removeValue(forKey: senderId)
                        self.peerMap[canonicalId] = peerID
                        senderId = canonicalId
                    }
                default:
                    break
                }
                self.onReceiveEnvelope?(envelope, senderId)
            } catch {
                self.onError?("收到無法解析的封包：\(error.localizedDescription)")
            }
        }
    }

    nonisolated public func session(_ session: MCSession, didReceive stream: InputStream, withName streamName: String, fromPeer peerID: MCPeerID) {}
    nonisolated public func session(_ session: MCSession, didStartReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, with progress: Progress) {}
    nonisolated public func session(_ session: MCSession, didFinishReceivingResourceWithName resourceName: String, fromPeer peerID: MCPeerID, at localURL: URL?, withError error: Error?) {}
}

// MARK: - MCNearbyServiceAdvertiserDelegate

extension MultipeerTransport: MCNearbyServiceAdvertiserDelegate {
    nonisolated public func advertiser(
        _ advertiser: MCNearbyServiceAdvertiser,
        didReceiveInvitationFromPeer peerID: MCPeerID,
        withContext context: Data?,
        invitationHandler: @escaping (Bool, MCSession?) -> Void
    ) {
        Task { @MainActor in
            guard let session = self.session else {
                invitationHandler(false, nil)
                return
            }

            var incomingPeerId: String? = nil
            if let context,
               let dict = try? JSONDecoder().decode([String: String].self, from: context) {
                incomingPeerId = dict["peerId"]
            }

            // Enforce whitelist during active match (only original players may reconnect!)
            if let whitelist = self.reconnectWhitelist {
                guard let pid = incomingPeerId, whitelist.contains(pid) else {
                    invitationHandler(false, nil)
                    return
                }
                self.peerMap[pid] = peerID
                invitationHandler(true, session)
                return
            }

            // Pre-game lobby: accept up to 3 remote guests
            let canAccept = session.connectedPeers.count < 3
            if canAccept, let pid = incomingPeerId {
                self.peerMap[pid] = peerID
            }
            invitationHandler(canAccept, canAccept ? session : nil)
        }
    }

    nonisolated public func advertiser(_ advertiser: MCNearbyServiceAdvertiser, didNotStartAdvertisingPeer error: Error) {
        Task { @MainActor in
            self.onError?("無法啟動藍牙／直連廣播：\(error.localizedDescription)")
        }
    }
}

// MARK: - MCNearbyServiceBrowserDelegate

extension MultipeerTransport: MCNearbyServiceBrowserDelegate {
    nonisolated public func browser(
        _ browser: MCNearbyServiceBrowser,
        foundPeer peerID: MCPeerID,
        withDiscoveryInfo info: [String: String]?
    ) {
        Task { @MainActor in
            let hostId = info?["hostId"] ?? peerID.displayName
            let isReconnectOnly = (info?["reconnectOnly"] == "1")
            self.discoveredPeerObjects[hostId] = peerID
            self.peerMap[hostId] = peerID

            // Auto-reconnect immediately if this is our previous Host!
            if self.shouldAutoReconnect && self.targetHostIdForAutoReconnect == hostId,
               let session = self.session, session.connectedPeers.isEmpty {
                let context = try? JSONEncoder().encode(["peerId": self.localPeerId, "name": self.localDisplayName])
                browser.invitePeer(peerID, to: session, withContext: context, timeout: 10)
                self.updateStatus("已重新找到房主，正在恢復牌局…")
                return
            }

            let entry = DiscoveredNearbyHost(
                id: hostId,
                displayName: peerID.displayName,
                roomTitle: info?["roomTitle"] ?? "\(peerID.displayName) 的牌檯",
                playerCountText: info?["players"] ?? "1/4",
                ruleSummary: info?["rules"] ?? "港式三番起糊",
                isReconnectOnly: isReconnectOnly
            )
            if let idx = self.discoveredHosts.firstIndex(where: { $0.id == hostId }) {
                self.discoveredHosts[idx] = entry
            } else {
                self.discoveredHosts.append(entry)
            }
        }
    }

    nonisolated public func browser(_ browser: MCNearbyServiceBrowser, lostPeer peerID: MCPeerID) {
        Task { @MainActor in
            let lostIds = self.discoveredPeerObjects.filter { $0.value == peerID }.map(\.key)
            for id in lostIds {
                self.discoveredPeerObjects.removeValue(forKey: id)
                self.discoveredHosts.removeAll { $0.id == id }
            }
        }
    }

    nonisolated public func browser(_ browser: MCNearbyServiceBrowser, didNotStartBrowsingForPeers error: Error) {
        Task { @MainActor in
            self.onError?("無法搜尋藍牙／直連房間：\(error.localizedDescription)")
        }
    }
}
