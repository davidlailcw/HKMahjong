import Foundation

/// Contextual information needed to evaluate a winning hand under 香港麻雀總例.
public struct WinContext: Sendable {
    public let winnerSeat: Int
    public let seatWind: Wind
    public let prevailingWind: Wind
    public let isSelfDraw: Bool
    public let winningTile: TileKind?
    public let discarderSeat: Int?
    public let isRobbingKong: Bool
    /// Consecutive kongs declared immediately before this draw (0 = none, 1 = 槓上自摸, >=2 = 槓上槓自摸).
    /// Reset to 0 whenever a flower tile is drawn (總例: 摸花等於狀態重設).
    public let consecutiveKongDraws: Int
    /// True if winning tile was the final tile of the wall (海底撈月).
    public let isLastWallTile: Bool
    /// True if dealer wins on initial dealt 14 tiles before any discard/kong (天糊).
    public let isHeavenlyHand: Bool
    /// True if non-dealer wins on dealer's very first discard without any kong/call before it (地糊).
    public let isEarthlyHand: Bool
    /// Active 包牌 liable seat (包後不包先), if any.
    public let baoPaiSeat: Int?
    public let baoPaiReason: BaoPaiReason?
    public let ruleConfig: RuleConfig

    public init(
        winnerSeat: Int,
        seatWind: Wind,
        prevailingWind: Wind,
        isSelfDraw: Bool,
        winningTile: TileKind?,
        discarderSeat: Int? = nil,
        isRobbingKong: Bool = false,
        consecutiveKongDraws: Int = 0,
        isLastWallTile: Bool = false,
        isHeavenlyHand: Bool = false,
        isEarthlyHand: Bool = false,
        baoPaiSeat: Int? = nil,
        baoPaiReason: BaoPaiReason? = nil,
        ruleConfig: RuleConfig = .hkmaWithFlowers
    ) {
        self.winnerSeat = winnerSeat
        self.seatWind = seatWind
        self.prevailingWind = prevailingWind
        self.isSelfDraw = isSelfDraw
        self.winningTile = winningTile
        self.discarderSeat = discarderSeat
        self.isRobbingKong = isRobbingKong
        self.consecutiveKongDraws = consecutiveKongDraws
        self.isLastWallTile = isLastWallTile
        self.isHeavenlyHand = isHeavenlyHand
        self.isEarthlyHand = isEarthlyHand
        self.baoPaiSeat = baoPaiSeat
        self.baoPaiReason = baoPaiReason
        self.ruleConfig = ruleConfig
    }
}

/// Internal decomposition of concealed tiles into melds + pair.
public struct HandDecomposition: Hashable, Sendable {
    public enum GroupKind: Hashable, Sendable {
        case concealedChow(Suit, Int) // starting rank
        case concealedPung(TileKind)
        case exposedChow(Suit, Int)
        case exposedPung(TileKind)
        case exposedKong(TileKind)
        case addedKong(TileKind)
        case concealedKong(TileKind)

        public var isChow: Bool {
            switch self {
            case .concealedChow, .exposedChow: return true
            default: return false
            }
        }

        public var isPungOrKong: Bool { !isChow }

        public var isKong: Bool {
            switch self {
            case .exposedKong, .addedKong, .concealedKong: return true
            default: return false
            }
        }

        public var isConcealedPungOnly: Bool {
            if case .concealedPung = self { return true }
            return false
        }

        public var tiles: [TileKind] {
            switch self {
            case let .concealedChow(suit, r), let .exposedChow(suit, r):
                return [.suit(suit, r), .suit(suit, r + 1), .suit(suit, r + 2)]
            case let .concealedPung(k), let .exposedPung(k):
                return [k, k, k]
            case let .exposedKong(k), let .addedKong(k), let .concealedKong(k):
                return [k, k, k, k]
            }
        }

        public var tripletKind: TileKind? {
            switch self {
            case let .concealedPung(k), let .exposedPung(k),
                 let .exposedKong(k), let .addedKong(k), let .concealedKong(k):
                return k
            default:
                return nil
            }
        }
    }

    public let groups: [GroupKind]
    public let pair: TileKind
    /// True if the winning discard completed a pung (making it 明坎 rather than 暗坎).
    public let discardCompletedPung: Bool
}

