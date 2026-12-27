import Foundation

/// Player identity in a match.
public struct PlayerInfo: Identifiable, Codable, Hashable, Sendable {
    public let id: String
    public var seat: Int
    public var name: String
    public var isAI: Bool
    public var isConnected: Bool

    public init(
        id: String,
        seat: Int,
        name: String,
        isAI: Bool = false,
        isConnected: Bool = true
    ) {
        self.id = id
        self.seat = seat
        self.name = name
        self.isAI = isAI
        self.isConnected = isConnected
    }
}

/// Actions a player can send to the authoritative GameEngine.
public enum PlayerAction: Codable, Hashable, Sendable {
    case discard(tileId: Int)
    case declareSelfDrawWin
    case declareFlowerWin
    case declineFlowerWin
    case declareConcealedKong(kind: TileKind)
    case declareAddedKong(kind: TileKind)
    case claimWin
    case claimExposedKong
    case claimPong
    case claimChow(handTileIds: [Int])
    case pass
}

/// A discrete legal chow option presented to the UI.
public struct ChowOption: Identifiable, Codable, Hashable, Sendable {
    public var id: String { "\(handTiles.map(\.id))" }
    public let handTiles: [Tile]
    public let resultingKinds: [TileKind]

    public init(handTiles: [Tile], resultingKinds: [TileKind]) {
        self.handTiles = handTiles
        self.resultingKinds = resultingKinds
    }
}

/// Legal actions available to a specific player at the current moment.
public struct LegalActions: Codable, Hashable, Sendable {
    public var canDiscard: Bool
    public var forbiddenDiscardKinds: [TileKind]
    public var canSelfDrawWin: Bool
    public var canFlowerWin: Bool
    public var flowerWinCount: Int
    public var concealedKongKinds: [TileKind]
    public var addedKongKinds: [TileKind]
    public var canClaimWin: Bool
    public var canClaimExposedKong: Bool
    public var canClaimPong: Bool
    public var chowOptions: [ChowOption]
    public var canPass: Bool

    public init(
        canDiscard: Bool = false,
        forbiddenDiscardKinds: [TileKind] = [],
        canSelfDrawWin: Bool = false,
        canFlowerWin: Bool = false,
        flowerWinCount: Int = 0,
        concealedKongKinds: [TileKind] = [],
        addedKongKinds: [TileKind] = [],
        canClaimWin: Bool = false,
        canClaimExposedKong: Bool = false,
        canClaimPong: Bool = false,
        chowOptions: [ChowOption] = [],
        canPass: Bool = false
    ) {
        self.canDiscard = canDiscard
        self.forbiddenDiscardKinds = forbiddenDiscardKinds
        self.canSelfDrawWin = canSelfDrawWin
        self.canFlowerWin = canFlowerWin
        self.flowerWinCount = flowerWinCount
        self.concealedKongKinds = concealedKongKinds
        self.addedKongKinds = addedKongKinds
        self.canClaimWin = canClaimWin
        self.canClaimExposedKong = canClaimExposedKong
        self.canClaimPong = canClaimPong
        self.chowOptions = chowOptions
        self.canPass = canPass
    }

    public var hasAnyClaim: Bool {
        canClaimWin || canClaimExposedKong || canClaimPong || !chowOptions.isEmpty
    }

    public var hasAnyAction: Bool {
        canDiscard || canSelfDrawWin || canFlowerWin || !concealedKongKinds.isEmpty ||
        !addedKongKinds.isEmpty || hasAnyClaim || canPass
    }
}

/// Public discard entry in a player's river (牌河).
public struct DiscardedTile: Identifiable, Codable, Hashable, Sendable {
    public var id: Int { tile.id }
    public let tile: Tile
    public let wasClaimed: Bool

    public init(tile: Tile, wasClaimed: Bool = false) {
        self.tile = tile
        self.wasClaimed = wasClaimed
    }
}

