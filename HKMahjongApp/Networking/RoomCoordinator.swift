import Foundation
import SwiftUI
import UIKit
import HKMahjongEngine

/// Active navigation screen of the app.
public enum AppScreen: Equatable {
    case menu
    case lobby
    case game
}

/// Top-level game & multiplayer coordinator bridging SwiftUI views, GameEngine (on Host), AI bots, and Transports.
/// Hardened for offline airplane multiplayer:
/// - Keeps iPhone screen awake (`isIdleTimerDisabled`) during Lobby & Game
/// - Host-side `actionId` deduplication + Guest automatic retry until `actionAck`
/// - Monotonic `stateVersion` guard so stale snapshots never overwrite newer state
/// - 3-second heartbeat loop + 15-second reconnect grace period before temporary AI takeover
/// - Instant seat reclaim when a disconnected `stablePlayerId` returns (cancels temporary AI takeover)
/// - Atomic Host match checkpointing (`MatchCheckpointStore`) so even a Host app crash can be resumed!
@MainActor
public final class RoomCoordinator: ObservableObject {

    // MARK: - Published UI State

    @Published public var screen: AppScreen = .menu {
        didSet {
            // Prevent iPhone auto-lock sleep while in lobby or active match
            UIApplication.shared.isIdleTimerDisabled = (screen != .menu)
        }
    }
    @Published public var mode: MultiplayerMode = .offline
    @Published public var playerName: String {
        didSet { UserDefaults.standard.set(playerName, forKey: "hkmj.playerName") }
    }
    @Published public var serverURL: String {
        didSet { UserDefaults.standard.set(serverURL, forKey: "hkmj.serverURL") }
    }

    @Published public var roomSnapshot: RoomSnapshot
    @Published public var localSeat: Int = 0
    @Published public var isHost: Bool = true
    @Published public var viewState: PlayerViewState? = nil
    @Published public var statusBanner: String? = nil
    @Published public var errorMessage: String? = nil
    @Published public var chatBanner: String? = nil
    @Published public var reconnectNotice: String? = nil
    @Published public var savedHostSession: SavedHostSession? = nil

    // Transports exposed for discovery UI
    @Published public var multipeer: MultipeerTransport? = nil
    @Published public var webSocket: WebSocketTransport? = nil
    @Published public var gameKit: GameKitTransport = GameKitTransport()

    // MARK: - Private Runtime

    private var activeTransport: GameTransport? = nil
    private var engine: GameEngine? = nil
    private var aiLoopTask: Task<Void, Never>? = nil
    private var timeoutTask: Task<Void, Never>? = nil
    private var heartbeatTask: Task<Void, Never>? = nil
    private var graceTasksBySeat: [Int: Task<Void, Never>] = [:]
    private var seatByPeerId: [String: Int] = [:]

    // Idempotency & version tracking
    private var processedActionIds: Set<UUID> = []
    private var processedActionOrder: [UUID] = []
    private var lastAppliedStateVersion: UInt64 = 0
    private var pendingGuestAction: (id: UUID, seat: Int, action: PlayerAction)? = nil
    private var pendingActionRetryTask: Task<Void, Never>? = nil
    private var lastHeartbeatAckAt: Date = Date()

    public init() {
        let savedName = UserDefaults.standard.string(forKey: "hkmj.playerName") ?? "雀神阿明"
        let savedURL = UserDefaults.standard.string(forKey: "hkmj.serverURL") ?? "ws://127.0.0.1:8080"
        self.playerName = savedName
        self.serverURL = savedURL
        self.roomSnapshot = RoomSnapshot(
            roomCode: "LOCAL",
            mode: .offline,
            ruleConfig: .hkmaWithFlowers,
            seats: (0..<4).map { LobbySeat.empty(seat: $0) },
            isMatchStarted: false
        )
        self.savedHostSession = MatchCheckpointStore.load()
    }

    // MARK: - Crash Recovery (Host Checkpoint)

