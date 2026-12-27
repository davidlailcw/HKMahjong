import SwiftUI
import HKMahjongEngine

/// End-of-round scoring & hand breakdown modal per 香港麻雀總例.
public struct RoundResultView: View {
    public let result: RoundResult
    public let seats: [PublicSeatState]
    public let isHost: Bool
    public let onNextRound: () -> Void
    public let onExit: () -> Void

    public var body: some View {
        ZStack {
            Color.black.opacity(0.68).ignoresSafeArea()

            VStack(spacing: 14) {
                // Header
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(headerTitle)
                            .font(.title2.weight(.black))
                            .foregroundStyle(HKTheme.brassGold)
                        Text(headerSubtitle)
                            .font(.caption)
                            .foregroundStyle(.white.opacity(0.8))
                    }
                    Spacer()
                    if let score = result.scoreResult {
                        VStack(alignment: .trailing, spacing: 2) {
                            Text(score.isLimitHand ? "例牌 \(score.cappedFan) 番" : "\(score.cappedFan) 番")
                                .font(.title2.weight(.black))
                                .foregroundStyle(.white)
                            Text("+\(score.totalWonPoints) 分")
                                .font(.headline.monospacedDigit().weight(.bold))
                                .foregroundStyle(Color.green)
                        }
                    }
                }

                if let winnerSeat = result.winnerSeat, let score = result.scoreResult {
                    // Winner's arranged hand + melds + flowers
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 10) {
                            if !score.arrangedGroups.isEmpty {
                                ForEach(Array(score.arrangedGroups.enumerated()), id: \.offset) { _, group in
                                    HStack(spacing: 2) {
                                        ForEach(Array(group.enumerated()), id: \.offset) { _, kind in
                                            TileView(kind: kind, width: 32)
                                        }
                                    }
                                }
                                if let pair = score.arrangedPair {
                                    HStack(spacing: 2) {
                                        TileView(kind: pair, width: 32)
                                        TileView(kind: pair, width: 32)
                                    }
                                    .padding(.leading, 4)
                                }
                            } else {
                                // Flower win: show flower tiles
                                ForEach(result.revealedFlowers[winnerSeat]) { f in
                                    TileView(kind: f.kind, width: 32)
                                }
                            }
                        }
                        .padding(.vertical, 4)
                    }

                    // Fan breakdown + Bao Pai notice
                    HStack(alignment: .top, spacing: 14) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("番種明細（完全複合原則）")
                                .font(.caption.weight(.bold))
                                .foregroundStyle(HKTheme.brassGold)
                            ScrollView {
                                VStack(spacing: 4) {
                                    ForEach(score.fanItems) { item in
                                        HStack {
                                            Text(item.displayTitle)
                                                .font(.subheadline.weight(.semibold))
                                                .foregroundStyle(.white)
                                            Spacer()
                                            Text("\(item.fan) 番")
                                                .font(.subheadline.monospacedDigit().weight(.bold))
                                                .foregroundStyle(HKTheme.brassGold)
                                        }
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 4)
                                        .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 8))
                                    }
                                }
                            }
                            .frame(maxHeight: 115)

                            if let reason = score.baoPaiReason, let resp = score.responsibleSeat {
                                Label("\(reason.rawValue)：由 \(seats[resp].info.name) 獨力包付全額自摸分", systemImage: "exclamationmark.triangle.fill")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(.yellow)
                            }
                        }
                        .frame(maxWidth: .infinity)

                        scoreTransferColumn(deltas: score.scoreDeltas)
                    }
                } else {
                    // 流局
                    VStack(spacing: 8) {
                        Text("牌牆已盡，無人食糊，本局作流局處理。")
                            .font(.headline)
                            .foregroundStyle(.white)
                        Text("依《香港麻雀總例》：流局不設連莊，各家分數無得失。")
                            .font(.caption)
                            .foregroundStyle(.white.opacity(0.75))
                    }
                    .padding(.vertical, 18)
                }

                // Footer buttons
                HStack(spacing: 12) {
                    Button("離開牌局", action: onExit)
                        .buttonStyle(.bordered)
                        .tint(.white)

                    Spacer()

                    Button {
                        onNextRound()
                    } label: {
                        Text(isHost ? "開始下一局" : "準備下一局")
                            .font(.headline.weight(.black))
                            .padding(.horizontal, 24)
                            .padding(.vertical, 10)
                            .background(HKTheme.brassGold, in: Capsule())
                            .foregroundStyle(.black)
                    }
                }
            }
            .padding(20)
            .frame(maxWidth: 660)
            .background(
                LinearGradient(
                    colors: [HKTheme.feltCenter, HKTheme.feltEdge],
                    startPoint: .top,
                    endPoint: .bottom
                ),
                in: RoundedRectangle(cornerRadius: 22, style: .continuous)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .stroke(HKTheme.brassGold.opacity(0.7), lineWidth: 1.8)
            )
            .shadow(radius: 24)
        }
    }

    private func scoreTransferColumn(deltas: [Int]) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("本局得分 / 總分")
                .font(.caption.weight(.bold))
                .foregroundStyle(HKTheme.brassGold)
            ForEach(0..<4, id: \.self) { idx in
                HStack {
                    Text("\(seats[idx].wind.chineseName) \(seats[idx].info.name)")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Spacer()
                    let delta = deltas[idx]
                    Text("\(delta > 0 ? "+" : "")\(delta)")
                        .font(.caption.monospacedDigit().weight(.black))
                        .foregroundStyle(delta > 0 ? .green : (delta < 0 ? .red : .white.opacity(0.6)))
                    Text("(\(result.cumulativeScores[idx]))")
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(.white.opacity(0.75))
                }
            }
        }
        .padding(10)
        .frame(width: 225)
        .background(Color.black.opacity(0.32), in: RoundedRectangle(cornerRadius: 12))
    }

    private var headerTitle: String {
        if result.isDraw { return "流局" }
        guard let w = result.winnerSeat, let score = result.scoreResult else { return "本局結束" }
        let winnerName = seats[w].info.name
        if score.isFlowerWin { return "\(winnerName) 花糊！" }
        if score.baoPaiReason == .robbingKongAsSelfDraw { return "\(winnerName) 搶槓食糊！" }
        return score.isSelfDraw ? "\(winnerName) 自摸食糊！" : "\(winnerName) 食出銃！"
    }

    private var headerSubtitle: String {
        let numerals = ["", "一", "二", "三", "四"]
        let num = (1...4).contains(result.handInWind) ? numerals[result.handInWind] : "\(result.handInWind)"
        return "第 \(result.roundNumber) 局・\(result.prevailingWind.chineseName)\(num)局"
    }
}

