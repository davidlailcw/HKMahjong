import Foundation

/// Type of declared meld (明章 / 槓子).
/// Per 香港麻雀總例:
/// - 暗槓的四張牌會全部公開直至該局完結
/// - 暗槓不算包牌觸發來源
/// - 坎坎糊 (四暗坎) 不可有任何槓
public enum MeldKind: String, Codable, Hashable, Sendable {
    case chow          // 上 (明順)
    case pong          // 碰 (明坎)
    case exposedKong   // 大明槓 (鳴取對手捨牌)
    case addedKong     // 加槓 (明坎加摸到第四張)
    case concealedKong // 暗槓 (暗手四張開槓)

    public var isKong: Bool {
        switch self {
        case .exposedKong, .addedKong, .concealedKong: return true
        default: return false
        }
    }

    public var isPungOrKong: Bool {
        self != .chow
    }

    public var isChow: Bool {
        self == .chow
    }

    /// True if this meld breaks 門前清 (無花規則限定: 吃/碰/任何槓皆破門清).
    public var breaksMenQianQing: Bool {
        true
    }

    /// True if this meld was formed from another player's discard (for 包牌 tracking).
    public var isFromOpponentDiscard: Bool {
        switch self {
        case .chow, .pong, .exposedKong: return true
        case .addedKong, .concealedKong: return false
        }
    }

    public var chineseName: String {
        switch self {
        case .chow: return "上"
        case .pong: return "碰"
        case .exposedKong: return "明槓"
        case .addedKong: return "加槓"
        case .concealedKong: return "暗槓"
        }
    }
}

/// A declared meld placed on the player's table corner (暗手左下方).
public struct Meld: Identifiable, Codable, Hashable, Sendable {
    public let id: UUID
    public var kind: MeldKind
    public var tiles: [Tile]
    public let calledTile: Tile?
    public let fromSeat: Int?

    public init(
        id: UUID = UUID(),
        kind: MeldKind,
        tiles: [Tile],
        calledTile: Tile? = nil,
        fromSeat: Int? = nil
    ) {
        self.id = id
        self.kind = kind
        self.tiles = tiles.sorted()
        self.calledTile = calledTile
        self.fromSeat = fromSeat
    }

    /// Representative kind (first sorted tile, e.g. lowest rank for chow or the triplet kind).
    public var primaryKind: TileKind {
        tiles[0].kind
    }

    public var allKinds: [TileKind] {
        tiles.map(\.kind)
    }

    public var isDragonMeld: Bool {
        if case .dragon = primaryKind { return true }
        return false
    }

    public var isWindMeld: Bool {
        if case .wind = primaryKind { return true }
        return false
    }
}

/// Configurable rule options derived from 香港麻雀協會《香港麻雀總例》.
public struct RuleConfig: Codable, Hashable, Sendable {
    /// true = 花牌規則 (144張); false = 無花規則 (136張, 啟用門前清).
    public var useFlowers: Bool
    /// false = 協會初賽/複賽標準 (不設連莊, 固定16局); true = 協會決賽標準 (莊家食糊連莊, 流局不連莊).
    public var allowDealerStreak: Bool
    /// Minimum fan to win (總例標準: 三番起糊).
    public var minFan: Int
    /// Maximum fan cap / limit hand value (總例標準: 十番上限 / 例牌十番).
    public var maxFan: Int
    /// Number of wind rounds (1 = 東圈4局, 4 = 東南西北四圈16局).
    public var totalWindRounds: Int
    /// Fill empty seats with AI bots when starting with fewer than 4 human players.
    public var fillWithAI: Bool
    /// Seconds allowed per decision (0 = unlimited).
    public var turnTimeoutSeconds: Int

    public init(
        useFlowers: Bool = true,
        allowDealerStreak: Bool = false,
        minFan: Int = 3,
        maxFan: Int = 10,
        totalWindRounds: Int = 4,
        fillWithAI: Bool = true,
        turnTimeoutSeconds: Int = 20
    ) {
        self.useFlowers = useFlowers
        self.allowDealerStreak = allowDealerStreak
        self.minFan = minFan
        self.maxFan = maxFan
        self.totalWindRounds = totalWindRounds
        self.fillWithAI = fillWithAI
        self.turnTimeoutSeconds = turnTimeoutSeconds
    }

    public static let hkmaWithFlowers = RuleConfig(useFlowers: true, allowDealerStreak: false)
    public static let hkmaNoFlowers = RuleConfig(useFlowers: false, allowDealerStreak: false)
    public static let hkmaFinals = RuleConfig(useFlowers: true, allowDealerStreak: true)
}