/// Event banner shown briefly on the Mahjong table (e.g. "南家 碰!", "西家 槓!").
public struct TableAnnouncement: Identifiable, Codable, Hashable, Sendable {
    public let id: UUID
    public let seat: Int
    public let text: String
    public let tileKind: TileKind?

    public init(id: UUID = UUID(), seat: Int, text: String, tileKind: TileKind? = nil) {
        self.id = id
        self.seat = seat
        self.text = text
        self.tileKind = tileKind
    }
}

/// Result of a single round (局).
public struct RoundResult: Codable, Hashable, Sendable {
    public let roundNumber: Int
    public let prevailingWind: Wind
    public let handInWind: Int
    public let dealerSeat: Int
    public let isDraw: Bool // 流局
    public let winnerSeat: Int?
    public let loserSeat: Int?
    public let winningTile: Tile?
    public let scoreResult: ScoreResult?
    /// Full revealed hands of all 4 seats at round end.
    public let revealedHands: [[Tile]]
    public let revealedMelds: [[Meld]]
    public let revealedFlowers: [[Tile]]
    /// Updated cumulative scores after this round.
    public let cumulativeScores: [Int]

    public init(
        roundNumber: Int,
        prevailingWind: Wind,
        handInWind: Int,
        dealerSeat: Int,
        isDraw: Bool,
        winnerSeat: Int?,
        loserSeat: Int?,
        winningTile: Tile?,
        scoreResult: ScoreResult?,
        revealedHands: [[Tile]],
        revealedMelds: [[Meld]],
        revealedFlowers: [[Tile]],
        cumulativeScores: [Int]
    ) {
        self.roundNumber = roundNumber
        self.prevailingWind = prevailingWind
        self.handInWind = handInWind
        self.dealerSeat = dealerSeat
        self.isDraw = isDraw
        self.winnerSeat = winnerSeat
        self.loserSeat = loserSeat
        self.winningTile = winningTile
        self.scoreResult = scoreResult
        self.revealedHands = revealedHands
        self.revealedMelds = revealedMelds
        self.revealedFlowers = revealedFlowers
        self.cumulativeScores = cumulativeScores
    }
}

/// Final standings after a complete match (e.g. 4 winds / 16 hands).
public struct MatchResult: Codable, Hashable, Sendable {
    public struct Standing: Identifiable, Codable, Hashable, Sendable {
        public var id: Int { seat }
        public let rank: Int
        public let seat: Int
        public let name: String
        public let totalScore: Int
        public let wins: Int
        public let selfDraws: Int
        public let dealIns: Int

        public init(rank: Int, seat: Int, name: String, totalScore: Int, wins: Int, selfDraws: Int, dealIns: Int) {
            self.rank = rank
            self.seat = seat
            self.name = name
            self.totalScore = totalScore
            self.wins = wins
            self.selfDraws = selfDraws
            self.dealIns = dealIns
        }
    }

    public let standings: [Standing]
    public let roundHistory: [RoundResult]

    public init(standings: [Standing], roundHistory: [RoundResult]) {
        self.standings = standings
        self.roundHistory = roundHistory
    }
}

/// Publicly visible state of one seat (concealed tiles masked for opponents).
public struct PublicSeatState: Identifiable, Codable, Hashable, Sendable {
    public var id: Int { seat }
    public let seat: Int
    public let info: PlayerInfo
    public let wind: Wind
    public let isDealer: Bool
    public let score: Int
    public let concealedCount: Int
    public let melds: [Meld]
    public let flowers: [Tile]
    public let discards: [DiscardedTile]
    public let hasBaoPaiWarning: Bool
    public let baoPaiLiableSeat: Int?
    public let baoPaiReason: BaoPaiReason?

    public init(
        seat: Int,
        info: PlayerInfo,
        wind: Wind,
        isDealer: Bool,
        score: Int,
        concealedCount: Int,
        melds: [Meld],
        flowers: [Tile],
        discards: [DiscardedTile],
        hasBaoPaiWarning: Bool,
        baoPaiLiableSeat: Int?,
        baoPaiReason: BaoPaiReason?
    ) {
        self.seat = seat
        self.info = info
        self.wind = wind
        self.isDealer = isDealer
        self.score = score
        self.concealedCount = concealedCount
        self.melds = melds
        self.flowers = flowers
        self.discards = discards
        self.hasBaoPaiWarning = hasBaoPaiWarning
        self.baoPaiLiableSeat = baoPaiLiableSeat
        self.baoPaiReason = baoPaiReason
    }
}

