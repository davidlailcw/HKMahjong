import Foundation

/// Authoritative Hong Kong Mahjong game engine strictly following 香港麻雀協會《香港麻雀總例》.
public final class GameEngine {

    // MARK: - Internal Seat Data

    private struct SeatRuntime: Codable, Sendable {
        var info: PlayerInfo
        var score: Int = 0
        var hand: [Tile] = []
        var melds: [Meld] = []
        var flowers: [Tile] = []
        var discards: [DiscardedTile] = []
        var lastDrawnTileId: Int? = nil

        // Rule trackers per 總例
        /// Forbidden discards right after 上/碰 (食換 / 偷張禁止).
        var forbiddenDiscardKinds: Set<TileKind> = []
        /// Tile kinds passed for 食糊 within the current cycle (蘇州過後無艇搭 / 過水).
        var passedWinKindsThisCycle: Set<TileKind> = []
        /// Tile kinds discarded or passed on for pong/chow within the current cycle (for 包牌禁碰/上 check).
        var passedOrDiscardedMeldKindsThisCycle: Set<TileKind> = []
        /// Active 包牌 liable seat (包後不包先: 十二章包 / 大三元包).
        var baoPaiSeat: Int? = nil
        var baoPaiReason: BaoPaiReason? = nil
        /// Non-dealer dealt 7 flowers initially (總例: 閒家起手七隻花例外).
        var startingSevenFlowersEligible: Bool = false
        /// Whether this player has taken their first draw turn yet.
        var hasHadFirstDrawTurn: Bool = false

        // Match stats
        var wins: Int = 0
        var selfDraws: Int = 0
        var dealIns: Int = 0
    }

    private enum InternalPhase: Codable, Sendable {
        case waitingToStart
        case playerTurn(activeSeat: Int, justCalledMeld: Bool)
        case awaitingFlowerWinDecision(activeSeat: Int, flowerCount: Int, pendingInitialReplacement: Bool, initialCursor: Int)
        case awaitingClaims(discarderSeat: Int, tile: Tile, eligibleSeats: Set<Int>, responses: [Int: PlayerAction])
        case awaitingRobKong(kongerSeat: Int, tile: Tile, isConcealedKong: Bool, eligibleSeats: Set<Int>, responses: [Int: PlayerAction])
        case roundEnded(RoundResult)
        case matchEnded(MatchResult)
    }

    private struct CheckpointPayload: Codable, Sendable {
        let ruleConfig: RuleConfig
        let seats: [SeatRuntime]
        let wall: [Tile]
        let roundNumber: Int
        let completedWindHands: Int
        let dealerSeat: Int
        let dice: [Int]
        let wallBreakSeat: Int
        let phase: InternalPhase
        let dealerHasMadeFirstMove: Bool
        let dealerDeclaredKongBeforeFirstDiscard: Bool
        let totalDiscardsInRound: Int
        let consecutiveKongDraws: Int
        let activeKongSeat: Int?
        let lastDiscardSeat: Int?
        let lastDiscardTile: Tile?
        let announcement: TableAnnouncement?
        let roundHistory: [RoundResult]
        let stateVersion: UInt64
    }

    /// Full serializable engine snapshot enabling crash-proof Host recovery (e.g. airplane offline sessions).
    public struct EngineCheckpoint: Codable, Sendable {
        public let summaryRoundLabel: String
        public let stateVersion: UInt64
        fileprivate let payloadData: Data
    }

    // MARK: - Properties

    public let ruleConfig: RuleConfig
    public private(set) var stateVersion: UInt64 = 0
    private var seats: [SeatRuntime]
    private var wall: [Tile] = []
    private var roundNumber: Int = 0
    private var completedWindHands: Int = 0 // 0..<totalWindRounds*4
    private var dealerSeat: Int = 0
    private var dice: [Int] = [1, 1, 1]
    private var wallBreakSeat: Int = 0
    private var phase: InternalPhase = .waitingToStart

    // Round situational flags
    private var dealerHasMadeFirstMove: Bool = false
    private var dealerDeclaredKongBeforeFirstDiscard: Bool = false
    private var totalDiscardsInRound: Int = 0
    private var consecutiveKongDraws: Int = 0
    private var activeKongSeat: Int? = nil
    private var lastDiscardSeat: Int? = nil
    private var lastDiscardTile: Tile? = nil
    private var announcement: TableAnnouncement? = nil
    private var roundHistory: [RoundResult] = []
    private var turnDeadlineEpoch: TimeInterval? = nil

    public var isMatchEnded: Bool {
        if case .matchEnded = phase { return true }
        return false
    }

    public var isRoundEnded: Bool {
        if case .roundEnded = phase { return true }
        return false
    }

    public var currentPrevailingWind: Wind {
        Wind(rawValue: (completedWindHands / 4) % 4)!
    }

    public var currentHandInWind: Int {
        (completedWindHands % 4) + 1
    }

    public func seatWind(for seat: Int) -> Wind {
        Wind(rawValue: (seat - dealerSeat + 4) % 4)!
    }

    // MARK: - Initialization & Checkpointing

    public init(players: [PlayerInfo], ruleConfig: RuleConfig = .hkmaWithFlowers) {
        precondition(players.count == 4, "Hong Kong Mahjong requires exactly 4 players.")
        self.ruleConfig = ruleConfig
        let sorted = players.sorted { $0.seat < $1.seat }
        self.seats = sorted.map { SeatRuntime(info: $0) }
    }

    /// Restores an exact in-progress GameEngine from a persisted Host checkpoint.
    public init(checkpoint: EngineCheckpoint) throws {
        let payload = try JSONDecoder().decode(CheckpointPayload.self, from: checkpoint.payloadData)
        self.ruleConfig = payload.ruleConfig
        self.seats = payload.seats
        self.wall = payload.wall
        self.roundNumber = payload.roundNumber
        self.completedWindHands = payload.completedWindHands
        self.dealerSeat = payload.dealerSeat
        self.dice = payload.dice
        self.wallBreakSeat = payload.wallBreakSeat
        self.phase = payload.phase
        self.dealerHasMadeFirstMove = payload.dealerHasMadeFirstMove
        self.dealerDeclaredKongBeforeFirstDiscard = payload.dealerDeclaredKongBeforeFirstDiscard
        self.totalDiscardsInRound = payload.totalDiscardsInRound
        self.consecutiveKongDraws = payload.consecutiveKongDraws
        self.activeKongSeat = payload.activeKongSeat
        self.lastDiscardSeat = payload.lastDiscardSeat
        self.lastDiscardTile = payload.lastDiscardTile
        self.announcement = payload.announcement
        self.roundHistory = payload.roundHistory
        self.stateVersion = payload.stateVersion + 1
        refreshDeadline()
    }

