import SwiftUI
import HKMahjongEngine

/// Built-in official reference for 香港麻雀協會《香港麻雀總例》.
public struct RulesReferenceView: View {
    @Environment(\.dismiss) private var dismiss

    private let scoreRows: [(fan: String, discard: Int, selfDraw: String)] = [
        ("3 番", 32, "16 × 3 (48)"),
        ("4 番", 64, "32 × 3 (96)"),
        ("5 番", 96, "48 × 3 (144)"),
        ("6 番", 128, "64 × 3 (192)"),
        ("7 番", 192, "96 × 3 (288)"),
        ("8 番", 256, "128 × 3 (384)"),
        ("9 番", 384, "192 × 3 (576)"),
        ("10 番 (例牌上限)", 512, "256 × 3 (768)")
    ]

    public var body: some View {
        NavigationStack {
            List {
                Section("基本牌例") {
                    ruleRow("牌數與模式", "花牌規則 144 張（含春夏秋冬、梅蘭菊竹）；無花規則 136 張（啟用門前清）。")
                    ruleRow("起糊與上限", "三番起糊，十番封頂（例牌一律算 10 番），採用完全複合原則與最高番數解讀。")
                    ruleRow("輪莊與流局", "四圈共 16 局（東一至北四），初賽標準不設連莊；決賽模式莊家食糊連莊，流局永不連莊。")
                    ruleRow("鳴牌優先序", "食糊 > 碰牌／大明槓 > 上牌（只可上上家）。上／碰後不可同時開槓。暗槓四張全部公開。")
                    ruleRow("食換（偷張）禁止", "碰後不可打出同款牌；上牌後不可打出能與上牌搭子組成暗順的牌。")
                    ruleRow("蘇州過後無艇搭", "同巡錯過食糊後，在下一次摸牌前不可食跟張牌。")
                    ruleRow("包牌規則", "十二章包（張張包）與大三元包（包後不包先）；第四組／第三副為暗槓不包；槓後自摸不用包。")
                    ruleRow("搶槓當自摸", "搶加槓（十三么可搶暗槓）加計一番，由開槓者獨付 3 × 自摸分，並取代原有包牌責任。")
                }

                Section("分數換算表（100/底半辣上）") {
                    HStack {
                        Text("番數").font(.caption.weight(.bold)).frame(maxWidth: .infinity, alignment: .leading)
                        Text("出銃").font(.caption.weight(.bold)).frame(width: 70, alignment: .trailing)
                        Text("自摸").font(.caption.weight(.bold)).frame(width: 120, alignment: .trailing)
                    }
                    .foregroundStyle(.secondary)

                    ForEach(scoreRows, id: \.fan) { row in
                        HStack {
                            Text(row.fan).font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity, alignment: .leading)
                            Text("\(row.discard)").font(.subheadline.monospacedDigit()).frame(width: 70, alignment: .trailing)
                            Text(row.selfDraw).font(.subheadline.monospacedDigit()).frame(width: 120, alignment: .trailing)
                        }
                    }
                }

                Section("一番") {
                    ruleRow("平糊 (1)", "四組順子加任何對子做眼（番子眼或單吊均可）。")
                    ruleRow("門風花 / 無花 / 一台花 (1)", "花牌規則限定。正花每張 1 番；無花 1 番；四季或四花全齊加計一台花 1 番（另計正花）。")
                    ruleRow("門前清 (1)", "無花規則限定。無上、碰、明槓、暗槓。")
                    ruleRow("自摸 / 三元牌 / 風牌 (1)", "中發白各坎 1 番；門風、圈風各 1 番（重疊計 2 番）。")
                    ruleRow("花么 (1)", "只有一、九數牌及番子（自動加計對對糊）。")
                    ruleRow("搶槓 / 槓上自摸 / 海底撈月 (1)", "補花會重設槓上自摸狀態；海底撈月加計自摸。")
                }

                Section("三番・五番・七番") {
                    ruleRow("混一色 (3)", "單一花色數牌加番子。")
                    ruleRow("對對糊 (3)", "四組坎／槓加對子。")
                    ruleRow("小三元 (3)", "兩組三元坎／槓加三元眼（另計三元牌，實為 5 番）。")
                    ruleRow("小花糊 (3)", "花牌規則限定：摸到 7 張花不補牌即時宣告（不加計自摸，可加計海底／槓上）。")
                    ruleRow("大三元 (5)", "三組三元坎／槓（另計三元牌，實為 8 番）。")
                    ruleRow("清一色 (7)", "全手只有單一花色數牌，無番子。")
                }

                Section("例牌（十番上限）") {
                    ruleRow("全番子 / 清么九", "全手皆為番子／全手皆為一、九數牌。")
                    ruleRow("小四喜 / 大四喜", "三組風牌＋風眼／四組風牌。")
                    ruleRow("坎坎糊（四暗坎）", "四個暗坎不可有槓；單吊可食出銃，對碰必須自摸。")
                    ruleRow("十八羅漢", "手牌有四個槓。")
                    ruleRow("十三么", "十三種么九番子各一加其中一對，可搶暗槓。")
                    ruleRow("九子連環", "門清同花色 1112345678999 加任一同花色；自摸集齊即食，食出銃必須叫九扉。")
                    ruleRow("天糊 / 地糊", "東家配牌即食（暗槓後不算）／閒家配牌叫糊食東家首打（東家暗槓後不算）。")
                    ruleRow("槓上槓自摸 / 大花糊", "連續兩槓補牌自摸／摸齊 8 張花。")
                }

                Section("規則來源與版權告示") {
                    Text("本遊戲規則參考自香港麻雀協會《香港麻雀總例》。版權所有 © 2025 香港麻雀協會。所有載於該規則內由香港麻雀協會擁有版權的內容及資訊原屬香港麻雀協會所有。")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("香港麻雀總例")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("關閉") { dismiss() }
                }
            }
        }
    }

    private func ruleRow(_ title: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.subheadline.weight(.bold))
            Text(detail).font(.caption).foregroundStyle(.secondary)
        }
        .padding(.vertical, 2)
    }
}