/// High-level phase exposed in PlayerViewState.
public enum PublicPhase: Codable, Hashable, Sendable {
    case waitingToStart
    case playerTurn(activeSeat: Int)
    case awaitingFlowerWinDecision(activeSeat: Int, flowerCount: Int)
    case awaitingClaims(discarderSeat: Int, tile: Tile)
    case awaitingRobKong(kongerSeat: Int, tile: Tile, isConcealedKong: Bool)
    case roundEnded(RoundResult)
    case matchEnded(MatchResult)
}

/// Sanitized, per-seat snapshot broadcast from the Host to each player over Bluetooth/Online.
/// Only contains the recipient seat's concealed hand; opponent hands remain strictly hidden.
public struct PlayerViewState: Codable, Hashable, Sendable {
    public let viewerSeat: Int
    public let ruleConfig: RuleConfig
    public let roundNumber: Int
    public let prevailingWind: Wind
    public let handInWind: Int
    public let dealerSeat: Int
    public let dice: [Int]
    public let wallBreakSeat: Int
    public let remainingWallCount: Int
    public let phase: PublicPhase
    public let seats: [PublicSeatState]
    /// Concealed hand tiles belonging strictly to `viewerSeat`.
    public let myHand: [Tile]
    /// Most recently drawn tile (displayed slightly separated on the right).
    public let myLastDrawnTileId: Int?
    public let legalActions: LegalActions
    /// Optional 叫糊 (waiting) tile hints when viewer has 13 tiles.
    public let waitingHints: [TileKind]
    public let lastDiscardSeat: Int?
    public let lastDiscardTile: Tile?
    public let announcement: TableAnnouncement?
    public let turnDeadlineEpoch: TimeInterval?
    /// Monotonically increasing Host state revision for idempotent snapshot sync & out-of-order protection.
    public let stateVersion: UInt64

    public init(
        viewerSeat: Int,
        ruleConfig: RuleConfig,
        roundNumber: Int,
        prevailingWind: Wind,
        handInWind: Int,
        dealerSeat: Int,
        dice: [Int],
        wallBreakSeat: Int,
        remainingWallCount: Int,
        phase: PublicPhase,
        seats: [PublicSeatState],
        myHand: [Tile],
        myLastDrawnTileId: Int?,
        legalActions: LegalActions,
        waitingHints: [TileKind],
        lastDiscardSeat: Int?,
        lastDiscardTile: Tile?,
        announcement: TableAnnouncement?,
        turnDeadlineEpoch: TimeInterval?,
        stateVersion: UInt64 = 0
    ) {
        self.viewerSeat = viewerSeat
        self.ruleConfig = ruleConfig
        self.roundNumber = roundNumber
        self.prevailingWind = prevailingWind
        self.handInWind = handInWind
        self.dealerSeat = dealerSeat
        self.dice = dice
        self.wallBreakSeat = wallBreakSeat
        self.remainingWallCount = remainingWallCount
        self.phase = phase
        self.seats = seats
        self.myHand = myHand
        self.myLastDrawnTileId = myLastDrawnTileId
        self.legalActions = legalActions
        self.waitingHints = waitingHints
        self.lastDiscardSeat = lastDiscardSeat
        self.lastDiscardTile = lastDiscardTile
        self.announcement = announcement
        self.turnDeadlineEpoch = turnDeadlineEpoch
        self.stateVersion = stateVersion
    }

    public var roundLabel: String {
        let numbers = ["", "一", "二", "三", "四"]
        let numStr = (1...4).contains(handInWind) ? numbers[handInWind] : "\(handInWind)"
        return "\(prevailingWind.chineseName)\(numStr)局"
    }
}