    /// Exports a full crash-recovery snapshot of the current engine state.
    public func exportCheckpoint() -> EngineCheckpoint {
        let payload = CheckpointPayload(
            ruleConfig: ruleConfig,
            seats: seats,
            wall: wall,
            roundNumber: roundNumber,
            completedWindHands: completedWindHands,
            dealerSeat: dealerSeat,
            dice: dice,
            wallBreakSeat: wallBreakSeat,
            phase: phase,
            dealerHasMadeFirstMove: dealerHasMadeFirstMove,
            dealerDeclaredKongBeforeFirstDiscard: dealerDeclaredKongBeforeFirstDiscard,
            totalDiscardsInRound: totalDiscardsInRound,
            consecutiveKongDraws: consecutiveKongDraws,
            activeKongSeat: activeKongSeat,
            lastDiscardSeat: lastDiscardSeat,
            lastDiscardTile: lastDiscardTile,
            announcement: announcement,
            roundHistory: roundHistory,
            stateVersion: stateVersion
        )
        let data = (try? JSONEncoder().encode(payload)) ?? Data()
        let wind = Wind(rawValue: (completedWindHands / 4) % 4) ?? .east
        let hand = (completedWindHands % 4) + 1
        let nums = ["", "一", "二", "三", "四"]
        let numStr = (1...4).contains(hand) ? nums[hand] : "\(hand)"
        return EngineCheckpoint(
            summaryRoundLabel: "\(wind.chineseName)\(numStr)局（第 \(roundNumber) 局）",
            stateVersion: stateVersion,
            payloadData: data
        )
    }

    /// Updates a player's connection/AI status mid-match (e.g. AI takeover on disconnect or seat reclaim on reconnect).
    public func updatePlayer(seat: Int, name: String? = nil, isAI: Bool? = nil, isConnected: Bool? = nil) {
        guard (0..<4).contains(seat) else { return }
        if let name { seats[seat].info.name = name }
        if let isAI { seats[seat].info.isAI = isAI }
        if let isConnected { seats[seat].info.isConnected = isConnected }
        stateVersion += 1
    }

    // MARK: - Starting & Advancing Rounds

    /// Starts the match (執位 & 第一局 東一局).
    public func startMatch(customDeck: [Tile]? = nil, customDice: [Int]? = nil) {
        roundNumber = 0
        completedWindHands = 0
        dealerSeat = 0
        roundHistory = []
        stateVersion = 0
        for i in 0..<4 {
            seats[i].score = 0
            seats[i].wins = 0
            seats[i].selfDraws = 0
            seats[i].dealIns = 0
        }
        startNextRound(customDeck: customDeck, customDice: customDice)
    }

    /// Starts the next round (開門、配牌、補花).
    public func startNextRound(customDeck: [Tile]? = nil, customDice: [Int]? = nil) {
        if case .matchEnded = phase { return }
        stateVersion += 1

        // If advancing from a finished round, check match end / dealer rotation
        if case let .roundEnded(prevResult) = phase {
            let dealerWon = (!prevResult.isDraw && prevResult.winnerSeat == dealerSeat)
            // 總例: 初賽不設連莊; 決賽莊家食糊連莊，流局不連莊
            if ruleConfig.allowDealerStreak && dealerWon {
                // Dealer stays, completedWindHands does not advance
            } else {
                completedWindHands += 1
                dealerSeat = (dealerSeat + 1) % 4
            }

            if completedWindHands >= ruleConfig.totalWindRounds * 4 {
                finishMatch()
                return
            }
        }

        roundNumber += 1
        dealerHasMadeFirstMove = false
        dealerDeclaredKongBeforeFirstDiscard = false
        totalDiscardsInRound = 0
        consecutiveKongDraws = 0
        activeKongSeat = nil
        lastDiscardSeat = nil
        lastDiscardTile = nil
        announcement = nil

        for i in 0..<4 {
            seats[i].hand = []
            seats[i].melds = []
            seats[i].flowers = []
            seats[i].discards = []
            seats[i].lastDrawnTileId = nil
            seats[i].forbiddenDiscardKinds = []
            seats[i].passedWinKindsThisCycle = []
            seats[i].passedOrDiscardedMeldKindsThisCycle = []
            seats[i].baoPaiSeat = nil
            seats[i].baoPaiReason = nil
            seats[i].startingSevenFlowersEligible = false
            seats[i].hasHadFirstDrawTurn = false
        }

        // Roll 3 dice (數骰位)
        if let customDice, customDice.count == 3 {
            dice = customDice
        } else {
            dice = [Int.random(in: 1...6), Int.random(in: 1...6), Int.random(in: 1...6)]
        }
        let diceSum = dice.reduce(0, +)
        wallBreakSeat = (dealerSeat + (diceSum - 1)) % 4

        // Build & shuffle wall
        if let customDeck {
            wall = customDeck
        } else {
            wall = Tile.makeDeck(includeFlowers: ruleConfig.useFlowers).shuffled()
        }

        // 配牌: 3 rounds of 4 tiles each (12 tiles), then dealer jump-takes 2 (14), others 1 (13)
        for _ in 0..<3 {
            for offset in 0..<4 {
                let s = (dealerSeat + offset) % 4
                for _ in 0..<4 {
                    if let t = drawFromWallHead() {
                        seats[s].hand.append(t)
                    }
                }
            }
        }
        // Final jump deal
        if let t1 = drawFromWallHead() { seats[dealerSeat].hand.append(t1) }
        if let t2 = drawFromWallHead() {
            seats[dealerSeat].hand.append(t2)
            seats[dealerSeat].lastDrawnTileId = t2.id
        }
        for offset in 1..<4 {
            let s = (dealerSeat + offset) % 4
            if let t = drawFromWallHead() {
                seats[s].hand.append(t)
            }
        }

        for i in 0..<4 {
            seats[i].hand.sort()
        }

        // Check 閒家起手七隻花 before initial replacement (總例: 閒家起手七隻花必須補花，首輪不鳴牌，於首輪摸牌放棄摸牌宣告食糊)
        if ruleConfig.useFlowers {
            for offset in 1..<4 {
                let s = (dealerSeat + offset) % 4
                let initialFlowers = seats[s].hand.filter { $0.kind.isFlower }
                if initialFlowers.count == 7 {
                    seats[s].startingSevenFlowersEligible = true
                }
            }
            performInitialFlowerReplacement(startingOffset: 0)
        } else {
            enterPlayerTurn(seat: dealerSeat, justCalledMeld: false)
        }
    }

    /// Sequential round-robin flower replacement after dealing (東→南→西→北, repeating rounds if replacement draws flowers).
    private func performInitialFlowerReplacement(startingOffset: Int) {
        var offset = startingOffset
        var safety = 0
        while safety < 64 {
            safety += 1
            var anyReplacedInPass = false
            for step in 0..<4 {
                let currentOffset = (offset + step) % 4
                let s = (dealerSeat + currentOffset) % 4
                let flowersInHand = seats[s].hand.filter { $0.kind.isFlower }
                if flowersInHand.isEmpty { continue }

                anyReplacedInPass = true
                // Move flowers from hand to flower zone
                seats[s].hand.removeAll { $0.kind.isFlower }
                seats[s].flowers.append(contentsOf: flowersInHand)
                seats[s].flowers.sort()

                // Check if dealer hit 7 or 8 flowers (or any seat hit 8 flowers)
                let totalFlowers = seats[s].flowers.count
                if totalFlowers == 8 || (totalFlowers == 7 && s == dealerSeat) {
                    // Pause and let player choose 小花糊/大花糊 or decline (補花)
                    phase = .awaitingFlowerWinDecision(
                        activeSeat: s,
                        flowerCount: totalFlowers,
                        pendingInitialReplacement: true,
                        initialCursor: currentOffset
                    )
                    refreshDeadline()
                    return
                }

                // Draw replacement tiles from wall tail
                for _ in 0..<flowersInHand.count {
                    if let replacement = drawFromWallTail() {
                        seats[s].hand.append(replacement)
                    }
                }
                seats[s].hand.sort()
            }
            offset = 0
            if !anyReplacedInPass {
                break
            }
        }

        // All initial flowers replaced! Dealer starts turn.
        enterPlayerTurn(seat: dealerSeat, justCalledMeld: false)
    }