/// Authoritative 香港麻雀協會《香港麻雀總例》 scoring & hand validation engine.
public enum ScoringEngine {

    // MARK: - Public API

    /// Evaluates a flower win (小花糊 7張花 / 大花糊 8張花).
    /// Per 總例:
    /// - 大花糊 (8花): 例牌 10番
    /// - 小花糊 (7花): 3番自摸, 不加計自摸1番; 可加計海底撈月、槓上自摸及槓上槓自摸
    public static func evaluateFlowerWin(
        flowers: [FlowerKind],
        context: WinContext
    ) -> ScoreResult? {
        guard context.ruleConfig.useFlowers else { return nil }
        let uniqueCount = Set(flowers).count
        guard uniqueCount == 7 || uniqueCount == 8 else { return nil }

        var items: [FanItem] = []
        if uniqueCount == 8 {
            items.append(FanItem(type: .eightFlowers))
        } else {
            items.append(FanItem(type: .sevenFlowers))
            if context.consecutiveKongDraws >= 2 {
                items.append(FanItem(type: .doubleKongReplacementWin))
            } else if context.consecutiveKongDraws == 1 {
                items.append(FanItem(type: .kongReplacementWin))
            }
            if context.isLastWallTile {
                items.append(FanItem(type: .lastTileSelfDraw))
            }
        }

        let isLimit = items.contains { $0.type.isLimitHand }
        let rawFan = isLimit ? context.ruleConfig.maxFan : items.reduce(0) { $0 + $1.fan }
        let cappedFan = min(rawFan, context.ruleConfig.maxFan)
        guard cappedFan >= context.ruleConfig.minFan else { return nil }

        let (deltas, wonPoints, respSeat, reason) = computePayments(
            cappedFan: cappedFan,
            isSelfDraw: true,
            isRobbingKong: false,
            isKongReplacementWin: context.consecutiveKongDraws > 0,
            winnerSeat: context.winnerSeat,
            discarderSeat: nil,
            baoPaiSeat: context.baoPaiSeat,
            baoPaiReason: context.baoPaiReason
        )

        return ScoreResult(
            fanItems: items,
            rawFan: rawFan,
            cappedFan: cappedFan,
            isLimitHand: isLimit || cappedFan >= context.ruleConfig.maxFan,
            isSelfDraw: true,
            isFlowerWin: true,
            scoreDeltas: deltas,
            totalWonPoints: wonPoints,
            responsibleSeat: respSeat,
            baoPaiReason: reason,
            arrangedGroups: [],
            arrangedPair: nil
        )
    }

    /// Evaluates a standard or special (十三么) winning hand.
    /// Automatically chooses the highest-fan interpretation when multiple decompositions exist.
    /// Returns nil if the hand is not a valid winning shape or does not meet `minFan`.
    public static func evaluate(
        concealedTiles: [TileKind],
        exposedMelds: [Meld],
        flowers: [FlowerKind],
        context: WinContext
    ) -> ScoreResult? {
        // Expected concealed count: (4 - exposedMelds.count) * 3 + 2
        let expectedConcealed = (4 - exposedMelds.count) * 3 + 2
        guard concealedTiles.count == expectedConcealed else { return nil }

        var candidates: [ScoreResult] = []

        // 1. Check 十三么 (only valid with 0 exposed melds and 14 concealed tiles)
        if exposedMelds.isEmpty && isThirteenOrphans(concealedTiles) {
            if let result = buildLimitScore(
                limitFans: collectCommonLimits(context: context, extra: [.thirteenOrphans]),
                context: context,
                arrangedGroups: [concealedTiles.sorted()],
                arrangedPair: nil
            ) {
                candidates.append(result)
            }
        }

        // 2. Check 九子連環 (門清: 0 exposed melds including 0 concealed kongs)
        if exposedMelds.isEmpty && isNineGates(
            concealedTiles: concealedTiles,
            winningTile: context.winningTile,
            isSelfDraw: context.isSelfDraw
        ) {
            if let result = buildLimitScore(
                limitFans: collectCommonLimits(context: context, extra: [.nineGates]),
                context: context,
                arrangedGroups: [concealedTiles.sorted()],
                arrangedPair: nil
            ) {
                candidates.append(result)
            }
        }

        // 3. Standard decompositions (4 groups + 1 pair)
        let decompositions = findDecompositions(
            concealedTiles: concealedTiles,
            exposedMelds: exposedMelds,
            winningTile: context.winningTile,
            isSelfDraw: context.isSelfDraw
        )

        for decomp in decompositions {
            if let result = scoreDecomposition(
                decomp,
                exposedMelds: exposedMelds,
                flowers: flowers,
                context: context
            ) {
                candidates.append(result)
            }
        }

        // Pick highest-fan interpretation (總例: 如果同一手糊牌可以有兩個或以上解讀方法，以番數較高的解讀方法解讀)
        return candidates.max { a, b in
            if a.cappedFan != b.cappedFan { return a.cappedFan < b.cappedFan }
            if a.rawFan != b.rawFan { return a.rawFan < b.rawFan }
            return a.fanItems.count < b.fanItems.count
        }
    }

