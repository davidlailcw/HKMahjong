import Foundation
import HKMahjongEngine

/// Wire protocol messages exchanged with the HKMahjong Node.js/TypeScript WebSocket Room Server.
private struct ServerPacket: Codable {
    var type: String
    var roomCode: String?
    var peerId: String?
    var displayName: String?
    var isPublic: Bool?
    var isHost: Bool?
    var targetPeerId: String?
    var fromPeerId: String?
    var payloadBase64: String?
    var ruleSummary: String?
    var message: String?
    var peers: [PeerDescriptor]?
    var rooms: [PublicRoomListing]?
}

public struct PeerDescriptor: Codable, Hashable, Sendable {
    public let peerId: String
    public let displayName: String
    public let isHost: Bool
}

public struct PublicRoomListing: Identifiable, Codable, Hashable, Sendable {
    public var id: String { roomCode }
    public let roomCode: String
    public let hostName: String
    public let playerCount: Int
    public let ruleSummary: String
}

/// Online multiplayer transport using native `URLSessionWebSocketTask`.
/// Supports 6-digit room codes, public lobby browser, quick match, and private per-seat routing.
@MainActor
public final class WebSocketTransport: GameTransport, ObservableObject {

    public let localPeerId: String = DeviceIdentity.stablePlayerId
    public private(set) var isHost: Bool = false

    @Published public private(set) var roomCode: String = ""
    @Published public private(set) var isConnected: Bool = false
    @Published public private(set) var publicRooms: [PublicRoomListing] = []
    @Published public private(set) var statusMessage: String = "未連線"

    public var onPeerConnected: ((String, String) -> Void)?
    public var onPeerDisconnected: ((String) -> Void)?
    public var onReceiveEnvelope: ((NetworkEnvelope, String) -> Void)?
    public var onStatusChanged: ((String) -> Void)?
    public var onError: ((String) -> Void)?
    public var onRoomJoined: ((_ roomCode: String, _ isHost: Bool, _ existingPeers: [PeerDescriptor]) -> Void)?

    private var socketTask: URLSessionWebSocketTask?
    private var receiveTask: Task<Void, Never>?
    private var pingTask: Task<Void, Never>?
    private var serverURL: URL
    private let displayName: String

    public init(serverURLString: String, displayName: String) {
        self.serverURL = URL(string: serverURLString) ?? URL(string: "ws://127.0.0.1:8080")!
        self.displayName = displayName
    }

    public func updateServerURL(_ urlString: String) {
        if let url = URL(string: urlString) {
            self.serverURL = url
        }
    }

    // MARK: - Room Actions

    public func connectIfNeeded() {
        guard socketTask == nil else { return }
        let session = URLSession(configuration: .default)
        let task = session.webSocketTask(with: serverURL)
        self.socketTask = task
        task.resume()
        isConnected = true
        updateStatus("已連線至網上伺服器")

        startReceiveLoop()
        startHeartbeat()
    }

    public func createRoom(isPublic: Bool, ruleSummary: String) {
        connectIfNeeded()
        sendPacket(ServerPacket(
            type: "create_room",
            peerId: localPeerId,
            displayName: displayName,
            isPublic: isPublic,
            ruleSummary: ruleSummary
        ))
        updateStatus("正在建立網上房間…")
    }

    public func joinRoom(code: String) {
        connectIfNeeded()
        sendPacket(ServerPacket(
            type: "join_room",
            roomCode: code.trimmingCharacters(in: .whitespacesAndNewlines).uppercased(),
            peerId: localPeerId,
            displayName: displayName
        ))
        updateStatus("正在加入房間 \(code)…")
    }

    public func quickMatch(ruleSummary: String) {
        connectIfNeeded()
        sendPacket(ServerPacket(
            type: "quick_match",
            peerId: localPeerId,
            displayName: displayName,
            ruleSummary: ruleSummary
        ))
        updateStatus("正在快速配對網上房間…")
    }