/// Final standings overlay after completing all wind rounds.
public struct MatchResultView: View {
    public let result: MatchResult
    public let onBackToMenu: () -> Void

    public var body: some View {
        ZStack {
            Color.black.opacity(0.74).ignoresSafeArea()

            VStack(spacing: 16) {
                Text("全場結算")
                    .font(.largeTitle.weight(.black))
                    .foregroundStyle(HKTheme.brassGold)

                VStack(spacing: 8) {
                    ForEach(result.standings) { row in
                        HStack {
                            Text("第 \(row.rank) 名")
                                .font(.headline.weight(.black))
                                .foregroundStyle(row.rank == 1 ? HKTheme.brassGold : .white)
                                .frame(width: 68, alignment: .leading)
                            Text(row.name)
                                .font(.headline.weight(.bold))
                                .foregroundStyle(.white)
                            Spacer()
                            Text("食糊 \(row.wins)｜自摸 \(row.selfDraws)｜出銃 \(row.dealIns)")
                                .font(.caption)
                                .foregroundStyle(.white.opacity(0.75))
                            Text("\(row.totalScore >= 0 ? "+" : "")\(row.totalScore) 分")
                                .font(.headline.monospacedDigit().weight(.black))
                                .foregroundStyle(row.totalScore >= 0 ? .green : .red)
                                .frame(width: 90, alignment: .trailing)
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(
                            row.rank == 1 ? HKTheme.brassGold.opacity(0.20) : Color.white.opacity(0.08),
                            in: RoundedRectangle(cornerRadius: 12)
                        )
                    }
                }

                Button(action: onBackToMenu) {
                    Text("返回主選單")
                        .font(.headline.weight(.black))
                        .padding(.horizontal, 32)
                        .padding(.vertical, 12)
                        .background(HKTheme.brassGold, in: Capsule())
                        .foregroundStyle(.black)
                }
            }
            .padding(24)
            .frame(maxWidth: 620)
            .background(
                LinearGradient(colors: [HKTheme.feltCenter, HKTheme.feltEdge], startPoint: .top, endPoint: .bottom),
                in: RoundedRectangle(cornerRadius: 24)
            )
            .overlay(RoundedRectangle(cornerRadius: 24).stroke(HKTheme.brassGold, lineWidth: 1.8))
        }
    }
}