    /// Returns true if the 14-tile hand is 十三么.
    public static func isThirteenOrphans(_ tiles: [TileKind]) -> Bool {
        guard tiles.count == 14 else { return false }
        let tileSet = Set(tiles)
        return tileSet == TileKind.thirteenOrphanKinds
    }

    /// Returns true if the 14-tile hand satisfies 九子連環.
    /// 總例: 門清集齊同花式 1112345678999 另加任何一隻同花式牌食糊。自摸集齊牌型就可以食，食出銃必定要叫九扉。
    public static func isNineGates(
        concealedTiles: [TileKind],
        winningTile: TileKind?,
        isSelfDraw: Bool
    ) -> Bool {
        guard concealedTiles.count == 14 else { return false }
        guard let firstSuit = concealedTiles.first?.suitValue else { return false }
        var counts = Array(repeating: 0, count: 10) // 1...9
        for tile in concealedTiles {
            guard case let .suit(s, r) = tile, s == firstSuit else { return false }
            counts[r] += 1
        }

        let required = [0, 3, 1, 1, 1, 1, 1, 1, 1, 3]
        if !isSelfDraw {
            // 食出銃必定要叫九扉: removing winningTile must leave exact 1112345678999
            guard let win = winningTile, case let .suit(ws, wr) = win, ws == firstSuit else {
                return false
            }
            var beforeWin = counts
            guard beforeWin[wr] > 0 else { return false }
            beforeWin[wr] -= 1
            return beforeWin == required
        } else {
            // 自摸: counts >= required everywhere (total 14 = 13 + 1 extra)
            for r in 1...9 {
                if counts[r] < required[r] { return false }
            }
            return true
        }
    }

    /// Computes all tile kinds that would complete a valid winning hand (meeting `minFan`) for a 13-tile hand.
    /// Useful for 叫糊/聽牌提示 and AI evaluation.
    public static func waitingTiles(
        concealedTiles: [TileKind],
        exposedMelds: [Meld],
        flowers: [FlowerKind],
        seatWind: Wind,
        prevailingWind: Wind,
        ruleConfig: RuleConfig
    ) -> [(tile: TileKind, maxDiscardFan: Int, maxSelfDrawFan: Int)] {
        var results: [(TileKind, Int, Int)] = []
        for candidate in TileKind.allStandardKinds {
            let handWithTile = concealedTiles + [candidate]
            let discardCtx = WinContext(
                winnerSeat: 0,
                seatWind: seatWind,
                prevailingWind: prevailingWind,
                isSelfDraw: false,
                winningTile: candidate,
                discarderSeat: 1,
                ruleConfig: ruleConfig
            )
            let selfDrawCtx = WinContext(
                winnerSeat: 0,
                seatWind: seatWind,
                prevailingWind: prevailingWind,
                isSelfDraw: true,
                winningTile: candidate,
                ruleConfig: ruleConfig
            )
            let dScore = evaluate(concealedTiles: handWithTile, exposedMelds: exposedMelds, flowers: flowers, context: discardCtx)
            let sScore = evaluate(concealedTiles: handWithTile, exposedMelds: exposedMelds, flowers: flowers, context: selfDrawCtx)
            if dScore != nil || sScore != nil {
                results.append((candidate, dScore?.cappedFan ?? 0, sScore?.cappedFan ?? 0))
            }
        }
        return results
    }