    /// Restores a previously saved in-progress Host match (e.g. if the Host app closed mid-flight)
    /// and opens whitelist-only Bluetooth/AWDL advertising so the other 3 iPhones auto-reconnect!
    public func resumeSavedHostSession() {
        guard let saved = MatchCheckpointStore.load() else {
            savedHostSession = nil
            return
        }

        teardownAll(clearCheckpoint: false)
        mode = saved.roomSnapshot.mode
        isHost = true
        localSeat = 0
        roomSnapshot = saved.roomSnapshot

        // Restore authoritative engine from exact checkpoint
        guard let restoredEngine = try? GameEngine(checkpoint: saved.engineCheckpoint) else {
            MatchCheckpointStore.clear()
            savedHostSession = nil
            errorMessage = "存檔格式已過期，無法恢復上次牌局。"
            return
        }
        self.engine = restoredEngine

        // Rebuild peerId -> seat map & mark remote humans awaiting reconnect
        var whitelist = Set<String>()
        for idx in 0..<4 {
            let seat = roomSnapshot.seats[idx]
            if let pid = seat.peerId, !seat.isHost {
                seatByPeerId[pid] = idx
                whitelist.insert(pid)
                if !seat.isAI {
                    roomSnapshot.seats[idx].isConnected = false
                    restoredEngine.updatePlayer(seat: idx, isConnected: false)
                    scheduleGraceTakeover(forSeat: idx, peerId: pid)
                }
            }
        }

        if mode == .bluetoothLAN {
            let mp = MultipeerTransport(displayName: playerName)
            self.multipeer = mp
            bindTransport(mp)
            mp.startHosting(
                roomTitle: "\(playerName) 的麻雀檯（恢復中）",
                ruleSummary: ruleSummaryText(roomSnapshot.ruleConfig),
                currentPlayers: 4,
                reconnectWhitelist: whitelist
            )
            startHeartbeatLoop()
        }

        screen = .game
        reconnectNotice = whitelist.isEmpty ? nil : "已恢復牌局！等待原雀友自動重連…"
        syncAllSeatsFromHost()
        scheduleHostAutomation()
    }

    public func discardSavedHostSession() {
        MatchCheckpointStore.clear()
        savedHostSession = nil
    }

    // MARK: - Entry Points

    /// Starts an offline single-player match immediately against 3 AI opponents.
    public func enterOfflineLobby() {
        teardownAll(clearCheckpoint: false)
        mode = .offline
        isHost = true
        localSeat = 0
        roomSnapshot = RoomSnapshot(
            roomCode: "單機練習",
            mode: .offline,
            ruleConfig: roomSnapshot.ruleConfig,
            seats: [
                LobbySeat(seat: 0, peerId: DeviceIdentity.stablePlayerId, name: playerName, originalHumanName: playerName, isHost: true, isAI: false, isReady: true, isConnected: true),
                LobbySeat(seat: 1, peerId: nil, name: "電腦・陳生", isHost: false, isAI: true, isReady: true, isConnected: true),
                LobbySeat(seat: 2, peerId: nil, name: "電腦・芳姐", isHost: false, isAI: true, isReady: true, isConnected: true),
                LobbySeat(seat: 3, peerId: nil, name: "電腦・發哥", isHost: false, isAI: true, isReady: true, isConnected: true)
            ],
            isMatchStarted: false
        )
        screen = .lobby
    }

    /// Opens the Bluetooth / AWDL Peer-to-Peer Wi-Fi lobby (Host or Guest browsing).
    public func openBluetoothLobby(asHost: Bool) {
        teardownAll(clearCheckpoint: false)
        mode = .bluetoothLAN
        isHost = asHost
        localSeat = 0

        let mp = MultipeerTransport(displayName: playerName)
        self.multipeer = mp
        bindTransport(mp)

        if asHost {
            initHostLobby(code: "飛行模式直連", mode: .bluetoothLAN, localPeerId: mp.localPeerId)
            mp.startHosting(
                roomTitle: "\(playerName) 的麻雀檯",
                ruleSummary: ruleSummaryText(roomSnapshot.ruleConfig),
                currentPlayers: 1
            )
        } else {
            roomSnapshot = RoomSnapshot(
                roomCode: "搜尋中",
                mode: .bluetoothLAN,
                ruleConfig: .hkmaWithFlowers,
                seats: (0..<4).map { LobbySeat.empty(seat: $0) },
                isMatchStarted: false
            )
            mp.startBrowsing()
        }
        startHeartbeatLoop()
        screen = .lobby
    }

