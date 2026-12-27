import Foundation

/// Strategic Hong Kong Mahjong AI bot tailored to 3-fan minimum (三番起糊) play.
public enum MahjongAI {

    /// Chooses the best legal action for the seat represented by `view`.
    public static func chooseAction(for view: PlayerViewState) -> PlayerAction {
        let legal = view.legalActions

        // 1. Always take a winning move immediately!
        if legal.canFlowerWin {
            return .declareFlowerWin
        }
        if legal.canSelfDrawWin {
            return .declareSelfDrawWin
        }
        if legal.canClaimWin {
            return .claimWin
        }

        // 2. Claiming on opponent's discard: balance fan potential (3-fan minimum) & hand speed
        if legal.hasAnyClaim {
            let mySeat = view.seats[view.viewerSeat]
            let targetSuit = preferredSuit(hand: view.myHand, melds: mySeat.melds)

            if legal.canClaimExposedKong, let tile = view.lastDiscardTile {
                // Kong value honors or preferred suit to accelerate scoring & kong-draw chance
                if isValueHonor(tile.kind, seatWind: mySeat.wind, prevailingWind: view.prevailingWind) ||
                   tile.kind.suitValue == targetSuit {
                    return .claimExposedKong
                }
            }

            if legal.canClaimPong, let tile = view.lastDiscardTile {
                // Always pong dragons / seat wind / prevailing wind (immediate fan!)
                if isValueHonor(tile.kind, seatWind: mySeat.wind, prevailingWind: view.prevailingWind) {
                    return .claimPong
                }
                // Pong if aiming for 對對糊 or 混一色/清一色
                let pairOrTripletCount = countPairsAndTriplets(in: view.myHand)
                let pungMelds = mySeat.melds.filter(\.kind.isPungOrKong).count
                let isFlushPath = isFlushFocused(hand: view.myHand, melds: mySeat.melds, targetSuit: targetSuit)
                if (pairOrTripletCount + pungMelds >= 3) || (isFlushPath && tile.kind.suitValue == targetSuit) {
                    return .claimPong
                }
            }

            if !legal.chowOptions.isEmpty, let tile = view.lastDiscardTile {
                let isFlushPath = isFlushFocused(hand: view.myHand, melds: mySeat.melds, targetSuit: targetSuit)
                let hasGuaranteedFan = estimatedGuaranteedFans(view: view) >= 2
                // Only chow if building a flush (混一色/清一色) or already have fans (e.g. flowers + 平糊)
                if (isFlushPath && tile.kind.suitValue == targetSuit) || (hasGuaranteedFan && mySeat.melds.allSatisfy(\.kind.isChow)) {
                    if let bestChow = legal.chowOptions.first {
                        return .claimChow(handTileIds: bestChow.handTiles.map(\.id))
                    }
                }
            }

            return .pass
        }

        // 3. Own turn: check concealed/added kongs
        if let kongKind = legal.concealedKongKinds.first {
            return .declareConcealedKong(kind: kongKind)
        }
        if let addedKind = legal.addedKongKinds.first {
            // Added kong is usually great unless table looks dangerous late in wall
            if view.remainingWallCount > 12 {
                return .declareAddedKong(kind: addedKind)
            }
        }

        // 4. Own turn: pick optimal discard
        if legal.canDiscard {
            let discard = chooseBestDiscard(view: view)
            return .discard(tileId: discard.id)
        }

        return .pass
    }

    // MARK: - Discard Evaluation Heuristic

    private static func chooseBestDiscard(view: PlayerViewState) -> Tile {
        let hand = view.myHand
        let forbidden = Set(view.legalActions.forbiddenDiscardKinds)
        let candidates = hand.filter { !forbidden.contains($0.kind) }
        let pool = candidates.isEmpty ? hand : candidates
        let mySeat = view.seats[view.viewerSeat]
        let targetSuit = preferredSuit(hand: hand, melds: mySeat.melds)
        let flushMode = isFlushFocused(hand: hand, melds: mySeat.melds, targetSuit: targetSuit)
        let pungMode = mySeat.melds.filter(\.kind.isPungOrKong).count >= 2 || countPairsAndTriplets(in: hand) >= 4

        // First: check if discarding a specific tile puts us into 叫糊 (waiting with >= 3 fan)!
        var bestWaitingTile: Tile? = nil
        var bestWaitScore = -1
        let flowers = mySeat.flowers.compactMap { tile -> FlowerKind? in
            if case let .flower(f) = tile.kind { return f }
            return nil
        }

        // Deduplicate by TileKind to keep evaluation snappy
        var evaluatedKinds = Set<TileKind>()
        for tile in pool {
            guard evaluatedKinds.insert(tile.kind).inserted else { continue }
            var remaining = hand
            if let idx = remaining.firstIndex(where: { $0.id == tile.id }) {
                remaining.remove(at: idx)
            }
            let waits = ScoringEngine.waitingTiles(
                concealedTiles: remaining.map(\.kind),
                exposedMelds: mySeat.melds,
                flowers: flowers,
                seatWind: mySeat.wind,
                prevailingWind: view.prevailingWind,
                ruleConfig: view.ruleConfig
            )
            if !waits.isEmpty {
                let waitScore = waits.reduce(0) { $0 + max($1.maxDiscardFan, $1.maxSelfDrawFan) * 10 + 5 }
                if waitScore > bestWaitScore {
                    bestWaitScore = waitScore
                    bestWaitingTile = tile
                }
            }
        }
        if let bestWaitingTile {
            return bestWaitingTile
        }

        // Otherwise score each tile's "keep value" and discard the lowest-value tile
        var kindCounts: [TileKind: Int] = [:]
        for t in hand { kindCounts[t.kind, default: 0] += 1 }

        var worstTile = pool[0]
        var lowestKeepValue = Double.infinity

        for tile in pool {
            let value = keepValue(
                of: tile.kind,
                kindCounts: kindCounts,
                seatWind: mySeat.wind,
                prevailingWind: view.prevailingWind,
                targetSuit: targetSuit,
                flushMode: flushMode,
                pungMode: pungMode
            )
            if value < lowestKeepValue {
                lowestKeepValue = value
                worstTile = tile
            }
        }

        return worstTile
    }