    // MARK: - Action Dispatch

    /// Validates and applies a player's action. Returns true if accepted and state changed.
    @discardableResult
    public func perform(action: PlayerAction, by seat: Int) -> Bool {
        let changed = performInternal(action: action, by: seat)
        if changed {
            stateVersion += 1
        }
        return changed
    }

    private func performInternal(action: PlayerAction, by seat: Int) -> Bool {
        guard (0..<4).contains(seat) else { return false }

        switch phase {
        case let .awaitingFlowerWinDecision(activeSeat, flowerCount, pendingInitial, cursor):
            guard seat == activeSeat else { return false }
            switch action {
            case .declareFlowerWin:
                return resolveFlowerWin(seat: seat, flowerCount: flowerCount)
            case .declineFlowerWin, .pass:
                // 總例: 補花等同放棄花糊機會
                if pendingInitial {
                    // Replace the unreplaced flowers for this seat (hand currently has fewer tiles than 14/13)
                    let targetCount = (seat == dealerSeat) ? 14 : 13
                    while seats[seat].hand.count < targetCount {
                        guard let tile = drawFromWallTail() else { break }
                        seats[seat].hand.append(tile)
                    }
                    seats[seat].hand.sort()
                    performInitialFlowerReplacement(startingOffset: (cursor + 1) % 4)
                    return true
                } else {
                    // Mid-game flower draw declined -> replace from wall tail
                    consecutiveKongDraws = 0 // 摸花等於狀態重設
                    return drawReplacementForFlower(seat: seat)
                }
            default:
                return false
            }

        case let .playerTurn(activeSeat, justCalledMeld):
            guard seat == activeSeat else { return false }
            return handlePlayerTurnAction(action, seat: seat, justCalledMeld: justCalledMeld)

        case .awaitingClaims(let discarderSeat, let tile, let eligibleSeats, var responses):
            guard eligibleSeats.contains(seat), responses[seat] == nil else { return false }
            guard isClaimActionLegal(action, seat: seat, discarderSeat: discarderSeat, tile: tile) else {
                return false
            }
            let priorLegal = computeClaimLegalActions(for: seat, discarderSeat: discarderSeat, tile: tile)
            responses[seat] = action
            phase = .awaitingClaims(
                discarderSeat: discarderSeat,
                tile: tile,
                eligibleSeats: eligibleSeats,
                responses: responses
            )
            // Track 過水 (蘇州過後無艇搭) if player passed on a legal win
            if action == .pass {
                if priorLegal.canClaimWin {
                    seats[seat].passedWinKindsThisCycle.insert(tile.kind)
                }
                if priorLegal.canClaimPong || !priorLegal.chowOptions.isEmpty {
                    seats[seat].passedOrDiscardedMeldKindsThisCycle.insert(tile.kind)
                }
            }
            tryResolveClaimsIfReady(
                discarderSeat: discarderSeat,
                tile: tile,
                eligibleSeats: eligibleSeats,
                responses: responses
            )
            return true

        case .awaitingRobKong(let kongerSeat, let tile, let isConcealedKong, let eligibleSeats, var responses):
            guard eligibleSeats.contains(seat), responses[seat] == nil else { return false }
            guard action == .claimWin || action == .pass else { return false }
            responses[seat] = action
            phase = .awaitingRobKong(
                kongerSeat: kongerSeat,
                tile: tile,
                isConcealedKong: isConcealedKong,
                eligibleSeats: eligibleSeats,
                responses: responses
            )
            if action == .pass {
                seats[seat].passedWinKindsThisCycle.insert(tile.kind)
            }
            tryResolveRobKongIfReady(
                kongerSeat: kongerSeat,
                tile: tile,
                isConcealedKong: isConcealedKong,
                eligibleSeats: eligibleSeats,
                responses: responses
            )
            return true

        case .waitingToStart, .roundEnded, .matchEnded:
            return false
        }
    }

    // MARK: - Turn Handling

    private func enterPlayerTurn(seat: Int, justCalledMeld: Bool) {
        phase = .playerTurn(activeSeat: seat, justCalledMeld: justCalledMeld)
        refreshDeadline()
    }

