import Foundation
import MultipeerConnectivity
import HKMahjongEngine

/// Stable device identity & persisted MCPeerID helper (prevents Bonjour ghost peer bugs on reconnect).
public enum DeviceIdentity {
    private static let playerIdKey = "hkmj.stablePlayerId"
    private static let mcPeerDataKey = "hkmj.persistedMCPeerID"
    private static let mcPeerNameKey = "hkmj.persistedMCPeerName"

    /// Stable UUID persisted in UserDefaults so a reconnecting iPhone always reclaims its exact seat.
    public static var stablePlayerId: String {
        if let existing = UserDefaults.standard.string(forKey: playerIdKey), !existing.isEmpty {
            return existing
        }
        let created = UUID().uuidString
        UserDefaults.standard.set(created, forKey: playerIdKey)
        return created
    }

    /// Reuses an archived `MCPeerID` for the same displayName per Apple MultipeerConnectivity best practices.
    public static func persistedMCPeerID(displayName: String) -> MCPeerID {
        let sanitized = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
        let finalName = sanitized.isEmpty ? "雀友" : String(sanitized.prefix(24))
        let defaults = UserDefaults.standard

        if defaults.string(forKey: mcPeerNameKey) == finalName,
           let data = defaults.data(forKey: mcPeerDataKey),
           let archived = try? NSKeyedUnarchiver.unarchivedObject(ofClass: MCPeerID.self, from: data) {
            return archived
        }

        let fresh = MCPeerID(displayName: finalName)
        if let encoded = try? NSKeyedArchiver.archivedData(withRootObject: fresh, requiringSecureCoding: true) {
            defaults.set(encoded, forKey: mcPeerDataKey)
            defaults.set(finalName, forKey: mcPeerNameKey)
        }
        return fresh
    }
}

/// Supported play & multiplayer connection modes.
public enum MultiplayerMode: String, Codable, Hashable, CaseIterable, Sendable {
    case offline = "單機對戰"
    case bluetoothLAN = "藍牙 / 區域網"
    case onlineWebSocket = "網上房間對戰"
    case gameCenter = "Game Center"

    public var subtitle: String {
        switch self {
        case .offline: return "與智能 AI 練習港式麻雀"
        case .bluetoothLAN: return "免網絡，飛行模式開 Wi-Fi＋藍牙直連開檯"
        case .onlineWebSocket: return "輸入 6 位房間碼或快速配對網上開檯"
        case .gameCenter: return "透過 Apple Game Center 邀請好友對戰"
        }
    }

    public var systemImage: String {
        switch self {
        case .offline: return "cpu"
        case .bluetoothLAN: return "dot.radiowaves.left.and.right"
        case .onlineWebSocket: return "globe.asia.australia"
        case .gameCenter: return "gamecontroller.fill"
        }
    }
}

/// Seat metadata inside the pre-game lobby and active match.
public struct LobbySeat: Identifiable, Codable, Hashable, Sendable {
    public var id: Int { seat }
    public let seat: Int
    public var peerId: String?
    public var name: String
    /// Original human player name preserved if AI temporarily takes over during a disconnect.
    public var originalHumanName: String?
    public var isHost: Bool
    public var isAI: Bool
    public var isTemporarilyAITakeover: Bool
    public var isReady: Bool
    public var isConnected: Bool

    public init(
        seat: Int,
        peerId: String?,
        name: String,
        originalHumanName: String? = nil,
        isHost: Bool,
        isAI: Bool,
        isTemporarilyAITakeover: Bool = false,
        isReady: Bool,
        isConnected: Bool
    ) {
        self.seat = seat
        self.peerId = peerId
        self.name = name
        self.originalHumanName = originalHumanName
        self.isHost = isHost
        self.isAI = isAI
        self.isTemporarilyAITakeover = isTemporarilyAITakeover
        self.isReady = isReady
        self.isConnected = isConnected
    }

    public var wind: Wind {
        Wind(rawValue: seat) ?? .east
    }