    private static func keepValue(
        of kind: TileKind,
        kindCounts: [TileKind: Int],
        seatWind: Wind,
        prevailingWind: Wind,
        targetSuit: Suit?,
        flushMode: Bool,
        pungMode: Bool
    ) -> Double {
        let count = kindCounts[kind] ?? 1
        var score: Double = 0

        // Multiples are very valuable
        if count >= 3 { score += 55 }
        else if count == 2 { score += pungMode ? 36 : 24 }

        switch kind {
        case .dragon:
            // Dragons give immediate 1 fan on pung
            score += (count >= 2) ? 26 : 6
        case let .wind(w):
            let isVal = (w == seatWind || w == prevailingWind)
            if isVal {
                score += (count >= 2) ? 24 : 5
            } else {
                // Non-value wind: keep only if in flush/pung with pair
                score += (count >= 2) ? (flushMode || pungMode ? 12 : 4) : -12
            }
        case let .suit(s, r):
            // Flush affinity
            if flushMode {
                if s == targetSuit {
                    score += 22
                } else {
                    score -= 28 // aggressively shed off-suit tiles for 混一色/清一色
                }
            }

            // Connectivity (neighbors for chows)
            if !pungMode {
                let hasMinus1 = r > 1 && (kindCounts[.suit(s, r - 1)] ?? 0) > 0
                let hasPlus1 = r < 9 && (kindCounts[.suit(s, r + 1)] ?? 0) > 0
                let hasMinus2 = r > 2 && (kindCounts[.suit(s, r - 2)] ?? 0) > 0
                let hasPlus2 = r < 8 && (kindCounts[.suit(s, r + 2)] ?? 0) > 0
                if hasMinus1 && hasPlus1 { score += 32 }
                else if hasMinus1 || hasPlus1 { score += 16 }
                if hasMinus2 || hasPlus2 { score += 6 }
                // Middle tiles (3..7) are more flexible
                if (3...7).contains(r) { score += 4 }
            }
        case .flower:
            score -= 100
        }

        return score
    }

    // MARK: - Strategy Helpers

    private static func isValueHonor(_ kind: TileKind, seatWind: Wind, prevailingWind: Wind) -> Bool {
        switch kind {
        case .dragon: return true
        case let .wind(w): return w == seatWind || w == prevailingWind
        default: return false
        }
    }

    private static func preferredSuit(hand: [Tile], melds: [Meld]) -> Suit? {
        var counts: [Suit: Int] = [.wan: 0, .tong: 0, .sok: 0]
        for t in hand {
            if let s = t.kind.suitValue { counts[s, default: 0] += 1 }
        }
        for m in melds {
            if let s = m.primaryKind.suitValue { counts[s, default: 0] += 4 }
        }
        return counts.max(by: { $0.value < $1.value })?.key
    }

    private static func isFlushFocused(hand: [Tile], melds: [Meld], targetSuit: Suit?) -> Bool {
        guard let targetSuit else { return false }
        // If melds already contain another suit, cannot flush
        for m in melds {
            if let s = m.primaryKind.suitValue, s != targetSuit {
                return false
            }
        }
        let matchingOrHonor = hand.filter { $0.kind.suitValue == targetSuit || $0.kind.isHonor }.count
        return matchingOrHonor >= Int(Double(hand.count) * 0.68)
    }

    private static func countPairsAndTriplets(in hand: [Tile]) -> Int {
        var counts: [TileKind: Int] = [:]
        for t in hand { counts[t.kind, default: 0] += 1 }
        return counts.values.filter { $0 >= 2 }.count
    }

    private static func estimatedGuaranteedFans(view: PlayerViewState) -> Int {
        let mySeat = view.seats[view.viewerSeat]
        var fans = 0
        if view.ruleConfig.useFlowers {
            if mySeat.flowers.isEmpty {
                fans += 1 // potential 無花
            } else {
                let seatNum = mySeat.wind.flowerNumber
                for fTile in mySeat.flowers {
                    if case let .flower(f) = fTile.kind, f.seatNumber == seatNum {
                        fans += 1
                    }
                }
            }
        }
        for m in mySeat.melds {
            if isValueHonor(m.primaryKind, seatWind: mySeat.wind, prevailingWind: view.prevailingWind) {
                fans += 1
            }
        }
        return fans
    }
}