    private func handlePlayerTurnAction(_ action: PlayerAction, seat: Int, justCalledMeld: Bool) -> Bool {
        let legal = legalActions(for: seat)

        switch action {
        case .declareFlowerWin:
            guard legal.canFlowerWin else { return false }
            return resolveFlowerWin(seat: seat, flowerCount: legal.flowerWinCount)

        case .declareSelfDrawWin:
            guard legal.canSelfDrawWin else { return false }
            let winTile = seats[seat].hand.first { $0.id == seats[seat].lastDrawnTileId } ?? seats[seat].hand.last
            let ctx = makeSelfDrawContext(seat: seat, winningTile: winTile?.kind)
            guard let score = ScoringEngine.evaluate(
                concealedTiles: seats[seat].hand.map(\.kind),
                exposedMelds: seats[seat].melds,
                flowers: seats[seat].flowers.compactMap { flowerKind(of: $0.kind) },
                context: ctx
            ) else {
                return false
            }
            finishRoundWithWin(winnerSeat: seat, loserSeat: nil, winningTile: winTile, scoreResult: score)
            return true

        case let .declareConcealedKong(kind):
            guard !justCalledMeld, legal.concealedKongKinds.contains(kind) else { return false }
            let matching = seats[seat].hand.filter { $0.kind == kind }
            guard matching.count == 4 else { return false }

            // Mark dealer kong before first discard (cancels 天糊/地糊 per 總例)
            if seat == dealerSeat && !dealerHasMadeFirstMove {
                dealerDeclaredKongBeforeFirstDiscard = true
            }
            seats[seat].startingSevenFlowersEligible = false

            // Remove 4 tiles and add concealed kong (四張全部公開)
            let ids = Set(matching.map(\.id))
            seats[seat].hand.removeAll { ids.contains($0.id) }
            seats[seat].melds.append(Meld(kind: .concealedKong, tiles: matching, calledTile: nil, fromSeat: nil))
            announcement = TableAnnouncement(seat: seat, text: "\(seatWind(for: seat).chineseName)家 暗槓", tileKind: kind)

            // Check if any opponent can rob concealed kong with 十三么 (總例: 暗槓不可以搶槓，十三么除外)
            let robTile = matching[0]
            let robEligible = findRobKongEligibleSeats(kongerSeat: seat, tile: robTile, isConcealedKong: true)
            if !robEligible.isEmpty {
                phase = .awaitingRobKong(
                    kongerSeat: seat,
                    tile: robTile,
                    isConcealedKong: true,
                    eligibleSeats: robEligible,
                    responses: [:]
                )
                refreshDeadline()
                return true
            }

            return completeKongReplacementDraw(seat: seat)

        case let .declareAddedKong(kind):
            guard !justCalledMeld, legal.addedKongKinds.contains(kind) else { return false }
            guard let tileIdx = seats[seat].hand.firstIndex(where: { $0.kind == kind }),
                  let meldIdx = seats[seat].melds.firstIndex(where: { $0.kind == .pong && $0.primaryKind == kind }) else {
                return false
            }
            let addedTile = seats[seat].hand.remove(at: tileIdx)
            seats[seat].melds[meldIdx].kind = .addedKong
            seats[seat].melds[meldIdx].tiles.append(addedTile)
            seats[seat].melds[meldIdx].tiles.sort()
            seats[seat].startingSevenFlowersEligible = false
            announcement = TableAnnouncement(seat: seat, text: "\(seatWind(for: seat).chineseName)家 加槓", tileKind: kind)

            // Check 搶槓 (any opponent who can win on this tile)
            let robEligible = findRobKongEligibleSeats(kongerSeat: seat, tile: addedTile, isConcealedKong: false)
            if !robEligible.isEmpty {
                phase = .awaitingRobKong(
                    kongerSeat: seat,
                    tile: addedTile,
                    isConcealedKong: false,
                    eligibleSeats: robEligible,
                    responses: [:]
                )
                refreshDeadline()
                return true
            }

            return completeKongReplacementDraw(seat: seat)

        case let .discard(tileId):
            guard legal.canDiscard else { return false }
            guard let idx = seats[seat].hand.firstIndex(where: { $0.id == tileId }) else { return false }
            let tile = seats[seat].hand[idx]
            // Enforce 食換 (偷張) prohibition
            if seats[seat].forbiddenDiscardKinds.contains(tile.kind) {
                return false
            }

            seats[seat].hand.remove(at: idx)
            seats[seat].hand.sort()
            seats[seat].lastDrawnTileId = nil
            seats[seat].forbiddenDiscardKinds.removeAll()
            seats[seat].passedOrDiscardedMeldKindsThisCycle.insert(tile.kind)
            seats[seat].startingSevenFlowersEligible = false
            seats[seat].discards.append(DiscardedTile(tile: tile, wasClaimed: false))

            if seat == dealerSeat && !dealerHasMadeFirstMove {
                dealerHasMadeFirstMove = true
            }
            totalDiscardsInRound += 1
            consecutiveKongDraws = 0
            activeKongSeat = nil
            lastDiscardSeat = seat
            lastDiscardTile = tile

            // Check if any other player can claim this discard
            let eligible = findClaimEligibleSeats(discarderSeat: seat, tile: tile)
            if !eligible.isEmpty {
                phase = .awaitingClaims(
                    discarderSeat: seat,
                    tile: tile,
                    eligibleSeats: eligible,
                    responses: [:]
                )
                refreshDeadline()
                return true
            }

            // No claims -> advance to next seat counter-clockwise
            advanceToNextSeatDraw(from: seat)
            return true

        default:
            return false
        }
    }

    // MARK: - Drawing & Flowers

    private func advanceToNextSeatDraw(from previousSeat: Int) {
        let nextSeat = (previousSeat + 1) % 4

        // Special rule: 閒家起手七隻花 (總例: 閒家起手七隻花必須補花，首輪不鳴牌，於首輪摸牌機會放棄摸牌宣告食糊)
        if seats[nextSeat].startingSevenFlowersEligible && !seats[nextSeat].hasHadFirstDrawTurn {
            seats[nextSeat].hasHadFirstDrawTurn = true
            seats[nextSeat].passedWinKindsThisCycle.removeAll()
            seats[nextSeat].passedOrDiscardedMeldKindsThisCycle.removeAll()
            phase = .awaitingFlowerWinDecision(
                activeSeat: nextSeat,
                flowerCount: seats[nextSeat].flowers.count,
                pendingInitialReplacement: false,
                initialCursor: 0
            )
            refreshDeadline()
            return
        }

        // 流局 check: 總例: 若牌牆上最後一張牌已被摸走，並且摸該牌者接着打出的牌無人食出，便作流局
        guard let tile = drawFromWallHead() else {
            finishRoundWithDraw()
            return
        }

        seats[nextSeat].hasHadFirstDrawTurn = true
        seats[nextSeat].passedWinKindsThisCycle.removeAll()
        seats[nextSeat].passedOrDiscardedMeldKindsThisCycle.removeAll()
        consecutiveKongDraws = 0
        activeKongSeat = nil

        handleDrawnTile(tile, for: nextSeat, isKongReplacement: false)
    }

    private func completeKongReplacementDraw(seat: Int) -> Bool {
        if activeKongSeat == seat {
            consecutiveKongDraws += 1
        } else {
            activeKongSeat = seat
            consecutiveKongDraws = 1
        }

        guard let tile = drawFromWallTail() else {
            finishRoundWithDraw()
            return true
        }

        seats[seat].passedWinKindsThisCycle.removeAll()
        seats[seat].passedOrDiscardedMeldKindsThisCycle.removeAll()
        handleDrawnTile(tile, for: seat, isKongReplacement: true)
        return true
    }

    private func drawReplacementForFlower(seat: Int) -> Bool {
        // 閒家起手七隻花 declined -> draw from wall head normally
        if seats[seat].startingSevenFlowersEligible {
            seats[seat].startingSevenFlowersEligible = false
            guard let tile = drawFromWallHead() else {
                finishRoundWithDraw()
                return true
            }
            handleDrawnTile(tile, for: seat, isKongReplacement: false)
            return true
        }

        guard let tile = drawFromWallTail() else {
            finishRoundWithDraw()
            return true
        }
        handleDrawnTile(tile, for: seat, isKongReplacement: false)
        return true
    }

    private func handleDrawnTile(_ tile: Tile, for seat: Int, isKongReplacement: Bool) {
        if tile.kind.isFlower && ruleConfig.useFlowers {
            seats[seat].flowers.append(tile)
            seats[seat].flowers.sort()
            announcement = TableAnnouncement(seat: seat, text: "\(seatWind(for: seat).chineseName)家 補花", tileKind: tile.kind)

            let flowerCount = seats[seat].flowers.count
            if flowerCount == 7 || flowerCount == 8 {
                // 總例: 要食花糊須在摸花後不補牌馬上宣告食糊，補花等同放棄花糊機會
                // Note: keep consecutiveKongDraws intact until player decides (花糊可加計槓上自摸/槓上槓自摸/海底撈月!)
                phase = .awaitingFlowerWinDecision(
                    activeSeat: seat,
                    flowerCount: flowerCount,
                    pendingInitialReplacement: false,
                    initialCursor: 0
                )
                refreshDeadline()
                return
            }

            // Normal flower draw resets kong-win state (總例: 摸花等於狀態重設)
            consecutiveKongDraws = 0
            activeKongSeat = nil
            _ = drawReplacementForFlower(seat: seat)
            return
        }

        seats[seat].hand.append(tile)
        seats[seat].hand.sort()
        seats[seat].lastDrawnTileId = tile.id
        enterPlayerTurn(seat: seat, justCalledMeld: false)
    }

