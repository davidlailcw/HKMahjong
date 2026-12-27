import Foundation

/// Three number tile suits (數牌): 萬子 (Characters), 筒子 (Dots), 索子 (Bamboo).
public enum Suit: Int, Codable, CaseIterable, Hashable, Comparable, Sendable {
    case wan = 0   // 萬
    case tong = 1  // 筒
    case sok = 2   // 索

    public static func < (lhs: Suit, rhs: Suit) -> Bool {
        lhs.rawValue < rhs.rawValue
    }

    public var chineseName: String {
        switch self {
        case .wan: return "萬"
        case .tong: return "筒"
        case .sok: return "索"
        }
    }
}

/// Four winds (風牌), ordered counter-clockwise: 東 → 南 → 西 → 北.
public enum Wind: Int, Codable, CaseIterable, Hashable, Comparable, Sendable {
    case east = 0
    case south = 1
    case west = 2
    case north = 3

    public static func < (lhs: Wind, rhs: Wind) -> Bool {
        lhs.rawValue < rhs.rawValue
    }

    public var next: Wind {
        Wind(rawValue: (rawValue + 1) % 4)!
    }

    /// Seat number matching flower tiles (1=東, 2=南, 3=西, 4=北).
    public var flowerNumber: Int {
        rawValue + 1
    }

    public var chineseName: String {
        switch self {
        case .east: return "東"
        case .south: return "南"
        case .west: return "西"
        case .north: return "北"
        }
    }
}

/// Three dragons (三元牌): 中, 發, 白.
public enum Dragon: Int, Codable, CaseIterable, Hashable, Comparable, Sendable {
    case red = 0    // 紅中
    case green = 1  // 發財
    case white = 2  // 白板

    public static func < (lhs: Dragon, rhs: Dragon) -> Bool {
        lhs.rawValue < rhs.rawValue
    }

    public var chineseName: String {
        switch self {
        case .red: return "中"
        case .green: return "發"
        case .white: return "白"
        }
    }
}

/// Flower tile group: 四季牌 (Seasons) vs 四花牌 (Plants).
public enum FlowerGroup: Int, Codable, CaseIterable, Hashable, Sendable {
    case seasons = 0  // 春夏秋冬
    case plants = 1   // 梅蘭菊竹
}

/// Eight flower tiles (花牌), used in 144-tile 花牌規則.
public enum FlowerKind: Int, Codable, CaseIterable, Hashable, Comparable, Sendable {
    case spring = 0  // 1 春 (東)
    case summer = 1  // 2 夏 (南)
    case autumn = 2  // 3 秋 (西)
    case winter = 3  // 4 冬 (北)
    case plum = 4    // 1 梅 (東)
    case orchid = 5  // 2 蘭 (南)
    case chrysanthemum = 6 // 3 菊 (西)
    case bamboo = 7  // 4 竹 (北)

    public static func < (lhs: FlowerKind, rhs: FlowerKind) -> Bool {
        lhs.rawValue < rhs.rawValue
    }

    public var group: FlowerGroup {
        rawValue < 4 ? .seasons : .plants
    }

    /// Corresponding seat number (1=東, 2=南, 3=西, 4=北).
    public var seatNumber: Int {
        (rawValue % 4) + 1
    }

    public var chineseName: String {
        switch self {
        case .spring: return "春"
        case .summer: return "夏"
        case .autumn: return "秋"
        case .winter: return "冬"
        case .plum: return "梅"
        case .orchid: return "蘭"
        case .chrysanthemum: return "菊"
        case .bamboo: return "竹"
        }
    }
}

/// Canonical tile kind (34 standard kinds + 8 flower kinds = 42 total kinds).
public enum TileKind: Codable, Hashable, Comparable, Sendable {
    case suit(Suit, Int) // rank 1...9
    case wind(Wind)
    case dragon(Dragon)
    case flower(FlowerKind)

    /// Deterministic sort index for hand sorting: 萬(0..8), 筒(9..17), 索(18..26), 風(27..30), 三元(31..33), 花(34..41).
    public var sortIndex: Int {
        switch self {
        case let .suit(suit, rank):
            return suit.rawValue * 9 + (rank - 1)
        case let .wind(wind):
            return 27 + wind.rawValue
        case let .dragon(dragon):
            return 31 + dragon.rawValue
        case let .flower(flower):
            return 34 + flower.rawValue
        }
    }

    public static func < (lhs: TileKind, rhs: TileKind) -> Bool {
        lhs.sortIndex < rhs.sortIndex
    }

    public var suitValue: Suit? {
        if case let .suit(suit, _) = self { return suit }
        return nil
    }

    public var rankValue: Int? {
        if case let .suit(_, rank) = self { return rank }
        return nil
    }

    public var isNumberTile: Bool {
        if case .suit = self { return true }
        return false
    }

    public var isHonor: Bool {
        switch self {
        case .wind, .dragon: return true
        default: return false
        }
    }

    public var isTerminal: Bool {
        if case let .suit(_, rank) = self {
            return rank == 1 || rank == 9
        }
        return false
    }

    public var isTerminalOrHonor: Bool {
        isTerminal || isHonor
    }

    public var isFlower: Bool {
        if case .flower = self { return true }
        return false
    }

    public var displayName: String {
        switch self {
        case let .suit(suit, rank):
            let numerals = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"]
            return "\(numerals[rank])\(suit.chineseName)"
        case let .wind(wind):
            return wind.chineseName
        case let .dragon(dragon):
            return dragon.chineseName
        case let .flower(flower):
            return flower.chineseName
        }
    }

    /// All 34 standard (non-flower) tile kinds.
    public static let allStandardKinds: [TileKind] = {
        var kinds: [TileKind] = []
        for suit in Suit.allCases {
            for rank in 1...9 {
                kinds.append(.suit(suit, rank))
            }
        }
        for wind in Wind.allCases {
            kinds.append(.wind(wind))
        }
        for dragon in Dragon.allCases {
            kinds.append(.dragon(dragon))
        }
        return kinds
    }()

    /// The 13 unique orphan kinds for 十三么.
    public static let thirteenOrphanKinds: Set<TileKind> = [
        .suit(.wan, 1), .suit(.wan, 9),
        .suit(.tong, 1), .suit(.tong, 9),
        .suit(.sok, 1), .suit(.sok, 9),
        .wind(.east), .wind(.south), .wind(.west), .wind(.north),
        .dragon(.red), .dragon(.green), .dragon(.white)
    ]
}

/// Physical tile instance with unique ID (0..<136 or 0..<144).
public struct Tile: Identifiable, Codable, Hashable, Comparable, Sendable {
    public let id: Int
    public let kind: TileKind

    public init(id: Int, kind: TileKind) {
        self.id = id
        self.kind = kind
    }

    public static func < (lhs: Tile, rhs: Tile) -> Bool {
        if lhs.kind != rhs.kind {
            return lhs.kind < rhs.kind
        }
        return lhs.id < rhs.id
    }

    /// Generates a full unshuffled deck according to 花牌規則 (144) or 無花規則 (136).
    public static func makeDeck(includeFlowers: Bool) -> [Tile] {
        var tiles: [Tile] = []
        var nextId = 0
        for kind in TileKind.allStandardKinds {
            for _ in 0..<4 {
                tiles.append(Tile(id: nextId, kind: kind))
                nextId += 1
            }
        }
        if includeFlowers {
            for flower in FlowerKind.allCases {
                tiles.append(Tile(id: nextId, kind: .flower(flower)))
                nextId += 1
            }
        }
        return tiles
    }
}
