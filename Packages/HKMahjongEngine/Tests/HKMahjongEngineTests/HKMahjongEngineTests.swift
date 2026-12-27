import XCTest
@testable import HKMahjongEngine

final class HKMahjongEngineTests: XCTestCase {

    // MARK: - Score Table Verification (100/底半辣上)

    func testOfficialScoreTable() {
        let expectedDiscard: [Int: Int] = [
            2: 0, 3: 32, 4: 64, 5: 96, 6: 128, 7: 192, 8: 256, 9: 384, 10: 512, 12: 512
        ]
        let expectedSelfDraw: [Int: Int] = [
            2: 0, 3: 16, 4: 32, 5: 48, 6: 64, 7: 96, 8: 128, 9: 192, 10: 256, 12: 256
        ]
        for (fan, pts) in expectedDiscard {
            XCTAssertEqual(HKScoreTable.discardScore(forFan: fan), pts, "Discard score mismatch for \(fan) fan")
        }
        for (fan, pts) in expectedSelfDraw {
            XCTAssertEqual(HKScoreTable.selfDrawScorePerPlayer(forFan: fan), pts, "Self-draw score mismatch for \(fan) fan")
        }
    }

    // MARK: - 番種 Tests

    func testThreeFanMinimumRejectedWhenBelowThree() {
        // 平糊 (1) + 無花 (1) = 2番 on discard -> rejected under 三番起糊
        let hand: [TileKind] = [
            .suit(.wan, 1), .suit(.wan, 2), .suit(.wan, 3),
            .suit(.tong, 2), .suit(.tong, 3), .suit(.tong, 4),
            .suit(.sok, 5), .suit(.sok, 6), .suit(.sok, 7),
            .suit(.wan, 7), .suit(.wan, 8), .suit(.wan, 9),
            .dragon(.red), .dragon(.red)
        ]
        let ctx = WinContext(
            winnerSeat: 0,
            seatWind: .east,
            prevailingWind: .east,
            isSelfDraw: false,
            winningTile: .dragon(.red),
            discarderSeat: 1,
            ruleConfig: .hkmaWithFlowers
        )
        XCTAssertNil(ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: ctx))