    private func drawFromWallHead() -> Tile? {
        guard !wall.isEmpty else { return nil }
        return wall.removeFirst()
    }

    private func drawFromWallTail() -> Tile? {
        guard !wall.isEmpty else { return nil }
        return wall.removeLast()
    }

    // MARK: - Claim & Rob-Kong Resolution

    private func findClaimEligibleSeats(discarderSeat: Int, tile: Tile) -> Set<Int> {
        var eligible = Set<Int>()
        for offset in 1..<4 {
            let s = (discarderSeat + offset) % 4
            let legal = computeClaimLegalActions(for: s, discarderSeat: discarderSeat, tile: tile)
            if legal.hasAnyClaim {
                eligible.insert(s)
            }
        }
        return eligible
    }

    private func findRobKongEligibleSeats(kongerSeat: Int, tile: Tile, isConcealedKong: Bool) -> Set<Int> {
        var eligible = Set<Int>()
        for offset in 1..<4 {
            let s = (kongerSeat + offset) % 4
            if seats[s].passedWinKindsThisCycle.contains(tile.kind) { continue }
            if canRobKong(seat: s, kongerSeat: kongerSeat, tile: tile, isConcealedKong: isConcealedKong) {
                eligible.insert(s)
            }
        }
        return eligible
    }

    private func canRobKong(seat: Int, kongerSeat: Int, tile: Tile, isConcealedKong: Bool) -> Bool {
        let concealed = seats[seat].hand.map(\.kind) + [tile.kind]
        if isConcealedKong {
            // 總例: 暗槓不可以搶槓，十三么除外
            guard seats[seat].melds.isEmpty && ScoringEngine.isThirteenOrphans(concealed) else {
                return false
            }
        }
        let ctx = WinContext(
            winnerSeat: seat,
            seatWind: seatWind(for: seat),
            prevailingWind: currentPrevailingWind,
            isSelfDraw: false,
            winningTile: tile.kind,
            discarderSeat: kongerSeat,
            isRobbingKong: true,
            ruleConfig: ruleConfig
        )
        return ScoringEngine.evaluate(
            concealedTiles: concealed,
            exposedMelds: seats[seat].melds,
            flowers: seats[seat].flowers.compactMap { flowerKind(of: $0.kind) },
            context: ctx
        ) != nil
    }

    private func claimPriority(_ action: PlayerAction) -> Int {
        switch action {
        case .claimWin: return 3
        case .claimExposedKong, .claimPong: return 2
        case .claimChow: return 1
        default: return 0
        }
    }

    private func isClaimActionLegal(_ action: PlayerAction, seat: Int, discarderSeat: Int, tile: Tile) -> Bool {
        let legal = computeClaimLegalActions(for: seat, discarderSeat: discarderSeat, tile: tile)
        switch action {
        case .pass: return true
        case .claimWin: return legal.canClaimWin
        case .claimExposedKong: return legal.canClaimExposedKong
        case .claimPong: return legal.canClaimPong
        case let .claimChow(ids):
            let idSet = Set(ids)
            return legal.chowOptions.contains { Set($0.handTiles.map(\.id)) == idSet }
        default: return false
        }
    }

    private func tryResolveClaimsIfReady(
        discarderSeat: Int,
        tile: Tile,
        eligibleSeats: Set<Int>,
        responses: [Int: PlayerAction]
    ) {
        // Check if we can resolve early (if a seat claimed win and no closer eligible seat can win)
        let pendingSeats = eligibleSeats.subtracting(responses.keys)
        if !pendingSeats.isEmpty {
            // Check highest already-submitted priority
            let bestSubmitted = responses.values.map(claimPriority).max() ?? 0
            if bestSubmitted == 3 {
                // Find closest seat with claimWin
                let closestWinnerOffset = (1..<4).first { offset in
                    let s = (discarderSeat + offset) % 4
                    return responses[s] == .claimWin
                } ?? 4
                let closerPotentialWinnerPending = pendingSeats.contains { s in
                    let offset = (s - discarderSeat + 4) % 4
                    return offset < closestWinnerOffset &&
                        computeClaimLegalActions(for: s, discarderSeat: discarderSeat, tile: tile).canClaimWin
                }
                if closerPotentialWinnerPending { return }
            } else {
                // Wait for all eligible seats to respond
                return
            }
        }

        // Pick highest priority claim; break ties by closest counter-clockwise seat (截糊)
        var chosenSeat: Int? = nil
        var chosenAction: PlayerAction = .pass
        var bestPriority = 0

        for offset in 1..<4 {
            let s = (discarderSeat + offset) % 4
            guard let act = responses[s] else { continue }
            let prio = claimPriority(act)
            if prio > bestPriority {
                bestPriority = prio
                chosenSeat = s
                chosenAction = act
            }
        }

        guard let winner = chosenSeat, bestPriority > 0 else {
            // Everyone passed -> next seat draws
            advanceToNextSeatDraw(from: discarderSeat)
            return
        }

        // Mark discard as claimed in discarder's river
        if !seats[discarderSeat].discards.isEmpty {
            let lastIdx = seats[discarderSeat].discards.count - 1
            let orig = seats[discarderSeat].discards[lastIdx].tile
            seats[discarderSeat].discards[lastIdx] = DiscardedTile(tile: orig, wasClaimed: true)
        }

        // Any meld call cancels starting 7 flowers eligibility
        seats[winner].startingSevenFlowersEligible = false

        switch chosenAction {
        case .claimWin:
            let concealed = seats[winner].hand.map(\.kind) + [tile.kind]
            let isEarthly = (totalDiscardsInRound == 1 && !dealerDeclaredKongBeforeFirstDiscard && discarderSeat == dealerSeat)
            let ctx = WinContext(
                winnerSeat: winner,
                seatWind: seatWind(for: winner),
                prevailingWind: currentPrevailingWind,
                isSelfDraw: false,
                winningTile: tile.kind,
                discarderSeat: discarderSeat,
                isEarthlyHand: isEarthly,
                baoPaiSeat: seats[winner].baoPaiSeat,
                baoPaiReason: seats[winner].baoPaiReason,
                ruleConfig: ruleConfig
            )
            if let score = ScoringEngine.evaluate(
                concealedTiles: concealed,
                exposedMelds: seats[winner].melds,
                flowers: seats[winner].flowers.compactMap { flowerKind(of: $0.kind) },
                context: ctx
            ) {
                seats[winner].hand.append(tile)
                seats[winner].hand.sort()
                finishRoundWithWin(winnerSeat: winner, loserSeat: discarderSeat, winningTile: tile, scoreResult: score)
            } else {
                advanceToNextSeatDraw(from: discarderSeat)
            }

        case .claimExposedKong:
            let matching = Array(seats[winner].hand.filter { $0.kind == tile.kind }.prefix(3))
            let removeIds = Set(matching.map(\.id))
            seats[winner].hand.removeAll { removeIds.contains($0.id) }
            let meld = Meld(kind: .exposedKong, tiles: matching + [tile], calledTile: tile, fromSeat: discarderSeat)
            seats[winner].melds.append(meld)
            updateBaoPaiAfterMeld(seat: winner, meld: meld, fromSeat: discarderSeat)
            announcement = TableAnnouncement(seat: winner, text: "\(seatWind(for: winner).chineseName)家 明槓", tileKind: tile.kind)
            _ = completeKongReplacementDraw(seat: winner)

        case .claimPong:
            let matching = Array(seats[winner].hand.filter { $0.kind == tile.kind }.prefix(2))
            let removeIds = Set(matching.map(\.id))
            seats[winner].hand.removeAll { removeIds.contains($0.id) }
            let meld = Meld(kind: .pong, tiles: matching + [tile], calledTile: tile, fromSeat: discarderSeat)
            seats[winner].melds.append(meld)
            updateBaoPaiAfterMeld(seat: winner, meld: meld, fromSeat: discarderSeat)
            // 食換禁止: 碰牌後不能打出與該明坎相同的牌
            seats[winner].forbiddenDiscardKinds = [tile.kind]
            seats[winner].lastDrawnTileId = nil
            announcement = TableAnnouncement(seat: winner, text: "\(seatWind(for: winner).chineseName)家 碰", tileKind: tile.kind)
            enterPlayerTurn(seat: winner, justCalledMeld: true)

        case let .claimChow(handTileIds):
            let idSet = Set(handTileIds)
            let chosenHandTiles = seats[winner].hand.filter { idSet.contains($0.id) }
            seats[winner].hand.removeAll { idSet.contains($0.id) }
            let meld = Meld(kind: .chow, tiles: chosenHandTiles + [tile], calledTile: tile, fromSeat: discarderSeat)
            seats[winner].melds.append(meld)
            updateBaoPaiAfterMeld(seat: winner, meld: meld, fromSeat: discarderSeat)

            // 食換禁止: 上牌後不能打出能與上牌用的搭子形成暗順的牌
            var forbidden: Set<TileKind> = [tile.kind]
            if chosenHandTiles.count == 2,
               case let .suit(s, r1) = chosenHandTiles[0].kind,
               case let .suit(_, r2) = chosenHandTiles[1].kind,
               case let .suit(_, rc) = tile.kind {
                let low = min(r1, r2)
                let high = max(r1, r2)
                if high - low == 1 {
                    // Two-sided wait: both ends form a chow with (low, high)
                    if rc == low - 1 && high + 1 <= 9 {
                        forbidden.insert(.suit(s, high + 1))
                    } else if rc == high + 1 && low - 1 >= 1 {
                        forbidden.insert(.suit(s, low - 1))
                    }
                }
            }
            seats[winner].forbiddenDiscardKinds = forbidden
            seats[winner].lastDrawnTileId = nil
            announcement = TableAnnouncement(seat: winner, text: "\(seatWind(for: winner).chineseName)家 上", tileKind: tile.kind)
            enterPlayerTurn(seat: winner, justCalledMeld: true)

        default:
            advanceToNextSeatDraw(from: discarderSeat)
        }
    }

