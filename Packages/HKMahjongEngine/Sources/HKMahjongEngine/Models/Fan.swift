import Foundation

/// All official 番種 from 香港麻雀協會《香港麻雀總例》.
public enum FanType: String, Codable, Hashable, CaseIterable, Sendable {
    // MARK: - 一番 (1 Fan)
    case pingHu = "平糊"
    case seatFlower = "門風花"
    case noFlower = "無花"
    case flowerSet = "一台花"
    case selfDraw = "自摸"
    case dragonPung = "三元牌"
    case seatWind = "門風牌"
    case prevailingWind = "圈風牌"
    case mixedTerminals = "花么"
    case robbingKong = "搶槓"
    case kongReplacementWin = "槓上自摸"
    case lastTileSelfDraw = "海底撈月"
    case concealedHand = "門前清"

    // MARK: - 三番 (3 Fan)
    case mixedOneSuit = "混一色"
    case allPungs = "對對糊"
    case smallThreeDragons = "小三元"
    case sevenFlowers = "小花糊"

    // MARK: - 五番 (5 Fan)
    case bigThreeDragons = "大三元"

    // MARK: - 七番 (7 Fan)
    case pureOneSuit = "清一色"

    // MARK: - 例牌 / 十番 (10 Fan Limit)
    case allHonors = "全番子"
    case smallFourWinds = "小四喜"
    case bigFourWinds = "大四喜"
    case fourConcealedPungs = "坎坎糊"
    case fourKongs = "十八羅漢"
    case pureTerminals = "清么九"
    case heavenlyHand = "天糊"
    case earthlyHand = "地糊"
    case thirteenOrphans = "十三么"
    case doubleKongReplacementWin = "槓上槓自摸"
    case nineGates = "九子連環"
    case eightFlowers = "大花糊"

    public var baseFan: Int {
        switch self {
        case .pingHu, .seatFlower, .noFlower, .flowerSet, .selfDraw,
             .dragonPung, .seatWind, .prevailingWind, .mixedTerminals,
             .robbingKong, .kongReplacementWin, .lastTileSelfDraw, .concealedHand:
            return 1
        case .mixedOneSuit, .allPungs, .smallThreeDragons, .sevenFlowers:
            return 3
        case .bigThreeDragons:
            return 5
        case .pureOneSuit:
            return 7
        case .allHonors, .smallFourWinds, .bigFourWinds, .fourConcealedPungs,
             .fourKongs, .pureTerminals, .heavenlyHand, .earthlyHand,
             .thirteenOrphans, .doubleKongReplacementWin, .nineGates, .eightFlowers:
            return 10
        }
    }

    public var isLimitHand: Bool {
        baseFan >= 10
    }
}

/// An itemized fan entry in a winning hand breakdown.
public struct FanItem: Identifiable, Codable, Hashable, Sendable {
    public let id: String
    public let type: FanType
    public let detail: String?
    public let fan: Int

    public init(type: FanType, detail: String? = nil, fan: Int? = nil) {
        let resolvedFan = fan ?? type.baseFan
        self.id = "\(type.rawValue)-\(detail ?? "")-\(resolvedFan)"
        self.type = type
        self.detail = detail
        self.fan = resolvedFan
    }

    public var displayTitle: String {
        if let detail, !detail.isEmpty {
            return "\(type.rawValue)（\(detail)）"
        }
        return type.rawValue
    }
}

/// Reason for Bao Pai (包牌) or 搶槓當自摸 responsibility.
public enum BaoPaiReason: String, Codable, Hashable, Sendable {
    case twelveExposedTiles = "十二章包"
    case bigThreeDragons = "大三元包"
    case robbingKongAsSelfDraw = "搶槓當自摸"
}

/// Complete winning hand evaluation result.
public struct ScoreResult: Codable, Hashable, Sendable {
    public let fanItems: [FanItem]
    public let rawFan: Int
    public let cappedFan: Int
    public let isLimitHand: Bool
    public let isSelfDraw: Bool
    public let isFlowerWin: Bool
    /// Net score change per seat (indices 0..3), summing to 0.
    public let scoreDeltas: [Int]
    /// Total points won by the winner.
    public let totalWonPoints: Int
    /// Seat responsible for 包牌 / 搶槓當自摸, if any.
    public let responsibleSeat: Int?
    public let baoPaiReason: BaoPaiReason?
    /// Arranged winning hand groups for UI display (4 groups + pair, or empty for 十三么/花糊).
    public let arrangedGroups: [[TileKind]]
    public let arrangedPair: TileKind?

    public init(
        fanItems: [FanItem],
        rawFan: Int,
        cappedFan: Int,
        isLimitHand: Bool,
        isSelfDraw: Bool,
        isFlowerWin: Bool,
        scoreDeltas: [Int],
        totalWonPoints: Int,
        responsibleSeat: Int?,
        baoPaiReason: BaoPaiReason?,
        arrangedGroups: [[TileKind]],
        arrangedPair: TileKind?
    ) {
        self.fanItems = fanItems
        self.rawFan = rawFan
        self.cappedFan = cappedFan
        self.isLimitHand = isLimitHand
        self.isSelfDraw = isSelfDraw
        self.isFlowerWin = isFlowerWin
        self.scoreDeltas = scoreDeltas
        self.totalWonPoints = totalWonPoints
        self.responsibleSeat = responsibleSeat
        self.baoPaiReason = baoPaiReason
        self.arrangedGroups = arrangedGroups
        self.arrangedPair = arrangedPair
    }
}

/// Official 香港麻雀協會 100/底半辣上 分數換算表.
public enum HKScoreTable {
    /// Points paid by the discarder on 出銃 for a given capped fan (3...10).
    public static func discardScore(forFan fan: Int) -> Int {
        switch fan {
        case ...2: return 0
        case 3: return 32
        case 4: return 64
        case 5: return 96
        case 6: return 128
        case 7: return 192
        case 8: return 256
        case 9: return 384
        default: return 512 // 10番 / 例牌
        }
    }

    /// Points paid by EACH of the 3 losers on 自摸 for a given capped fan (3...10).
    public static func selfDrawScorePerPlayer(forFan fan: Int) -> Int {
        switch fan {
        case ...2: return 0
        case 3: return 16
        case 4: return 32
        case 5: return 48
        case 6: return 64
        case 7: return 96
        case 8: return 128
        case 9: return 192
        default: return 256 // 10番 / 例牌
        }
    }
}