    /// Checks whether a 14-tile hand has ANY valid winning shape (ignoring minimum fan).
    public static func hasValidWinningShape(
        concealedTiles: [TileKind],
        exposedMelds: [Meld]
    ) -> Bool {
        if exposedMelds.isEmpty && isThirteenOrphans(concealedTiles) { return true }
        return !findDecompositions(
            concealedTiles: concealedTiles,
            exposedMelds: exposedMelds,
            winningTile: nil,
            isSelfDraw: true
        ).isEmpty
    }

    // MARK: - Decomposition Solver

    public static func findDecompositions(
        concealedTiles: [TileKind],
        exposedMelds: [Meld],
        winningTile: TileKind?,
        isSelfDraw: Bool
    ) -> [HandDecomposition] {
        let neededConcealedGroups = 4 - exposedMelds.count
        guard concealedTiles.count == neededConcealedGroups * 3 + 2 else { return [] }

        let baseGroups: [HandDecomposition.GroupKind] = exposedMelds.map { meld in
            switch meld.kind {
            case .chow:
                let first = meld.primaryKind
                if case let .suit(s, r) = first {
                    return .exposedChow(s, r)
                }
                return .exposedPung(first)
            case .pong:
                return .exposedPung(meld.primaryKind)
            case .exposedKong:
                return .exposedKong(meld.primaryKind)
            case .addedKong:
                return .addedKong(meld.primaryKind)
            case .concealedKong:
                return .concealedKong(meld.primaryKind)
            }
        }

        // Count tiles by sortIndex (0..<34)
        var counts = Array(repeating: 0, count: 34)
        for t in concealedTiles {
            guard t.sortIndex < 34 else { return [] }
            counts[t.sortIndex] += 1
        }

        var results = Set<HandDecomposition>()

        // Try every possible pair
        for pairIdx in 0..<34 where counts[pairIdx] >= 2 {
            counts[pairIdx] -= 2
            let pairKind = TileKind.allStandardKinds[pairIdx]
            var currentGroups: [HandDecomposition.GroupKind] = []
            searchGroups(
                counts: &counts,
                startIndex: 0,
                remainingGroups: neededConcealedGroups,
                currentGroups: &currentGroups
            ) { foundConcealed in
                let allGroups = baseGroups + foundConcealed

                // Determine whether winning on a discard completed a pung (relevant for 坎坎糊)
                if isSelfDraw {
                    results.insert(HandDecomposition(
                        groups: allGroups,
                        pair: pairKind,
                        discardCompletedPung: false
                    ))
                } else if let win = winningTile {
                    // Can the winning tile be attributed to the pair (單吊)?
                    if pairKind == win {
                        results.insert(HandDecomposition(
                            groups: allGroups,
                            pair: pairKind,
                            discardCompletedPung: false
                        ))
                    }
                    // Or did it complete a concealed chow (not affecting 坎坎糊 since chows already disqualify it)?
                    let completesChow = foundConcealed.contains { g in
                        g.isChow && g.tiles.contains(win)
                    }
                    if completesChow {
                        results.insert(HandDecomposition(
                            groups: allGroups,
                            pair: pairKind,
                            discardCompletedPung: false
                        ))
                    }
                    // Or did it complete a pung (對碰出銃 -> that pung becomes 明坎)?
                    let completesPung = foundConcealed.contains { g in
                        if case let .concealedPung(k) = g, k == win { return true }
                        return false
                    }
                    if completesPung {
                        results.insert(HandDecomposition(
                            groups: allGroups,
                            pair: pairKind,
                            discardCompletedPung: true
                        ))
                    }
                } else {
                    results.insert(HandDecomposition(
                        groups: allGroups,
                        pair: pairKind,
                        discardCompletedPung: false
                    ))
                }
            }
            counts[pairIdx] += 2
        }

        return Array(results)
    }