    private func tryResolveRobKongIfReady(
        kongerSeat: Int,
        tile: Tile,
        isConcealedKong: Bool,
        eligibleSeats: Set<Int>,
        responses: [Int: PlayerAction]
    ) {
        guard eligibleSeats.isSubset(of: responses.keys) else { return }

        // Closest counter-clockwise winner (截糊)
        for offset in 1..<4 {
            let s = (kongerSeat + offset) % 4
            if responses[s] == .claimWin {
                let concealed = seats[s].hand.map(\.kind) + [tile.kind]
                let ctx = WinContext(
                    winnerSeat: s,
                    seatWind: seatWind(for: s),
                    prevailingWind: currentPrevailingWind,
                    isSelfDraw: false,
                    winningTile: tile.kind,
                    discarderSeat: kongerSeat,
                    isRobbingKong: true,
                    ruleConfig: ruleConfig
                )
                if let score = ScoringEngine.evaluate(
                    concealedTiles: concealed,
                    exposedMelds: seats[s].melds,
                    flowers: seats[s].flowers.compactMap { flowerKind(of: $0.kind) },
                    context: ctx
                ) {
                    seats[s].hand.append(tile)
                    seats[s].hand.sort()
                    announcement = TableAnnouncement(seat: s, text: "\(seatWind(for: s).chineseName)家 搶槓!", tileKind: tile.kind)
                    finishRoundWithWin(winnerSeat: s, loserSeat: kongerSeat, winningTile: tile, scoreResult: score)
                    return
                }
            }
        }

        // Nobody robbed -> proceed with kong replacement draw
        _ = completeKongReplacementDraw(seat: kongerSeat)
    }

    /// Updates 包牌 responsibility after a meld from an opponent (包後不包先).
    /// - 十二章包: 4th exposed meld supplied by opponent
    /// - 大三元包: 3rd dragon meld supplied by opponent
    private func updateBaoPaiAfterMeld(seat: Int, meld: Meld, fromSeat: Int) {
        if seats[seat].melds.count == 4 {
            seats[seat].baoPaiSeat = fromSeat
            seats[seat].baoPaiReason = .twelveExposedTiles
        }
        if meld.isDragonMeld {
            let dragonCount = seats[seat].melds.filter(\.isDragonMeld).count
            if dragonCount == 3 {
                seats[seat].baoPaiSeat = fromSeat
                seats[seat].baoPaiReason = .bigThreeDragons
            }
        }
    }

    /// Checks whether forming a meld on `tile.kind` would trigger 包牌 responsibility.
    private func wouldTriggerBaoPai(seat: Int, tileKind: TileKind, isDragon: Bool) -> Bool {
        if seats[seat].melds.count == 3 { return true }
        if isDragon && seats[seat].melds.filter(\.isDragonMeld).count == 2 { return true }
        return false
    }

    // MARK: - Round & Match Completion

    private func resolveFlowerWin(seat: Int, flowerCount: Int) -> Bool {
        let ctx = WinContext(
            winnerSeat: seat,
            seatWind: seatWind(for: seat),
            prevailingWind: currentPrevailingWind,
            isSelfDraw: true,
            winningTile: nil,
            consecutiveKongDraws: consecutiveKongDraws,
            isLastWallTile: wall.isEmpty,
            baoPaiSeat: seats[seat].baoPaiSeat,
            baoPaiReason: seats[seat].baoPaiReason,
            ruleConfig: ruleConfig
        )
        let flowers = seats[seat].flowers.compactMap { flowerKind(of: $0.kind) }
        guard let score = ScoringEngine.evaluateFlowerWin(flowers: flowers, context: ctx) else {
            return false
        }
        let label = flowerCount == 8 ? "大花糊!" : "小花糊!"
        announcement = TableAnnouncement(seat: seat, text: "\(seatWind(for: seat).chineseName)家 \(label)", tileKind: nil)
        finishRoundWithWin(winnerSeat: seat, loserSeat: nil, winningTile: nil, scoreResult: score)
        return true
    }