    public func joinNearbyHost(_ host: DiscoveredNearbyHost) {
        multipeer?.join(host: host)
    }

    /// Opens the Online WebSocket Room lobby.
    public func openOnlineWebSocketLobby() {
        teardownAll(clearCheckpoint: false)
        mode = .onlineWebSocket
        isHost = false
        localSeat = 0

        let ws = WebSocketTransport(serverURLString: serverURL, displayName: playerName)
        ws.onRoomJoined = { [weak self] code, hostFlag, peers in
            guard let self else { return }
            self.isHost = hostFlag
            if hostFlag {
                self.initHostLobby(code: code, mode: .onlineWebSocket, localPeerId: ws.localPeerId)
                for p in peers where p.peerId != ws.localPeerId {
                    self.assignOrReclaimRemotePeer(peerId: p.peerId, displayName: p.displayName)
                }
            } else {
                self.roomSnapshot.roomCode = code
                ws.broadcast(.hello(peerId: ws.localPeerId, displayName: self.playerName))
                ws.broadcast(.requestStateSync(peerId: ws.localPeerId))
            }
        }
        self.webSocket = ws
        bindTransport(ws)
        ws.fetchPublicRooms()
        startHeartbeatLoop()

        roomSnapshot = RoomSnapshot(
            roomCode: "",
            mode: .onlineWebSocket,
            ruleConfig: roomSnapshot.ruleConfig,
            seats: (0..<4).map { LobbySeat.empty(seat: $0) },
            isMatchStarted: false
        )
        screen = .lobby
    }

    public func createOnlineRoom(isPublic: Bool = true) {
        webSocket?.updateServerURL(serverURL)
        webSocket?.createRoom(isPublic: isPublic, ruleSummary: ruleSummaryText(roomSnapshot.ruleConfig))
    }

    public func joinOnlineRoom(code: String) {
        webSocket?.updateServerURL(serverURL)
        webSocket?.joinRoom(code: code)
    }

    public func quickMatchOnline() {
        webSocket?.updateServerURL(serverURL)
        webSocket?.quickMatch(ruleSummary: ruleSummaryText(roomSnapshot.ruleConfig))
    }

    /// Authenticates and launches Apple Game Center matchmaking.
    public func launchGameCenterMatch(from presenter: UIViewController) {
        teardownAll(clearCheckpoint: false)
        mode = .gameCenter
        bindTransport(gameKit)
        gameKit.onMatchReady = { [weak self] hostFlag, participants in
            guard let self else { return }
            self.isHost = hostFlag
            if hostFlag {
                self.initHostLobby(code: "Game Center", mode: .gameCenter, localPeerId: self.gameKit.localPeerId)
                for p in participants where p.id != self.gameKit.localPeerId {
                    self.assignOrReclaimRemotePeer(peerId: p.id, displayName: p.name)
                }
                self.broadcastLobbySnapshot()
            } else {
                self.gameKit.broadcast(.hello(peerId: self.gameKit.localPeerId, displayName: self.playerName))
            }
            self.startHeartbeatLoop()
            self.screen = .lobby
        }
        if !gameKit.isAuthenticated {
            gameKit.authenticate { presenter }
        }
        gameKit.presentMatchmaker(from: presenter, minPlayers: 2, maxPlayers: 4)
    }

    // MARK: - Lobby Management

    public func updateRuleConfig(_ config: RuleConfig) {
        guard isHost else { return }
        roomSnapshot.ruleConfig = config
        broadcastLobbySnapshot()
    }