        // Same hand by 自摸: 平糊 (1) + 無花 (1) + 自摸 (1) = 3番 -> valid, 16x3 = 48
        let selfDrawCtx = WinContext(
            winnerSeat: 0,
            seatWind: .east,
            prevailingWind: .east,
            isSelfDraw: true,
            winningTile: .dragon(.red),
            ruleConfig: .hkmaWithFlowers
        )
        let res = ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: selfDrawCtx)
        XCTAssertNotNil(res)
        XCTAssertEqual(res?.cappedFan, 3)
        XCTAssertEqual(res?.scoreDeltas, [48, -16, -16, -16])
    }

    func testMenQianQingOnlyInNoFlowerMode() {
        // 平糊 (1) + 門前清 (1) + 自摸 (1) = 3番 in 無花規則
        let hand: [TileKind] = [
            .suit(.wan, 1), .suit(.wan, 2), .suit(.wan, 3),
            .suit(.tong, 2), .suit(.tong, 3), .suit(.tong, 4),
            .suit(.sok, 5), .suit(.sok, 6), .suit(.sok, 7),
            .suit(.wan, 7), .suit(.wan, 8), .suit(.wan, 9),
            .suit(.tong, 5), .suit(.tong, 5)
        ]
        let noFlowerCtx = WinContext(
            winnerSeat: 0,
            seatWind: .east,
            prevailingWind: .east,
            isSelfDraw: true,
            winningTile: .suit(.tong, 5),
            ruleConfig: .hkmaNoFlowers
        )
        let res = ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: noFlowerCtx)
        XCTAssertEqual(res?.cappedFan, 3)
        XCTAssertTrue(res?.fanItems.contains(where: { $0.type == .concealedHand }) ?? false)
    }

    func testBigThreeDragonsCompoundsWithDragonPungs() {
        // 總例: 大三元 (5) + 三元牌 x3 (3) = 8番 (+ 對對糊/混一色 etc.)
        let melds = [
            Meld(kind: .pong, tiles: makeTiles(.dragon(.red), count: 3), fromSeat: 1),
            Meld(kind: .pong, tiles: makeTiles(.dragon(.green), count: 3), fromSeat: 2),
            Meld(kind: .pong, tiles: makeTiles(.dragon(.white), count: 3), fromSeat: 3)
        ]
        let concealed: [TileKind] = [
            .suit(.wan, 1), .suit(.wan, 2), .suit(.wan, 3),
            .suit(.tong, 5), .suit(.tong, 5)
        ]
        let ctx = WinContext(
            winnerSeat: 0,
            seatWind: .east,
            prevailingWind: .east,
            isSelfDraw: false,
            winningTile: .suit(.tong, 5),
            discarderSeat: 1,
            ruleConfig: .hkmaNoFlowers
        )
        let res = ScoringEngine.evaluate(concealedTiles: concealed, exposedMelds: melds, flowers: [], context: ctx)
        XCTAssertEqual(res?.cappedFan, 8)
        XCTAssertEqual(res?.scoreDeltas, [256, -256, 0, 0])
    }

    func testSmallThreeDragonsCompoundsToFiveFan() {
        // 總例: 小三元 (3) + 三元牌 x2 (2) = 5番
        let melds = [
            Meld(kind: .pong, tiles: makeTiles(.dragon(.red), count: 3), fromSeat: 1),
            Meld(kind: .pong, tiles: makeTiles(.dragon(.green), count: 3), fromSeat: 2)
        ]
        let concealed: [TileKind] = [
            .suit(.wan, 1), .suit(.wan, 2), .suit(.wan, 3),
            .suit(.tong, 4), .suit(.tong, 5), .suit(.tong, 6),
            .dragon(.white), .dragon(.white)
        ]
        let ctx = WinContext(
            winnerSeat: 0,
            seatWind: .east,
            prevailingWind: .east,
            isSelfDraw: false,
            winningTile: .dragon(.white),
            discarderSeat: 1,
            ruleConfig: .hkmaNoFlowers
        )
        let res = ScoringEngine.evaluate(concealedTiles: concealed, exposedMelds: melds, flowers: [], context: ctx)
        XCTAssertEqual(res?.cappedFan, 5)
        XCTAssertEqual(res?.scoreDeltas, [96, -96, 0, 0])
    }

    func testKanKanHuSingleWaitVsDoublePairWait() {
        // 坎坎糊 (四暗坎, 10番): 單吊可食出銃，對碰必須自摸
        let hand: [TileKind] = [
            .suit(.wan, 1), .suit(.wan, 1), .suit(.wan, 1),
            .suit(.tong, 2), .suit(.tong, 2), .suit(.tong, 2),
            .suit(.sok, 3), .suit(.sok, 3), .suit(.sok, 3),
            .suit(.wan, 9), .suit(.wan, 9), .suit(.wan, 9),
            .suit(.tong, 5), .suit(.tong, 5)
        ]

        // 1. 單吊 5筒 食出銃 -> 坎坎糊 (10番)
        let singleWaitCtx = WinContext(
            winnerSeat: 0, seatWind: .east, prevailingWind: .east,
            isSelfDraw: false, winningTile: .suit(.tong, 5), discarderSeat: 1, ruleConfig: .hkmaNoFlowers
        )
        let singleRes = ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: singleWaitCtx)
        XCTAssertEqual(singleRes?.cappedFan, 10)
        XCTAssertTrue(singleRes?.fanItems.contains(where: { $0.type == .fourConcealedPungs }) ?? false)

        // 2. 對碰 1萬 食出銃 -> NOT 坎坎糊 (falls back to 對對糊 3 + 門清 1 = 4番)
        let pungWaitCtx = WinContext(
            winnerSeat: 0, seatWind: .east, prevailingWind: .east,
            isSelfDraw: false, winningTile: .suit(.wan, 1), discarderSeat: 1, ruleConfig: .hkmaNoFlowers
        )
        let pungRes = ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: pungWaitCtx)
        XCTAssertFalse(pungRes?.fanItems.contains(where: { $0.type == .fourConcealedPungs }) ?? true)
        XCTAssertEqual(pungRes?.cappedFan, 4)
    }

    func testNineGatesSelfDrawVsNineWaitDiscard() {
        // 1112345678999 + 5萬
        let hand: [TileKind] = [
            .suit(.wan, 1), .suit(.wan, 1), .suit(.wan, 1),
            .suit(.wan, 2), .suit(.wan, 3), .suit(.wan, 4),
            .suit(.wan, 5), .suit(.wan, 5), .suit(.wan, 6),
            .suit(.wan, 7), .suit(.wan, 8),
            .suit(.wan, 9), .suit(.wan, 9), .suit(.wan, 9)
        ]

        // 食出銃 on 5萬 (叫九扉) -> 九子連環 10番
        let nineWaitDiscard = WinContext(
            winnerSeat: 0, seatWind: .east, prevailingWind: .east,
            isSelfDraw: false, winningTile: .suit(.wan, 5), discarderSeat: 1, ruleConfig: .hkmaNoFlowers
        )
        let res9 = ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: nineWaitDiscard)
        XCTAssertTrue(res9?.fanItems.contains(where: { $0.type == .nineGates }) ?? false)

        // 食出銃 on 2萬 (removing 2萬 leaves 1113455678999, NOT 叫九扉!) -> NOT 九子連環 (falls back to 清一色 7 + 門前清 1 = 8番, since 111 & 999 are triplets)
        let nonNineWaitDiscard = WinContext(
            winnerSeat: 0, seatWind: .east, prevailingWind: .east,
            isSelfDraw: false, winningTile: .suit(.wan, 2), discarderSeat: 1, ruleConfig: .hkmaNoFlowers
        )
        let resNon9 = ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: nonNineWaitDiscard)
        XCTAssertFalse(resNon9?.fanItems.contains(where: { $0.type == .nineGates }) ?? true)
        XCTAssertEqual(resNon9?.cappedFan, 8)
    }

    func testThirteenOrphans() {
        let hand: [TileKind] = Array(TileKind.thirteenOrphanKinds) + [.dragon(.red)]
        let ctx = WinContext(
            winnerSeat: 0, seatWind: .east, prevailingWind: .east,
            isSelfDraw: false, winningTile: .dragon(.red), discarderSeat: 2, ruleConfig: .hkmaWithFlowers
        )
        let res = ScoringEngine.evaluate(concealedTiles: hand, exposedMelds: [], flowers: [], context: ctx)
        XCTAssertEqual(res?.cappedFan, 10)
        XCTAssertTrue(res?.fanItems.contains(where: { $0.type == .thirteenOrphans }) ?? false)
    }

    func testSmallAndBigFlowerWin() {
        let sevenFlowers: [FlowerKind] = [.spring, .summer, .autumn, .winter, .plum, .orchid, .chrysanthemum]
        let ctx = WinContext(
            winnerSeat: 0, seatWind: .east, prevailingWind: .east,
            isSelfDraw: true, winningTile: nil, consecutiveKongDraws: 0, isLastWallTile: false,
            ruleConfig: .hkmaWithFlowers
        )
        // 總例: 小花糊只算三番自摸，不加計自摸一番
        let res7 = ScoringEngine.evaluateFlowerWin(flowers: sevenFlowers, context: ctx)
        XCTAssertEqual(res7?.cappedFan, 3)
        XCTAssertEqual(res7?.scoreDeltas, [48, -16, -16, -16])

        // 總例: 花糊可加計槓上自摸 (+1 = 4番)
        let kongCtx = WinContext(
            winnerSeat: 0, seatWind: .east, prevailingWind: .east,
            isSelfDraw: true, winningTile: nil, consecutiveKongDraws: 1, isLastWallTile: false,
            ruleConfig: .hkmaWithFlowers
        )
        let res7Kong = ScoringEngine.evaluateFlowerWin(flowers: sevenFlowers, context: kongCtx)
        XCTAssertEqual(res7Kong?.cappedFan, 4)

        // 大花糊 (8張花) = 10番例牌
        let res8 = ScoringEngine.evaluateFlowerWin(flowers: FlowerKind.allCases, context: ctx)
        XCTAssertEqual(res8?.cappedFan, 10)
        XCTAssertEqual(res8?.scoreDeltas, [768, -256, -256, -256])
    }

    func testBaoPaiAndKongReplacementExemption() {
        // 十二章包 on normal 自摸 (4番 = 32x3 = 96 paid solely by seat 2)
        let (deltas, won, resp, reason) = ScoringEngine.computePayments(
            cappedFan: 4,
            isSelfDraw: true,
            isRobbingKong: false,
            isKongReplacementWin: false,
            winnerSeat: 0,
            discarderSeat: nil,
            baoPaiSeat: 2,
            baoPaiReason: .twelveExposedTiles
        )
        XCTAssertEqual(deltas, [96, 0, -96, 0])
        XCTAssertEqual(won, 96)
        XCTAssertEqual(resp, 2)
        XCTAssertEqual(reason, .twelveExposedTiles)

        // 總例: 槓後自摸不用包
        let (kongDeltas, _, kongResp, _) = ScoringEngine.computePayments(
            cappedFan: 4,
            isSelfDraw: true,
            isRobbingKong: false,
            isKongReplacementWin: true,
            winnerSeat: 0,
            discarderSeat: nil,
            baoPaiSeat: 2,
            baoPaiReason: .twelveExposedTiles
        )
        XCTAssertEqual(kongDeltas, [96, -32, -32, -32])
        XCTAssertNil(kongResp)

        // 總例: 搶槓當自摸 (取代原有包牌責任, 由開槓者獨付 3x 自摸分)
        let (robDeltas, _, robResp, robReason) = ScoringEngine.computePayments(
            cappedFan: 5,
            isSelfDraw: false,
            isRobbingKong: true,
            isKongReplacementWin: false,
            winnerSeat: 0,
            discarderSeat: 3,
            baoPaiSeat: 2,
            baoPaiReason: .bigThreeDragons
        )
        XCTAssertEqual(robDeltas, [144, 0, 0, -144])
        XCTAssertEqual(robResp, 3)
        XCTAssertEqual(robReason, .robbingKongAsSelfDraw)
    }

    // MARK: - Full AI Simulation Test (16 Hands / 4 Winds)

    func testFullMatchSimulationCompletesCleanly() {
        let players = (0..<4).map { PlayerInfo(id: "ai-\($0)", seat: $0, name: "AI \($0)", isAI: true) }
        let engine = GameEngine(players: players, ruleConfig: .hkmaWithFlowers)
        engine.startMatch()

        var roundsCompleted = 0
        var totalSteps = 0

        while !engine.isMatchEnded && totalSteps < 20_000 {
            totalSteps += 1
            if engine.isRoundEnded {
                roundsCompleted += 1
                engine.startNextRound()
                continue
            }

            let awaiting = engine.seatsAwaitingAction()
            XCTAssertFalse(awaiting.isEmpty, "Engine stalled with no awaiting seats")
            for seat in awaiting {
                let view = engine.viewState(for: seat)
                let action = MahjongAI.chooseAction(for: view)
                let ok = engine.perform(action: action, by: seat)
                XCTAssertTrue(ok, "AI chose illegal action \(action) for seat \(seat)")
                if engine.isRoundEnded || engine.isMatchEnded { break }
            }
        }

        XCTAssertTrue(engine.isMatchEnded, "Match should complete within 16 hands")
        XCTAssertEqual(roundsCompleted, 16, "HKMA standard without 連莊 should have exactly 16 rounds")
        // Verify zero-sum scoring across all 4 seats
        let finalView = engine.viewState(for: 0)
        let scoreSum = finalView.seats.reduce(0) { $0 + $1.score }
        XCTAssertEqual(scoreSum, 0, "Total scores across 4 seats must be zero-sum")
    }

    func testCheckpointSerializationRestoresExactMidGameState() throws {
        let players = (0..<4).map { PlayerInfo(id: "p-\($0)", seat: $0, name: "Player \($0)", isAI: true) }
        let engine = GameEngine(players: players, ruleConfig: .hkmaWithFlowers)
        engine.startMatch()

        // Advance 25 actions into the game
        var steps = 0
        while steps < 25 && !engine.isRoundEnded && !engine.isMatchEnded {
            for seat in engine.seatsAwaitingAction() {
                let action = MahjongAI.chooseAction(for: engine.viewState(for: seat))
                XCTAssertTrue(engine.perform(action: action, by: seat))
                steps += 1
                if steps >= 25 || engine.isRoundEnded { break }
            }
        }

        let beforeVersion = engine.stateVersion
        let beforeView0 = engine.viewState(for: 0)
        let checkpoint = engine.exportCheckpoint()

        // Round-trip through JSONEncoder / JSONDecoder (simulating disk checkpoint after crash)
        let data = try JSONEncoder().encode(checkpoint)
        let decoded = try JSONDecoder().decode(GameEngine.EngineCheckpoint.self, from: data)
        let restored = try GameEngine(checkpoint: decoded)

        let afterView0 = restored.viewState(for: 0)
        XCTAssertEqual(afterView0.myHand, beforeView0.myHand)
        XCTAssertEqual(afterView0.remainingWallCount, beforeView0.remainingWallCount)
        XCTAssertEqual(afterView0.seats, beforeView0.seats)
        XCTAssertEqual(afterView0.phase, beforeView0.phase)
        XCTAssertGreaterThan(restored.stateVersion, beforeVersion, "Restored checkpoint should bump stateVersion so guests accept fresh sync")
    }

    // MARK: - Helpers

    private func makeTiles(_ kind: TileKind, count: Int) -> [Tile] {
        (0..<count).map { Tile(id: kind.sortIndex * 10 + $0, kind: kind) }
    }
}