    private func finishRoundWithWin(
        winnerSeat: Int,
        loserSeat: Int?,
        winningTile: Tile?,
        scoreResult: ScoreResult
    ) {
        for i in 0..<4 {
            seats[i].score += scoreResult.scoreDeltas[i]
        }
        seats[winnerSeat].wins += 1
        if scoreResult.isSelfDraw {
            seats[winnerSeat].selfDraws += 1
        } else if let loser = loserSeat {
            seats[loser].dealIns += 1
        }

        let result = RoundResult(
            roundNumber: roundNumber,
            prevailingWind: currentPrevailingWind,
            handInWind: currentHandInWind,
            dealerSeat: dealerSeat,
            isDraw: false,
            winnerSeat: winnerSeat,
            loserSeat: loserSeat,
            winningTile: winningTile,
            scoreResult: scoreResult,
            revealedHands: seats.map(\.hand),
            revealedMelds: seats.map(\.melds),
            revealedFlowers: seats.map(\.flowers),
            cumulativeScores: seats.map(\.score)
        )
        roundHistory.append(result)
        phase = .roundEnded(result)
        turnDeadlineEpoch = nil
    }

    private func finishRoundWithDraw() {
        let result = RoundResult(
            roundNumber: roundNumber,
            prevailingWind: currentPrevailingWind,
            handInWind: currentHandInWind,
            dealerSeat: dealerSeat,
            isDraw: true,
            winnerSeat: nil,
            loserSeat: nil,
            winningTile: nil,
            scoreResult: nil,
            revealedHands: seats.map(\.hand),
            revealedMelds: seats.map(\.melds),
            revealedFlowers: seats.map(\.flowers),
            cumulativeScores: seats.map(\.score)
        )
        roundHistory.append(result)
        announcement = TableAnnouncement(seat: dealerSeat, text: "流局", tileKind: nil)
        phase = .roundEnded(result)
        turnDeadlineEpoch = nil
    }

    private func finishMatch() {
        let sortedSeats = (0..<4).sorted { a, b in
            if seats[a].score != seats[b].score { return seats[a].score > seats[b].score }
            return a < b
        }
        let standings = sortedSeats.enumerated().map { idx, seat in
            MatchResult.Standing(
                rank: idx + 1,
                seat: seat,
                name: seats[seat].info.name,
                totalScore: seats[seat].score,
                wins: seats[seat].wins,
                selfDraws: seats[seat].selfDraws,
                dealIns: seats[seat].dealIns
            )
        }
        phase = .matchEnded(MatchResult(standings: standings, roundHistory: roundHistory))
        turnDeadlineEpoch = nil
    }

    // MARK: - Legal Action Computation

    public func legalActions(for seat: Int) -> LegalActions {
        guard (0..<4).contains(seat) else { return LegalActions() }

        switch phase {
        case let .awaitingFlowerWinDecision(activeSeat, flowerCount, _, _):
            guard seat == activeSeat else { return LegalActions() }
            return LegalActions(
                canFlowerWin: true,
                flowerWinCount: flowerCount,
                canPass: true
            )

        case let .playerTurn(activeSeat, justCalledMeld):
            guard seat == activeSeat else { return LegalActions() }
            let hand = seats[seat].hand
            let winTile = hand.first { $0.id == seats[seat].lastDrawnTileId } ?? hand.last

            // Self-draw win check (not possible immediately after 上/碰)
            var canSelfDraw = false
            if !justCalledMeld {
                let ctx = makeSelfDrawContext(seat: seat, winningTile: winTile?.kind)
                canSelfDraw = ScoringEngine.evaluate(
                    concealedTiles: hand.map(\.kind),
                    exposedMelds: seats[seat].melds,
                    flowers: seats[seat].flowers.compactMap { flowerKind(of: $0.kind) },
                    context: ctx
                ) != nil
            }

            // Kong checks: 總例: 摸牌後（包括東家配牌及補槓後）可以開暗槓或加槓，但上/碰了牌後不能開槓
            var concealedKongs: [TileKind] = []
            var addedKongs: [TileKind] = []
            if !justCalledMeld && !wall.isEmpty {
                var kindCounts: [TileKind: Int] = [:]
                for t in hand { kindCounts[t.kind, default: 0] += 1 }
                concealedKongs = kindCounts.filter { $0.value == 4 }.map(\.key).sorted()

                let pongKinds = Set(seats[seat].melds.filter { $0.kind == .pong }.map(\.primaryKind))
                addedKongs = hand.map(\.kind).filter { pongKinds.contains($0) }
                addedKongs = Array(Set(addedKongs)).sorted()
            }

            // Can discard any tile except 食換 forbidden kinds (unless ALL tiles in hand are forbidden, edge safety)
            let forbidden = seats[seat].forbiddenDiscardKinds
            let effectiveForbidden = hand.allSatisfy { forbidden.contains($0.kind) } ? [] : Array(forbidden).sorted()

            return LegalActions(
                canDiscard: true,
                forbiddenDiscardKinds: effectiveForbidden,
                canSelfDrawWin: canSelfDraw,
                concealedKongKinds: concealedKongs,
                addedKongKinds: addedKongs
            )

        case let .awaitingClaims(discarderSeat, tile, eligibleSeats, responses):
            guard eligibleSeats.contains(seat), responses[seat] == nil else { return LegalActions() }
            return computeClaimLegalActions(for: seat, discarderSeat: discarderSeat, tile: tile)

        case let .awaitingRobKong(_, _, _, eligibleSeats, responses):
            guard eligibleSeats.contains(seat), responses[seat] == nil else { return LegalActions() }
            return LegalActions(canClaimWin: true, canPass: true)

        default:
            return LegalActions()
        }
    }