    public func toggleReady() {
        if isHost {
            roomSnapshot.seats[localSeat].isReady.toggle()
            broadcastLobbySnapshot()
        } else {
            let nextReady = !roomSnapshot.seats[localSeat].isReady
            activeTransport?.broadcast(.setReady(seat: localSeat, isReady: nextReady))
        }
    }

    /// Host starts the match; switches Multipeer into whitelist-only reconnect advertising so dropped players can rejoin!
    public func startMatch() {
        guard isHost else { return }

        let botNames = ["電腦・陳生", "電腦・芳姐", "電腦・發哥", "電腦・蘭姨"]
        var players: [PlayerInfo] = []
        var humanWhitelist = Set<String>()

        for idx in 0..<4 {
            var seat = roomSnapshot.seats[idx]
            if !seat.isConnected && !seat.isAI {
                if roomSnapshot.ruleConfig.fillWithAI {
                    seat.isAI = true
                    seat.name = botNames[idx]
                    seat.isReady = true
                    seat.isConnected = true
                    roomSnapshot.seats[idx] = seat
                } else {
                    errorMessage = "需要 4 位玩家方可開檯（或開啟「AI 自動補位」）。"
                    return
                }
            }
            if let pid = seat.peerId, !seat.isHost && !seat.isAI {
                humanWhitelist.insert(pid)
            }
            players.append(PlayerInfo(
                id: seat.peerId ?? "ai-\(idx)",
                seat: idx,
                name: seat.name,
                isAI: seat.isAI,
                isConnected: seat.isConnected
            ))
        }

        roomSnapshot.isMatchStarted = true
        processedActionIds.removeAll()
        processedActionOrder.removeAll()
        lastAppliedStateVersion = 0

        // CRITICAL airplane feature: keep advertising strictly for original human peers so anyone who locks their screen can auto-rejoin!
        if mode == .bluetoothLAN {
            multipeer?.enterMatchReconnectMode(allowedPeerIds: humanWhitelist)
        }
        broadcastLobbySnapshot()

        let engine = GameEngine(players: players, ruleConfig: roomSnapshot.ruleConfig)
        engine.startMatch()
        self.engine = engine
        screen = .game
        syncAllSeatsFromHost()
        scheduleHostAutomation()
    }

    // MARK: - In-Game Player Actions (Idempotent with Retry)

    public func sendAction(_ action: PlayerAction) {
        if isHost {
            applyHostAction(actionId: UUID(), action: action, seat: localSeat, fromPeerId: nil)
        } else {
            let actionId = UUID()
            pendingGuestAction = (actionId, localSeat, action)
            activeTransport?.broadcast(.playerAction(actionId: actionId, seat: localSeat, action: action))
            scheduleGuestActionRetry(actionId: actionId, seat: localSeat, action: action)
        }
    }

    private func scheduleGuestActionRetry(actionId: UUID, seat: Int, action: PlayerAction) {
        pendingActionRetryTask?.cancel()
        pendingActionRetryTask = Task { [weak self] in
            for _ in 0..<3 {
                try? await Task.sleep(for: .milliseconds(1500))
                guard !Task.isCancelled, let self, self.pendingGuestAction?.id == actionId else { return }
                self.activeTransport?.broadcast(.playerAction(actionId: actionId, seat: seat, action: action))
            }
        }
    }

    public func requestNextRound() {
        if isHost {
            guard let engine, engine.isRoundEnded else { return }
            engine.startNextRound()
            syncAllSeatsFromHost()
            scheduleHostAutomation()
        } else {
            activeTransport?.broadcast(.requestNextRound(seat: localSeat))
        }
    }

    public func sendQuickChat(_ text: String) {
        let env = NetworkEnvelope.quickChat(seat: localSeat, senderName: playerName, message: text)
        showChat("\(playerName)：\(text)")
        activeTransport?.broadcast(env)
    }

    public func leaveToMenu() {
        teardownAll(clearCheckpoint: true)
        screen = .menu
    }

    // MARK: - Host Engine Loop, Sync & Checkpointing