    public func fetchPublicRooms() {
        connectIfNeeded()
        sendPacket(ServerPacket(type: "list_rooms", peerId: localPeerId))
    }

    // MARK: - GameTransport

    public func send(_ envelope: NetworkEnvelope, to peerId: String) {
        guard let data = try? envelope.encoded() else { return }
        sendPacket(ServerPacket(
            type: "relay",
            roomCode: roomCode,
            peerId: localPeerId,
            targetPeerId: peerId,
            payloadBase64: data.base64EncodedString()
        ))
    }

    public func broadcast(_ envelope: NetworkEnvelope) {
        guard let data = try? envelope.encoded() else { return }
        sendPacket(ServerPacket(
            type: "broadcast",
            roomCode: roomCode,
            peerId: localPeerId,
            payloadBase64: data.base64EncodedString()
        ))
    }

    public func disconnect() {
        pingTask?.cancel()
        pingTask = nil
        receiveTask?.cancel()
        receiveTask = nil
        socketTask?.cancel(with: .goingAway, reason: nil)
        socketTask = nil
        isConnected = false
        roomCode = ""
        isHost = false
        updateStatus("未連線")
    }

    // MARK: - Internal Socket IO

    private func sendPacket(_ packet: ServerPacket) {
        guard let socketTask,
              let data = try? JSONEncoder().encode(packet),
              let text = String(data: data, encoding: .utf8) else { return }
        socketTask.send(.string(text)) { [weak self] error in
            if let error {
                Task { @MainActor in
                    self?.onError?("網上連線傳送錯誤：\(error.localizedDescription)")
                }
            }
        }
    }

    private func startReceiveLoop() {
        receiveTask?.cancel()
        receiveTask = Task { [weak self] in
            while !Task.isCancelled {
                guard let self, let task = self.socketTask else { break }
                do {
                    let message = try await task.receive()
                    switch message {
                    case let .string(text):
                        if let data = text.data(using: .utf8) {
                            self.handleServerData(data)
                        }
                    case let .data(data):
                        self.handleServerData(data)
                    @unknown default:
                        break
                    }
                } catch {
                    if !Task.isCancelled {
                        self.isConnected = false
                        self.updateStatus("已與伺服器斷線")
                        self.onError?("與網上伺服器斷線：\(error.localizedDescription)")
                    }
                    break
                }
            }
        }
    }

    private func startHeartbeat() {
        pingTask?.cancel()
        pingTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                guard let self, let task = self.socketTask else { break }
                task.sendPing { _ in }
            }
        }
    }

    private func handleServerData(_ data: Data) {
        guard let packet = try? JSONDecoder().decode(ServerPacket.self, from: data) else { return }

        switch packet.type {
        case "room_joined":
            self.roomCode = packet.roomCode ?? ""
            self.isHost = packet.isHost ?? false
            self.updateStatus("已加入網上房間 \(self.roomCode)")
            self.onRoomJoined?(self.roomCode, self.isHost, packet.peers ?? [])

        case "peer_joined":
            if let pid = packet.peerId, pid != localPeerId {
                self.onPeerConnected?(pid, packet.displayName ?? "雀友")
            }

        case "peer_left":
            if let pid = packet.peerId {
                self.onPeerDisconnected?(pid)
            }

        case "host_migrated":
            if packet.peerId == localPeerId {
                self.isHost = true
                self.updateStatus("你已接任成為房主")
            }

        case "rooms_list":
            self.publicRooms = packet.rooms ?? []

        case "relay":
            if let fromId = packet.fromPeerId,
               let b64 = packet.payloadBase64,
               let raw = Data(base64Encoded: b64),
               let envelope = try? NetworkEnvelope.decoded(from: raw) {
                self.onReceiveEnvelope?(envelope, fromId)
            }

        case "error":
            self.onError?(packet.message ?? "網上伺服器回報錯誤")

        default:
            break
        }
    }

    private func updateStatus(_ text: String) {
        statusMessage = text
        onStatusChanged?(text)
    }
}