    private static func searchGroups(
        counts: inout [Int],
        startIndex: Int,
        remainingGroups: Int,
        currentGroups: inout [HandDecomposition.GroupKind],
        onFound: ([HandDecomposition.GroupKind]) -> Void
    ) {
        if remainingGroups == 0 {
            onFound(currentGroups)
            return
        }

        // Find first non-zero count at or after startIndex
        var idx = startIndex
        while idx < 34 && counts[idx] == 0 {
            idx += 1
        }
        guard idx < 34 else { return }

        // Branch 1: Try triplet (暗坎)
        if counts[idx] >= 3 {
            counts[idx] -= 3
            currentGroups.append(.concealedPung(TileKind.allStandardKinds[idx]))
            searchGroups(
                counts: &counts,
                startIndex: idx,
                remainingGroups: remainingGroups - 1,
                currentGroups: &currentGroups,
                onFound: onFound
            )
            currentGroups.removeLast()
            counts[idx] += 3
        }

        // Branch 2: Try chow (暗順) if number tile with rank 1...7
        if idx < 27 {
            let suitIdx = idx / 9
            let rank = (idx % 9) + 1
            if rank <= 7 && counts[idx + 1] > 0 && counts[idx + 2] > 0 {
                counts[idx] -= 1
                counts[idx + 1] -= 1
                counts[idx + 2] -= 1
                let suit = Suit(rawValue: suitIdx)!
                currentGroups.append(.concealedChow(suit, rank))
                searchGroups(
                    counts: &counts,
                    startIndex: idx,
                    remainingGroups: remainingGroups - 1,
                    currentGroups: &currentGroups,
                    onFound: onFound
                )
                currentGroups.removeLast()
                counts[idx] += 1
                counts[idx + 1] += 1
                counts[idx + 2] += 1
            }
        }
    }

    // MARK: - Scoring a Single Decomposition