    private func applyHostAction(actionId: UUID, action: PlayerAction, seat: Int, fromPeerId: String?) {
        guard let engine else { return }

        // Deduplicate retries from unstable wireless links
        if processedActionIds.contains(actionId) {
            if let fromPeerId {
                activeTransport?.send(.actionAck(actionId: actionId, accepted: true), to: fromPeerId)
                activeTransport?.send(.stateSync(engine.viewState(for: seat)), to: fromPeerId)
            }
            return
        }

        let accepted = engine.perform(action: action, by: seat)
        if accepted {
            recordProcessedAction(actionId)
        }

        if let fromPeerId {
            activeTransport?.send(.actionAck(actionId: actionId, accepted: accepted), to: fromPeerId)
        }

        if accepted {
            syncAllSeatsFromHost()
            scheduleHostAutomation()
        }
    }

    private func recordProcessedAction(_ id: UUID) {
        processedActionIds.insert(id)
        processedActionOrder.append(id)
        if processedActionOrder.count > 256 {
            let evicted = processedActionOrder.removeFirst()
            processedActionIds.remove(evicted)
        }
    }

    private func syncAllSeatsFromHost() {
        guard let engine else { return }

        // Persist crash-recovery checkpoint atomically after every state transition
        if engine.isMatchEnded {
            MatchCheckpointStore.clear()
            savedHostSession = nil
        } else {
            let saved = SavedHostSession(roomSnapshot: roomSnapshot, engineCheckpoint: engine.exportCheckpoint())
            MatchCheckpointStore.save(saved)
            savedHostSession = saved
        }

        // Update Host's own view
        self.viewState = engine.viewState(for: localSeat)
        self.lastAppliedStateVersion = engine.stateVersion

        // Send sanitized per-seat PlayerViewState privately to each connected remote human peer
        for seat in roomSnapshot.seats where seat.seat != localSeat && seat.isConnected && !seat.isAI {
            if let peerId = seat.peerId {
                let privateView = engine.viewState(for: seat.seat)
                activeTransport?.send(.stateSync(privateView), to: peerId)
            }
        }
    }

    private func scheduleHostAutomation() {
        aiLoopTask?.cancel()
        timeoutTask?.cancel()
        guard let engine, !engine.isRoundEnded, !engine.isMatchEnded else { return }

        let awaiting = engine.seatsAwaitingAction()

        // Drive any awaiting AI seats (including temporary AI takeover seats after grace period)
        let aiSeats = awaiting.filter { roomSnapshot.seats[$0].isAI }
        if !aiSeats.isEmpty {
            aiLoopTask = Task { [weak self] in
                try? await Task.sleep(for: .milliseconds(520))
                guard !Task.isCancelled, let self, let engine = self.engine else { return }
                let stillAwaiting = engine.seatsAwaitingAction().filter { self.roomSnapshot.seats[$0].isAI }
                for seat in stillAwaiting {
                    let view = engine.viewState(for: seat)
                    let action = MahjongAI.chooseAction(for: view)
                    _ = engine.perform(action: action, by: seat)
                    if engine.isRoundEnded || engine.isMatchEnded { break }
                }
                self.syncAllSeatsFromHost()
                self.scheduleHostAutomation()
            }
        }

        // Schedule turn timeout auto-action if configured
        let timeoutSeconds = roomSnapshot.ruleConfig.turnTimeoutSeconds
        let humanSeats = awaiting.filter { !roomSnapshot.seats[$0].isAI && roomSnapshot.seats[$0].isConnected }
        if timeoutSeconds > 0 && !humanSeats.isEmpty {
            timeoutTask = Task { [weak self] in
                try? await Task.sleep(for: .seconds(timeoutSeconds + 1))
                guard !Task.isCancelled, let self, let engine = self.engine else { return }
                for seat in engine.seatsAwaitingAction() where !self.roomSnapshot.seats[seat].isAI && self.roomSnapshot.seats[seat].isConnected {
                    let view = engine.viewState(for: seat)
                    let fallback: PlayerAction
                    if view.legalActions.canPass {
                        fallback = .pass
                    } else if view.legalActions.canDiscard {
                        let forbidden = Set(view.legalActions.forbiddenDiscardKinds)
                        let tile = view.myHand.last { !forbidden.contains($0.kind) } ?? view.myHand.last!
                        fallback = .discard(tileId: tile.id)
                    } else {
                        fallback = .pass
                    }
                    _ = engine.perform(action: fallback, by: seat)
                }
                self.syncAllSeatsFromHost()
                self.scheduleHostAutomation()
            }
        }
    }