    private func computeClaimLegalActions(for seat: Int, discarderSeat: Int, tile: Tile) -> LegalActions {
        var legal = LegalActions()
        let hand = seats[seat].hand
        let sameKindTiles = hand.filter { $0.kind == tile.kind }

        // 1. 食糊 (check 過水: 蘇州過後無艇搭)
        if !seats[seat].passedWinKindsThisCycle.contains(tile.kind) {
            let concealed = hand.map(\.kind) + [tile.kind]
            let isEarthly = (totalDiscardsInRound == 1 && !dealerDeclaredKongBeforeFirstDiscard && discarderSeat == dealerSeat)
            let ctx = WinContext(
                winnerSeat: seat,
                seatWind: seatWind(for: seat),
                prevailingWind: currentPrevailingWind,
                isSelfDraw: false,
                winningTile: tile.kind,
                discarderSeat: discarderSeat,
                isEarthlyHand: isEarthly,
                baoPaiSeat: seats[seat].baoPaiSeat,
                baoPaiReason: seats[seat].baoPaiReason,
                ruleConfig: ruleConfig
            )
            if ScoringEngine.evaluate(
                concealedTiles: concealed,
                exposedMelds: seats[seat].melds,
                flowers: seats[seat].flowers.compactMap { flowerKind(of: $0.kind) },
                context: ctx
            ) != nil {
                legal.canClaimWin = true
            }
        }

        // Check 包牌 restriction for same-cycle repeated meld claim (總例: 碰/上跟張若牽涉包牌責任則禁止)
        let isDragon: Bool = {
            if case .dragon = tile.kind { return true }
            return false
        }()
        let blockedByBaoPai = seats[seat].passedOrDiscardedMeldKindsThisCycle.contains(tile.kind) &&
            wouldTriggerBaoPai(seat: seat, tileKind: tile.kind, isDragon: isDragon)

        // 2. 大明槓 (needs 3 in hand + wall not empty)
        if sameKindTiles.count >= 3 && !wall.isEmpty && !blockedByBaoPai {
            legal.canClaimExposedKong = true
        }

        // 3. 碰 (needs 2 in hand)
        if sameKindTiles.count >= 2 && !blockedByBaoPai {
            legal.canClaimPong = true
        }

        // 4. 上 (ONLY from 上家, i.e. seat == (discarderSeat + 1) % 4)
        if seat == (discarderSeat + 1) % 4 && !blockedByBaoPai {
            if case let .suit(suit, rank) = tile.kind {
                var options: [ChowOption] = []
                let patterns: [(Int, Int)] = [(rank - 2, rank - 1), (rank - 1, rank + 1), (rank + 1, rank + 2)]
                for (r1, r2) in patterns where (1...9).contains(r1) && (1...9).contains(r2) {
                    if let t1 = hand.first(where: { $0.kind == .suit(suit, r1) }),
                       let t2 = hand.first(where: { $0.kind == .suit(suit, r2) }) {
                        let resulting = [t1.kind, t2.kind, tile.kind].sorted()
                        options.append(ChowOption(handTiles: [t1, t2], resultingKinds: resulting))
                    }
                }
                legal.chowOptions = options
            }
        }

        if legal.hasAnyClaim {
            legal.canPass = true
        }
        return legal
    }

    private func makeSelfDrawContext(seat: Int, winningTile: TileKind?) -> WinContext {
        let isHeavenly = (seat == dealerSeat && !dealerHasMadeFirstMove && !dealerDeclaredKongBeforeFirstDiscard && totalDiscardsInRound == 0)
        return WinContext(
            winnerSeat: seat,
            seatWind: seatWind(for: seat),
            prevailingWind: currentPrevailingWind,
            isSelfDraw: true,
            winningTile: winningTile,
            discarderSeat: nil,
            isRobbingKong: false,
            consecutiveKongDraws: (activeKongSeat == seat) ? consecutiveKongDraws : 0,
            isLastWallTile: wall.isEmpty,
            isHeavenlyHand: isHeavenly,
            isEarthlyHand: false,
            baoPaiSeat: seats[seat].baoPaiSeat,
            baoPaiReason: seats[seat].baoPaiReason,
            ruleConfig: ruleConfig
        )
    }

    private func flowerKind(of kind: TileKind) -> FlowerKind? {
        if case let .flower(f) = kind { return f }
        return nil
    }

    private func refreshDeadline() {
        if ruleConfig.turnTimeoutSeconds > 0 {
            turnDeadlineEpoch = Date().timeIntervalSince1970 + TimeInterval(ruleConfig.turnTimeoutSeconds)
        } else {
            turnDeadlineEpoch = nil
        }
    }

    // MARK: - Pending Seats & View Snapshot Generation

    /// Returns seats currently expected to act (used by Coordinator to drive AI or timeouts).
    public func seatsAwaitingAction() -> [Int] {
        switch phase {
        case let .playerTurn(activeSeat, _):
            return [activeSeat]
        case let .awaitingFlowerWinDecision(activeSeat, _, _, _):
            return [activeSeat]
        case let .awaitingClaims(_, _, eligible, responses):
            return eligible.subtracting(responses.keys).sorted()
        case let .awaitingRobKong(_, _, _, eligible, responses):
            return eligible.subtracting(responses.keys).sorted()
        default:
            return []
        }
    }

    /// Generates a sanitized, private `PlayerViewState` tailored strictly for `viewerSeat`.
    public func viewState(for viewerSeat: Int) -> PlayerViewState {
        let publicSeats = (0..<4).map { s in
            PublicSeatState(
                seat: s,
                info: seats[s].info,
                wind: seatWind(for: s),
                isDealer: s == dealerSeat,
                score: seats[s].score,
                concealedCount: seats[s].hand.count,
                melds: seats[s].melds,
                flowers: seats[s].flowers,
                discards: seats[s].discards,
                hasBaoPaiWarning: seats[s].baoPaiSeat != nil,
                baoPaiLiableSeat: seats[s].baoPaiSeat,
                baoPaiReason: seats[s].baoPaiReason
            )
        }

        let publicPhase: PublicPhase = {
            switch phase {
            case .waitingToStart: return .waitingToStart
            case let .playerTurn(activeSeat, _): return .playerTurn(activeSeat: activeSeat)
            case let .awaitingFlowerWinDecision(activeSeat, flowerCount, _, _):
                return .awaitingFlowerWinDecision(activeSeat: activeSeat, flowerCount: flowerCount)
            case let .awaitingClaims(discarderSeat, tile, _, _):
                return .awaitingClaims(discarderSeat: discarderSeat, tile: tile)
            case let .awaitingRobKong(kongerSeat, tile, isConcealedKong, _, _):
                return .awaitingRobKong(kongerSeat: kongerSeat, tile: tile, isConcealedKong: isConcealedKong)
            case let .roundEnded(res): return .roundEnded(res)
            case let .matchEnded(res): return .matchEnded(res)
            }
        }()

        // Compute 叫糊 hints when viewer has a waiting hand (3n + 1 tiles)
        var waitingHints: [TileKind] = []
        let myHand = seats[viewerSeat].hand
        let expectedWaitingCount = (4 - seats[viewerSeat].melds.count) * 3 + 1
        if myHand.count == expectedWaitingCount && !isRoundEnded && !isMatchEnded {
            waitingHints = ScoringEngine.waitingTiles(
                concealedTiles: myHand.map(\.kind),
                exposedMelds: seats[viewerSeat].melds,
                flowers: seats[viewerSeat].flowers.compactMap { flowerKind(of: $0.kind) },
                seatWind: seatWind(for: viewerSeat),
                prevailingWind: currentPrevailingWind,
                ruleConfig: ruleConfig
            ).map(\.tile)
        }

        return PlayerViewState(
            viewerSeat: viewerSeat,
            ruleConfig: ruleConfig,
            roundNumber: roundNumber,
            prevailingWind: currentPrevailingWind,
            handInWind: currentHandInWind,
            dealerSeat: dealerSeat,
            dice: dice,
            wallBreakSeat: wallBreakSeat,
            remainingWallCount: wall.count,
            phase: publicPhase,
            seats: publicSeats,
            myHand: myHand,
            myLastDrawnTileId: seats[viewerSeat].lastDrawnTileId,
            legalActions: legalActions(for: viewerSeat),
            waitingHints: waitingHints,
            lastDiscardSeat: lastDiscardSeat,
            lastDiscardTile: lastDiscardTile,
            announcement: announcement,
            turnDeadlineEpoch: turnDeadlineEpoch,
            stateVersion: stateVersion
        )
    }
}