    private static func scoreDecomposition(
        _ decomp: HandDecomposition,
        exposedMelds: [Meld],
        flowers: [FlowerKind],
        context: WinContext
    ) -> ScoreResult? {
        let allTiles = decomp.groups.flatMap(\.tiles) + [decomp.pair, decomp.pair]
        let arrangedGroups = decomp.groups.map(\.tiles)

        // Check 例牌 (10番 Limit Hands) first
        var limits = collectCommonLimits(context: context, extra: [])

        // 十八羅漢: 4 kongs
        if decomp.groups.filter(\.isKong).count == 4 {
            limits.append(.fourKongs)
        }

        // 坎坎糊: 4 concealed pungs, NO kongs at all, and if won by discard must be 單吊
        let concealedPungCount = decomp.groups.filter(\.isConcealedPungOnly).count
        if concealedPungCount == 4 && !decomp.discardCompletedPung {
            limits.append(.fourConcealedPungs)
        }

        // 全番子: all tiles are honors
        if allTiles.allSatisfy(\.isHonor) {
            limits.append(.allHonors)
        }

        // 清么九: all tiles are terminals (1 or 9, no honors)
        if allTiles.allSatisfy(\.isTerminal) {
            limits.append(.pureTerminals)
        }

        // 大四喜 / 小四喜
        let windGroupCount = decomp.groups.filter {
            if let k = $0.tripletKind, case .wind = k { return true }
            return false
        }.count
        let isWindPair: Bool = {
            if case .wind = decomp.pair { return true }
            return false
        }()

        if windGroupCount == 4 {
            limits.append(.bigFourWinds)
        } else if windGroupCount == 3 && isWindPair {
            limits.append(.smallFourWinds)
        }

        if !limits.isEmpty {
            return buildLimitScore(
                limitFans: limits,
                context: context,
                arrangedGroups: arrangedGroups,
                arrangedPair: decomp.pair
            )
        }

        // Otherwise accumulate regular fans under 完全複合原則
        var items: [FanItem] = []

        // 1. Suit purity: 清一色 (7) / 混一色 (3)
        let numberSuits = Set(allTiles.compactMap(\.suitValue))
        let hasHonors = allTiles.contains(where: \.isHonor)
        if numberSuits.count == 1 && !hasHonors {
            items.append(FanItem(type: .pureOneSuit))
        } else if numberSuits.count == 1 && hasHonors {
            items.append(FanItem(type: .mixedOneSuit))
        }

        // 2. Shape: 平糊 (1) / 對對糊 (3)
        let allChows = decomp.groups.allSatisfy(\.isChow)
        let allPungsOrKongs = decomp.groups.allSatisfy(\.isPungOrKong)
        if allChows {
            items.append(FanItem(type: .pingHu))
        } else if allPungsOrKongs {
            items.append(FanItem(type: .allPungs))
        }

        // 3. 花么 (1番, 加計對對糊): only 1, 9, honors (both terminals and honors present, since pure cases are 例牌)
        if allTiles.allSatisfy(\.isTerminalOrHonor) && hasHonors && allTiles.contains(where: \.isTerminal) {
            items.append(FanItem(type: .mixedTerminals))
        }

        // 4. 三元牌 (1番 each) + 小三元 (3番) / 大三元 (5番)
        // 總例: 小三元另外加計三元牌實為五番；大三元另外加計三元牌實為八番
        var dragonPungs: [Dragon] = []
        for group in decomp.groups {
            if let k = group.tripletKind, case let .dragon(d) = k {
                dragonPungs.append(d)
                items.append(FanItem(type: .dragonPung, detail: d.chineseName, fan: 1))
            }
        }
        let isDragonPair: Bool = {
            if case .dragon = decomp.pair { return true }
            return false
        }()
        if dragonPungs.count == 3 {
            items.append(FanItem(type: .bigThreeDragons))
        } else if dragonPungs.count == 2 && isDragonPair {
            items.append(FanItem(type: .smallThreeDragons))
        }

        // 5. 風牌 (門風 1番, 圈風 1番, 重疊計2番)
        for group in decomp.groups {
            if let k = group.tripletKind, case let .wind(w) = k {
                if w == context.seatWind {
                    items.append(FanItem(type: .seatWind, detail: "\(w.chineseName)位", fan: 1))
                }
                if w == context.prevailingWind {
                    items.append(FanItem(type: .prevailingWind, detail: "\(w.chineseName)圈", fan: 1))
                }
            }
        }

        // 6. 花牌番種 (花牌規則限定) vs 門前清 (無花規則限定)
        if context.ruleConfig.useFlowers {
            if flowers.isEmpty {
                items.append(FanItem(type: .noFlower))
            } else {
                // 正花 (門風花): seatNumber == seatWind.flowerNumber
                let seatNum = context.seatWind.flowerNumber
                for f in flowers where f.seatNumber == seatNum {
                    items.append(FanItem(type: .seatFlower, detail: f.chineseName, fan: 1))
                }
                // 一台花: all 4 seasons or all 4 plants (另計正花)
                let seasonsCount = flowers.filter { $0.group == .seasons }.count
                let plantsCount = flowers.filter { $0.group == .plants }.count
                if seasonsCount == 4 {
                    items.append(FanItem(type: .flowerSet, detail: "春夏秋冬", fan: 1))
                }
                if plantsCount == 4 {
                    items.append(FanItem(type: .flowerSet, detail: "梅蘭菊竹", fan: 1))
                }
            }
        } else {
            // 無花規則限定: 門前清 (無吃、碰、明槓、暗槓)
            if exposedMelds.isEmpty {
                items.append(FanItem(type: .concealedHand))
            }
        }

        // 7. Situational fans
        if context.isSelfDraw {
            items.append(FanItem(type: .selfDraw))
        }
        if context.isRobbingKong {
            items.append(FanItem(type: .robbingKong))
        }
        if context.consecutiveKongDraws == 1 {
            items.append(FanItem(type: .kongReplacementWin))
        }
        if context.isLastWallTile && context.isSelfDraw {
            items.append(FanItem(type: .lastTileSelfDraw))
        }

        let rawFan = items.reduce(0) { $0 + $1.fan }
        let cappedFan = min(rawFan, context.ruleConfig.maxFan)
        guard cappedFan >= context.ruleConfig.minFan else { return nil }

        let (deltas, wonPoints, respSeat, reason) = computePayments(
            cappedFan: cappedFan,
            isSelfDraw: context.isSelfDraw,
            isRobbingKong: context.isRobbingKong,
            isKongReplacementWin: context.consecutiveKongDraws > 0,
            winnerSeat: context.winnerSeat,
            discarderSeat: context.discarderSeat,
            baoPaiSeat: context.baoPaiSeat,
            baoPaiReason: context.baoPaiReason
        )

        return ScoreResult(
            fanItems: items,
            rawFan: rawFan,
            cappedFan: cappedFan,
            isLimitHand: cappedFan >= context.ruleConfig.maxFan,
            isSelfDraw: context.isSelfDraw,
            isFlowerWin: false,
            scoreDeltas: deltas,
            totalWonPoints: wonPoints,
            responsibleSeat: respSeat,
            baoPaiReason: reason,
            arrangedGroups: arrangedGroups,
            arrangedPair: decomp.pair
        )
    }