    public static func empty(seat: Int) -> LobbySeat {
        LobbySeat(
            seat: seat,
            peerId: nil,
            name: "等待加入…",
            originalHumanName: nil,
            isHost: false,
            isAI: false,
            isTemporarilyAITakeover: false,
            isReady: false,
            isConnected: false
        )
    }
}

/// Full lobby state synchronized from Host to Guests before and during a match.
public struct RoomSnapshot: Codable, Hashable, Sendable {
    public var roomCode: String
    public var mode: MultiplayerMode
    public var ruleConfig: RuleConfig
    public var seats: [LobbySeat]
    public var isMatchStarted: Bool
}

/// Unified JSON wire message exchanged across MultipeerConnectivity, GameKit, and WebSocket.
public enum NetworkEnvelope: Codable, Sendable {
    case hello(peerId: String, displayName: String)
    case roomSnapshot(RoomSnapshot)
    case updateRuleConfig(RuleConfig)
    case setReady(seat: Int, isReady: Bool)
    case stateSync(PlayerViewState)
    case requestStateSync(peerId: String)
    /// Includes unique `actionId` for Host-side idempotency & Guest retry safety.
    case playerAction(actionId: UUID, seat: Int, action: PlayerAction)
    case actionAck(actionId: UUID, accepted: Bool)
    case requestNextRound(seat: Int)
    case quickChat(seat: Int, senderName: String, message: String)
    case heartbeat(timestamp: TimeInterval)
    case heartbeatAck(timestamp: TimeInterval)

    public func encoded() throws -> Data {
        try JSONEncoder().encode(self)
    }

    public static func decoded(from data: Data) throws -> NetworkEnvelope {
        try JSONDecoder().decode(NetworkEnvelope.self, from: data)
    }
}

/// Discovered nearby Bluetooth/AWDL host shown in the local lobby browser.
public struct DiscoveredNearbyHost: Identifiable, Hashable, Sendable {
    public let id: String
    public let displayName: String
    public let roomTitle: String
    public let playerCountText: String
    public let ruleSummary: String
    public let isReconnectOnly: Bool
}

/// Persisted Host session checkpoint enabling full crash recovery mid-flight.
public struct SavedHostSession: Codable, Sendable {
    public let roomSnapshot: RoomSnapshot
    public let engineCheckpoint: GameEngine.EngineCheckpoint
    public let savedAt: Date

    public init(roomSnapshot: RoomSnapshot, engineCheckpoint: GameEngine.EngineCheckpoint, savedAt: Date = Date()) {
        self.roomSnapshot = roomSnapshot
        self.engineCheckpoint = engineCheckpoint
        self.savedAt = savedAt
    }
}

/// Atomic file store for Host match checkpoints in Application Support.
public enum MatchCheckpointStore {
    private static var fileURL: URL? {
        guard let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
            return nil
        }
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("hkmahjong_host_checkpoint.json")
    }

    public static func save(_ session: SavedHostSession) {
        guard let url = fileURL else { return }
        if let data = try? JSONEncoder().encode(session) {
            try? data.write(to: url, options: .atomic)
        }
    }

    public static func load() -> SavedHostSession? {
        guard let url = fileURL,
              let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode(SavedHostSession.self, from: data) else {
            return nil
        }
        return decoded
    }

    public static func clear() {
        guard let url = fileURL else { return }
        try? FileManager.default.removeItem(at: url)
    }
}

/// Common abstraction over Bluetooth/AWDL, Game Center, and Online WebSocket transports.
@MainActor
public protocol GameTransport: AnyObject {
    var localPeerId: String { get }
    var isHost: Bool { get }
    var onPeerConnected: ((_ peerId: String, _ displayName: String) -> Void)? { get set }
    var onPeerDisconnected: ((_ peerId: String) -> Void)? { get set }
    var onReceiveEnvelope: ((_ envelope: NetworkEnvelope, _ fromPeerId: String) -> Void)? { get set }
    var onStatusChanged: ((_ status: String) -> Void)? { get set }
    var onError: ((_ message: String) -> Void)? { get set }

    func send(_ envelope: NetworkEnvelope, to peerId: String)
    func broadcast(_ envelope: NetworkEnvelope)
    func disconnect()
}