    // MARK: - 3-Second Heartbeat & 15-Second Grace Takeover

    private func startHeartbeatLoop() {
        heartbeatTask?.cancel()
        lastHeartbeatAckAt = Date()
        heartbeatTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(3))
                guard !Task.isCancelled, let self, let transport = self.activeTransport else { break }
                transport.broadcast(.heartbeat(timestamp: Date().timeIntervalSince1970))
                if !self.isHost && self.screen == .game {
                    let elapsed = Date().timeIntervalSince(self.lastHeartbeatAckAt)
                    if elapsed > 8 {
                        self.reconnectNotice = "訊號不穩，正在重新同步房主狀態…"
                        transport.broadcast(.requestStateSync(peerId: transport.localPeerId))
                    }
                }
            }
        }
    }

    private func scheduleGraceTakeover(forSeat seat: Int, peerId: String) {
        graceTasksBySeat[seat]?.cancel()
        let originalName = roomSnapshot.seats[seat].originalHumanName ?? roomSnapshot.seats[seat].name
        reconnectNotice = "\(originalName) 暫時斷線，等待 15 秒重連中…"

        graceTasksBySeat[seat] = Task { [weak self] in
            try? await Task.sleep(for: .seconds(15))
            guard !Task.isCancelled, let self else { return }
            guard !self.roomSnapshot.seats[seat].isConnected else { return }

            // Grace period elapsed: temporarily delegate to AI while KEEPING peerId bound for instant seat reclaim!
            self.roomSnapshot.seats[seat].isAI = true
            self.roomSnapshot.seats[seat].isTemporarilyAITakeover = true
            self.roomSnapshot.seats[seat].name = "\(originalName) (AI暫代)"
            self.engine?.updatePlayer(seat: seat, name: self.roomSnapshot.seats[seat].name, isAI: true, isConnected: false)
            self.reconnectNotice = "\(originalName) 暫由 AI 代打（隨時重連即可接手）"
            self.syncAllSeatsFromHost()
            self.scheduleHostAutomation()
        }
    }

    // MARK: - Transport Binding & Incoming Messages

    private func bindTransport(_ transport: GameTransport) {
        self.activeTransport = transport

        transport.onStatusChanged = { [weak self] status in
            self?.statusBanner = status
        }

        transport.onError = { [weak self] message in
            self?.errorMessage = message
        }

        transport.onPeerConnected = { [weak self] peerId, displayName in
            guard let self, self.isHost else { return }
            self.assignOrReclaimRemotePeer(peerId: peerId, displayName: displayName)
            self.broadcastLobbySnapshot()
        }

        transport.onPeerDisconnected = { [weak self] peerId in
            guard let self else { return }
            if self.isHost, let seat = self.seatByPeerId[peerId] {
                if self.roomSnapshot.isMatchStarted {
                    // Keep peerId -> seat mapping intact so the player can seamlessly reclaim their exact seat!
                    self.roomSnapshot.seats[seat].isConnected = false
                    self.engine?.updatePlayer(seat: seat, isConnected: false)
                    self.syncAllSeatsFromHost()
                    self.scheduleGraceTakeover(forSeat: seat, peerId: peerId)
                } else {
                    self.seatByPeerId.removeValue(forKey: peerId)
                    self.roomSnapshot.seats[seat] = self.defaultAISeat(seat: seat)
                    self.broadcastLobbySnapshot()
                }
            }
        }

        transport.onReceiveEnvelope = { [weak self] envelope, fromPeerId in
            self?.handleEnvelope(envelope, fromPeerId: fromPeerId)
        }
    }

    private func handleEnvelope(_ envelope: NetworkEnvelope, fromPeerId: String) {
        switch envelope {
        case let .hello(peerId, displayName):
            if isHost {
                assignOrReclaimRemotePeer(peerId: peerId, displayName: displayName)
                broadcastLobbySnapshot()
                if roomSnapshot.isMatchStarted, let seat = seatByPeerId[peerId], let engine {
                    activeTransport?.send(.stateSync(engine.viewState(for: seat)), to: peerId)
                }
            }

        case let .requestStateSync(peerId):
            if isHost, let seat = seatByPeerId[peerId] {
                activeTransport?.send(.roomSnapshot(roomSnapshot), to: peerId)
                if let engine {
                    activeTransport?.send(.stateSync(engine.viewState(for: seat)), to: peerId)
                }
            }

        case let .roomSnapshot(snapshot):
            if !isHost {
                self.roomSnapshot = snapshot
                if let myId = activeTransport?.localPeerId,
                   let mySeat = snapshot.seats.first(where: { $0.peerId == myId })?.seat {
                    self.localSeat = mySeat
                }
                if snapshot.isMatchStarted && screen != .game {
                    screen = .game
                }
            }

        case let .updateRuleConfig(config):
            if !isHost {
                roomSnapshot.ruleConfig = config
            }

        case let .setReady(seat, isReady):
            if isHost, (0..<4).contains(seat) {
                roomSnapshot.seats[seat].isReady = isReady
                broadcastLobbySnapshot()
            }

        case let .stateSync(privateView):
            if !isHost {
                // Drop stale out-of-order snapshots (allow reset when stateVersion == 1 for new match)
                if privateView.stateVersion > 1 && privateView.stateVersion < lastAppliedStateVersion {
                    return
                }
                self.lastAppliedStateVersion = privateView.stateVersion
                self.localSeat = privateView.viewerSeat
                self.viewState = privateView
                self.lastHeartbeatAckAt = Date()
                self.reconnectNotice = nil
                self.pendingGuestAction = nil
                self.pendingActionRetryTask?.cancel()
                if screen != .game {
                    screen = .game
                }
            }

        case let .actionAck(actionId, _):
            if !isHost && pendingGuestAction?.id == actionId {
                pendingGuestAction = nil
                pendingActionRetryTask?.cancel()
            }

        case let .playerAction(actionId, seat, action):
            if isHost {
                if seatByPeerId[fromPeerId] == seat || roomSnapshot.seats[seat].peerId == fromPeerId {
                    applyHostAction(actionId: actionId, action: action, seat: seat, fromPeerId: fromPeerId)
                }
            }

        case .requestNextRound:
            if isHost {
                requestNextRound()
            }

        case let .quickChat(_, senderName, message):
            showChat("\(senderName)：\(message)")

        case let .heartbeat(ts):
            activeTransport?.send(.heartbeatAck(timestamp: ts), to: fromPeerId)

        case .heartbeatAck:
            lastHeartbeatAckAt = Date()
            if !isHost && reconnectNotice != nil {
                reconnectNotice = nil
            }
        }
    }

    private func defaultAISeat(seat: Int) -> LobbySeat {
        let botNames = ["電腦・阿東", "電腦・陳生", "電腦・芳姐", "電腦・發哥"]
        return LobbySeat(
            seat: seat,
            peerId: nil,
            name: botNames[seat % botNames.count],
            originalHumanName: nil,
            isHost: false,
            isAI: true,
            isTemporarilyAITakeover: false,
            isReady: true,
            isConnected: true
        )
    }

    private func initHostLobby(code: String, mode: MultiplayerMode, localPeerId: String) {
        seatByPeerId = [localPeerId: 0]
        localSeat = 0
        // Default 3 AI bots in seats 1..3; joining humans automatically kick an AI seat!
        var seats = (0..<4).map { defaultAISeat(seat: $0) }
        seats[0] = LobbySeat(
            seat: 0,
            peerId: localPeerId,
            name: playerName,
            originalHumanName: playerName,
            isHost: true,
            isAI: false,
            isReady: true,
            isConnected: true
        )
        roomSnapshot = RoomSnapshot(
            roomCode: code,
            mode: mode,
            ruleConfig: roomSnapshot.ruleConfig,
            seats: seats,
            isMatchStarted: false
        )
    }

    /// Assigns a new seat in lobby (automatically kicking an AI seat!) OR seamlessly reclaims a disconnected human's exact seat mid-match!
    private func assignOrReclaimRemotePeer(peerId: String, displayName: String) {
        if let existingSeat = seatByPeerId[peerId] {
            graceTasksBySeat[existingSeat]?.cancel()
            graceTasksBySeat.removeValue(forKey: existingSeat)

            let restoredName = roomSnapshot.seats[existingSeat].originalHumanName ?? displayName
            roomSnapshot.seats[existingSeat].name = restoredName
            roomSnapshot.seats[existingSeat].isAI = false
            roomSnapshot.seats[existingSeat].isTemporarilyAITakeover = false
            roomSnapshot.seats[existingSeat].isConnected = true

            if roomSnapshot.isMatchStarted {
                engine?.updatePlayer(seat: existingSeat, name: restoredName, isAI: false, isConnected: true)
                reconnectNotice = "\(restoredName) 已重新連線並接回座位！"
                syncAllSeatsFromHost()
                scheduleHostAutomation()
                Task {
                    try? await Task.sleep(for: .seconds(3))
                    if self.reconnectNotice == "\(restoredName) 已重新連線並接回座位！" {
                        self.reconnectNotice = nil
                    }
                }
            }
            return
        }

        // Reject new peers once match has started
        guard !roomSnapshot.isMatchStarted else { return }
        // Find an empty seat OR automatically kick an AI bot seat for the joining human player
        guard let targetIdx = roomSnapshot.seats.firstIndex(where: { !$0.isHost && ($0.isAI || !$0.isConnected) }) else {
            return
        }
        seatByPeerId[peerId] = targetIdx
        roomSnapshot.seats[targetIdx] = LobbySeat(
            seat: targetIdx,
            peerId: peerId,
            name: displayName,
            originalHumanName: displayName,
            isHost: false,
            isAI: false,
            isReady: true,
            isConnected: true
        )
    }

    private func broadcastLobbySnapshot() {
        activeTransport?.broadcast(.roomSnapshot(roomSnapshot))
    }

    private func showChat(_ text: String) {
        chatBanner = text
        Task {
            try? await Task.sleep(for: .seconds(3.5))
            if self.chatBanner == text {
                self.chatBanner = nil
            }
        }
    }

    private func teardownAll(clearCheckpoint: Bool) {
        aiLoopTask?.cancel()
        aiLoopTask = nil
        timeoutTask?.cancel()
        timeoutTask = nil
        heartbeatTask?.cancel()
        heartbeatTask = nil
        pendingActionRetryTask?.cancel()
        pendingActionRetryTask = nil
        pendingGuestAction = nil
        for (_, task) in graceTasksBySeat { task.cancel() }
        graceTasksBySeat.removeAll()

        activeTransport?.disconnect()
        activeTransport = nil
        multipeer = nil
        webSocket = nil
        engine = nil
        viewState = nil
        seatByPeerId.removeAll()
        processedActionIds.removeAll()
        processedActionOrder.removeAll()
        lastAppliedStateVersion = 0
        statusBanner = nil
        errorMessage = nil
        reconnectNotice = nil

        if clearCheckpoint {
            MatchCheckpointStore.clear()
            savedHostSession = nil
        }
    }

    private func ruleSummaryText(_ config: RuleConfig) -> String {
        let flowerStr = config.useFlowers ? "花牌144張" : "無花136張"
        let streakStr = config.allowDealerStreak ? "連莊" : "無連莊"
        return "\(flowerStr)・\(streakStr)・三番起糊"
    }
}