    private static func collectCommonLimits(context: WinContext, extra: [FanType]) -> [FanType] {
        var limits = extra
        if context.isHeavenlyHand {
            limits.append(.heavenlyHand)
        }
        if context.isEarthlyHand {
            limits.append(.earthlyHand)
        }
        if context.consecutiveKongDraws >= 2 && context.isSelfDraw {
            limits.append(.doubleKongReplacementWin)
        }
        return limits
    }

    private static func buildLimitScore(
        limitFans: [FanType],
        context: WinContext,
        arrangedGroups: [[TileKind]],
        arrangedPair: TileKind?
    ) -> ScoreResult? {
        let items = limitFans.map { FanItem(type: $0) }
        let cappedFan = context.ruleConfig.maxFan
        let (deltas, wonPoints, respSeat, reason) = computePayments(
            cappedFan: cappedFan,
            isSelfDraw: context.isSelfDraw,
            isRobbingKong: context.isRobbingKong,
            isKongReplacementWin: context.consecutiveKongDraws > 0,
            winnerSeat: context.winnerSeat,
            discarderSeat: context.discarderSeat,
            baoPaiSeat: context.baoPaiSeat,
            baoPaiReason: context.baoPaiReason
        )

        return ScoreResult(
            fanItems: items,
            rawFan: cappedFan,
            cappedFan: cappedFan,
            isLimitHand: true,
            isSelfDraw: context.isSelfDraw,
            isFlowerWin: false,
            scoreDeltas: deltas,
            totalWonPoints: wonPoints,
            responsibleSeat: respSeat,
            baoPaiReason: reason,
            arrangedGroups: arrangedGroups,
            arrangedPair: arrangedPair
        )
    }

    // MARK: - 得分授受法 (Payment Calculation)

    /// Computes net score transfers per seat (0..3) according to 香港麻雀總例:
    /// 1. 搶槓當自摸: 開槓者一人支付 3 × 自摸分，並取代原有包牌責任。
    /// 2. 自摸 + 包牌 (非槓後自摸): 包牌者一人支付 3 × 自摸分。
    /// 3. 自摸 (無包牌 或 槓後自摸不用包): 其餘三家各付 自摸分。
    /// 4. 出銃: 出銃者一人支付 出銃分。
    public static func computePayments(
        cappedFan: Int,
        isSelfDraw: Bool,
        isRobbingKong: Bool,
        isKongReplacementWin: Bool,
        winnerSeat: Int,
        discarderSeat: Int?,
        baoPaiSeat: Int?,
        baoPaiReason: BaoPaiReason?
    ) -> (deltas: [Int], totalWon: Int, responsibleSeat: Int?, reason: BaoPaiReason?) {
        var deltas = [0, 0, 0, 0]

        if isRobbingKong, let konger = discarderSeat {
            // 搶槓當自摸 (包三家自摸分，取代原有包則)
            let total = HKScoreTable.selfDrawScorePerPlayer(forFan: cappedFan) * 3
            deltas[konger] = -total
            deltas[winnerSeat] = total
            return (deltas, total, konger, .robbingKongAsSelfDraw)
        }

        if isSelfDraw {
            let perPlayer = HKScoreTable.selfDrawScorePerPlayer(forFan: cappedFan)
            let total = perPlayer * 3
            // 總例: 槓後自摸不用包
            if let liable = baoPaiSeat, !isKongReplacementWin, liable != winnerSeat {
                deltas[liable] = -total
                deltas[winnerSeat] = total
                return (deltas, total, liable, baoPaiReason)
            } else {
                for seat in 0..<4 where seat != winnerSeat {
                    deltas[seat] = -perPlayer
                }
                deltas[winnerSeat] = total
                return (deltas, total, nil, nil)
            }
        } else {
            // 出銃: 出銃者獨力承擔失分
            let amount = HKScoreTable.discardScore(forFan: cappedFan)
            if let discarder = discarderSeat {
                deltas[discarder] = -amount
                deltas[winnerSeat] = amount
            }
            return (deltas, amount, discarderSeat, nil)
        }
    }
}
