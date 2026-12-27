import SwiftUI
import HKMahjongEngine

/// Authentic Hong Kong Mahjong tile rendered natively with SwiftUI shapes & typography.
public struct TileView: View {
    public let kind: TileKind
    public var width: CGFloat = 42
    public var isSelected: Bool = false
    public var isHighlighted: Bool = false
    public var isDisabled: Bool = false

    public init(
        kind: TileKind,
        width: CGFloat = 42,
        isSelected: Bool = false,
        isHighlighted: Bool = false,
        isDisabled: Bool = false
    ) {
        self.kind = kind
        self.width = width
        self.isSelected = isSelected
        self.isHighlighted = isHighlighted
        self.isDisabled = isDisabled
    }

    private var height: CGFloat { width * 1.36 }
    private var cornerRadius: CGFloat { max(4, width * 0.14) }

    public var body: some View {
        ZStack {
            // Jade green bottom backing (3D depth lip)
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .fill(HKTheme.tileJadeBack)
                .offset(y: max(2, width * 0.08))

            // Ivory tile body
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .fill(
                    LinearGradient(
                        colors: [Color.white, HKTheme.tileIvory, HKTheme.tileIvoryEdge.opacity(0.6)],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
                .overlay(
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .stroke(
                            isSelected ? HKTheme.brassGold :
                                (isHighlighted ? Color.yellow : HKTheme.tileIvoryEdge),
                            lineWidth: (isSelected || isHighlighted) ? 2.2 : 1
                        )
                )

            // Face artwork
            tileFace
                .padding(width * 0.09)

            // 食換 (forbidden discard) dim overlay
            if isDisabled {
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(Color.black.opacity(0.38))
                Image(systemName: "lock.fill")
                    .font(.system(size: width * 0.28, weight: .bold))
                    .foregroundStyle(.white.opacity(0.9))
            }
        }
        .frame(width: width, height: height)
        .shadow(color: .black.opacity(isSelected ? 0.5 : 0.32), radius: isSelected ? 6 : 2.5, y: isSelected ? 6 : 2)
        .offset(y: isSelected ? -10 : 0)
        .animation(.spring(response: 0.2, dampingFraction: 0.75), value: isSelected)
    }

    @ViewBuilder
    private var tileFace: some View {
        switch kind {
        case let .suit(.wan, rank):
            wanFace(rank: rank)
        case let .suit(.tong, rank):
            tongFace(rank: rank)
        case let .suit(.sok, rank):
            sokFace(rank: rank)
        case let .wind(wind):
            Text(wind.chineseName)
                .font(.system(size: width * 0.58, weight: .heavy, design: .serif))
                .foregroundStyle(HKTheme.inkCharcoal)
        case let .dragon(dragon):
            dragonFace(dragon: dragon)
        case let .flower(flower):
            flowerFace(flower: flower)
        }
    }

    // MARK: - 萬子 (Characters)

    private func wanFace(rank: Int) -> some View {
        let numerals = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"]
        return VStack(spacing: -width * 0.05) {
            Text(numerals[rank])
                .font(.system(size: width * 0.40, weight: .heavy, design: .serif))
                .foregroundStyle(HKTheme.inkCobalt)
            Text("萬")
                .font(.system(size: width * 0.44, weight: .heavy, design: .serif))
                .foregroundStyle(HKTheme.inkCrimson)
        }
    }

    // MARK: - 筒子 (Dots / Circles)

    private func tongFace(rank: Int) -> some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let specs = dotSpecs(for: rank)
            ZStack {
                ForEach(Array(specs.enumerated()), id: \.offset) { _, spec in
                    let d = min(w, h) * spec.diameterRatio
                    Circle()
                        .fill(spec.color)
                        .frame(width: d, height: d)
                        .overlay(
                            Circle()
                                .stroke(Color.white.opacity(0.88), lineWidth: max(1, d * 0.14))
                                .padding(d * 0.2)
                        )
                        .overlay(
                            Circle()
                                .fill(spec.innerColor)
                                .frame(width: d * 0.28, height: d * 0.28)
                        )
                        .position(x: w * spec.x, y: h * spec.y)
                }
            }
        }
    }

    private struct DotSpec {
        let x: CGFloat
        let y: CGFloat
        let diameterRatio: CGFloat
        let color: Color
        let innerColor: Color
    }

    private func dotSpecs(for rank: Int) -> [DotSpec] {
        let R = HKTheme.inkCrimson
        let B = HKTheme.inkCobalt
        let G = HKTheme.inkBamboo
        switch rank {
        case 1:
            return [DotSpec(x: 0.5, y: 0.5, diameterRatio: 0.72, color: R, innerColor: G)]
        case 2:
            return [
                DotSpec(x: 0.5, y: 0.28, diameterRatio: 0.40, color: G, innerColor: .white),
                DotSpec(x: 0.5, y: 0.72, diameterRatio: 0.40, color: B, innerColor: .white)
            ]
        case 3:
            return [
                DotSpec(x: 0.26, y: 0.22, diameterRatio: 0.34, color: B, innerColor: .white),
                DotSpec(x: 0.50, y: 0.50, diameterRatio: 0.34, color: R, innerColor: .white),
                DotSpec(x: 0.74, y: 0.78, diameterRatio: 0.34, color: G, innerColor: .white)
            ]
        case 4:
            return [
                DotSpec(x: 0.30, y: 0.28, diameterRatio: 0.36, color: B, innerColor: .white),
                DotSpec(x: 0.70, y: 0.28, diameterRatio: 0.36, color: G, innerColor: .white),
                DotSpec(x: 0.30, y: 0.72, diameterRatio: 0.36, color: G, innerColor: .white),
                DotSpec(x: 0.70, y: 0.72, diameterRatio: 0.36, color: B, innerColor: .white)
            ]
        case 5:
            return [
                DotSpec(x: 0.26, y: 0.22, diameterRatio: 0.32, color: B, innerColor: .white),
                DotSpec(x: 0.74, y: 0.22, diameterRatio: 0.32, color: G, innerColor: .white),
                DotSpec(x: 0.50, y: 0.50, diameterRatio: 0.32, color: R, innerColor: .white),
                DotSpec(x: 0.26, y: 0.78, diameterRatio: 0.32, color: G, innerColor: .white),
                DotSpec(x: 0.74, y: 0.78, diameterRatio: 0.32, color: B, innerColor: .white)
            ]
        case 6:
            return [
                DotSpec(x: 0.30, y: 0.20, diameterRatio: 0.30, color: G, innerColor: .white),
                DotSpec(x: 0.70, y: 0.20, diameterRatio: 0.30, color: G, innerColor: .white),
                DotSpec(x: 0.30, y: 0.56, diameterRatio: 0.30, color: R, innerColor: .white),
                DotSpec(x: 0.70, y: 0.56, diameterRatio: 0.30, color: R, innerColor: .white),
                DotSpec(x: 0.30, y: 0.82, diameterRatio: 0.30, color: R, innerColor: .white),
                DotSpec(x: 0.70, y: 0.82, diameterRatio: 0.30, color: R, innerColor: .white)
            ]
        case 7:
            return [
                DotSpec(x: 0.25, y: 0.16, diameterRatio: 0.26, color: G, innerColor: .white),
                DotSpec(x: 0.50, y: 0.26, diameterRatio: 0.26, color: G, innerColor: .white),
                DotSpec(x: 0.75, y: 0.36, diameterRatio: 0.26, color: G, innerColor: .white),
                DotSpec(x: 0.30, y: 0.62, diameterRatio: 0.28, color: R, innerColor: .white),
                DotSpec(x: 0.70, y: 0.62, diameterRatio: 0.28, color: R, innerColor: .white),
                DotSpec(x: 0.30, y: 0.86, diameterRatio: 0.28, color: R, innerColor: .white),
                DotSpec(x: 0.70, y: 0.86, diameterRatio: 0.28, color: R, innerColor: .white)
            ]
        case 8:
            let ys: [CGFloat] = [0.15, 0.38, 0.62, 0.85]
            return ys.flatMap { y in
                [
                    DotSpec(x: 0.30, y: y, diameterRatio: 0.26, color: B, innerColor: .white),
                    DotSpec(x: 0.70, y: y, diameterRatio: 0.26, color: B, innerColor: .white)
                ]
            }
        default: // 9
            let xs: [CGFloat] = [0.22, 0.50, 0.78]
            let rows: [(CGFloat, Color)] = [(0.20, G), (0.50, R), (0.80, B)]
            return rows.flatMap { y, c in
                xs.map { x in DotSpec(x: x, y: y, diameterRatio: 0.25, color: c, innerColor: .white) }
            }
        }
    }

    // MARK: - 索子 (Bamboo)

    @ViewBuilder
    private func sokFace(rank: Int) -> some View {
        if rank == 1 {
            // Classic 1-索 sparrow emblem
            VStack(spacing: 1) {
                Image(systemName: "bird.fill")
                    .font(.system(size: width * 0.44, weight: .bold))
                    .foregroundStyle(HKTheme.inkBamboo)
                Text("一索")
                    .font(.system(size: max(7, width * 0.20), weight: .bold))
                    .foregroundStyle(HKTheme.inkCrimson)
            }
        } else {
            GeometryReader { geo in
                let w = geo.size.width
                let h = geo.size.height
                let sticks = bambooSpecs(for: rank)
                ZStack {
                    ForEach(Array(sticks.enumerated()), id: \.offset) { _, stick in
                        Capsule()
                            .fill(stick.color)
                            .frame(width: w * stick.wRatio, height: h * stick.hRatio)
                            .overlay(
                                Rectangle()
                                    .fill(Color.white.opacity(0.65))
                                    .frame(width: w * stick.wRatio * 0.7, height: max(1, h * 0.03))
                            )
                            .rotationEffect(.degrees(stick.angle))
                            .position(x: w * stick.x, y: h * stick.y)
                    }
                }
            }
        }
    }

    private struct StickSpec {
        let x: CGFloat
        let y: CGFloat
        let wRatio: CGFloat
        let hRatio: CGFloat
        let color: Color
        var angle: Double = 0
    }

    private func bambooSpecs(for rank: Int) -> [StickSpec] {
        let G = HKTheme.inkBamboo
        let R = HKTheme.inkCrimson
        let B = HKTheme.inkCobalt
        switch rank {
        case 2:
            return [
                StickSpec(x: 0.5, y: 0.27, wRatio: 0.20, hRatio: 0.36, color: B),
                StickSpec(x: 0.5, y: 0.73, wRatio: 0.20, hRatio: 0.36, color: G)
            ]
        case 3:
            return [
                StickSpec(x: 0.50, y: 0.26, wRatio: 0.18, hRatio: 0.34, color: B),
                StickSpec(x: 0.28, y: 0.72, wRatio: 0.18, hRatio: 0.34, color: G),
                StickSpec(x: 0.72, y: 0.72, wRatio: 0.18, hRatio: 0.34, color: G)
            ]
        case 4:
            return [
                StickSpec(x: 0.30, y: 0.27, wRatio: 0.18, hRatio: 0.34, color: B),
                StickSpec(x: 0.70, y: 0.27, wRatio: 0.18, hRatio: 0.34, color: G),
                StickSpec(x: 0.30, y: 0.73, wRatio: 0.18, hRatio: 0.34, color: G),
                StickSpec(x: 0.70, y: 0.73, wRatio: 0.18, hRatio: 0.34, color: B)
            ]
        case 5:
            return [
                StickSpec(x: 0.25, y: 0.26, wRatio: 0.16, hRatio: 0.34, color: G),
                StickSpec(x: 0.75, y: 0.26, wRatio: 0.16, hRatio: 0.34, color: B),
                StickSpec(x: 0.50, y: 0.50, wRatio: 0.16, hRatio: 0.34, color: R),
                StickSpec(x: 0.25, y: 0.74, wRatio: 0.16, hRatio: 0.34, color: B),
                StickSpec(x: 0.75, y: 0.74, wRatio: 0.16, hRatio: 0.34, color: G)
            ]
        case 6:
            let xs: [CGFloat] = [0.24, 0.50, 0.76]
            return xs.map { StickSpec(x: $0, y: 0.27, wRatio: 0.15, hRatio: 0.34, color: G) } +
                   xs.map { StickSpec(x: $0, y: 0.73, wRatio: 0.15, hRatio: 0.34, color: B) }
        case 7:
            let xs: [CGFloat] = [0.24, 0.50, 0.76]
            return [StickSpec(x: 0.50, y: 0.18, wRatio: 0.15, hRatio: 0.25, color: R)] +
                   xs.map { StickSpec(x: $0, y: 0.50, wRatio: 0.15, hRatio: 0.25, color: G) } +
                   xs.map { StickSpec(x: $0, y: 0.82, wRatio: 0.15, hRatio: 0.25, color: B) }
        case 8:
            return [
                StickSpec(x: 0.24, y: 0.22, wRatio: 0.14, hRatio: 0.28, color: G),
                StickSpec(x: 0.50, y: 0.28, wRatio: 0.14, hRatio: 0.28, color: G, angle: -24),
                StickSpec(x: 0.50, y: 0.28, wRatio: 0.14, hRatio: 0.28, color: G, angle: 24),
                StickSpec(x: 0.76, y: 0.22, wRatio: 0.14, hRatio: 0.28, color: G),
                StickSpec(x: 0.24, y: 0.78, wRatio: 0.14, hRatio: 0.28, color: B),
                StickSpec(x: 0.50, y: 0.72, wRatio: 0.14, hRatio: 0.28, color: B, angle: 24),
                StickSpec(x: 0.50, y: 0.72, wRatio: 0.14, hRatio: 0.28, color: B, angle: -24),
                StickSpec(x: 0.76, y: 0.78, wRatio: 0.14, hRatio: 0.28, color: B)
            ]
        default: // 9
            let xs: [CGFloat] = [0.23, 0.50, 0.77]
            let rows: [(CGFloat, Color)] = [(0.19, G), (0.50, R), (0.81, B)]
            return rows.flatMap { y, c in
                xs.map { x in StickSpec(x: x, y: y, wRatio: 0.14, hRatio: 0.25, color: c) }
            }
        }
    }

    // MARK: - 三元牌 (Dragons)

    @ViewBuilder
    private func dragonFace(dragon: Dragon) -> some View {
        switch dragon {
        case .red:
            Text("中")
                .font(.system(size: width * 0.58, weight: .heavy, design: .serif))
                .foregroundStyle(HKTheme.inkCrimson)
        case .green:
            Text("發")
                .font(.system(size: width * 0.56, weight: .heavy, design: .serif))
                .foregroundStyle(HKTheme.inkBamboo)
        case .white:
            // Classic Hong Kong hollow blue rectangle frame for 白板
            RoundedRectangle(cornerRadius: max(2, width * 0.08))
                .stroke(HKTheme.inkCobalt, lineWidth: max(2, width * 0.07))
                .padding(width * 0.10)
        }
    }

    // MARK: - 花牌 (Flowers)

    private func flowerFace(flower: FlowerKind) -> some View {
        let color = flower.group == .seasons ? HKTheme.inkCrimson : HKTheme.inkCobalt
        return ZStack {
            VStack(spacing: 0) {
                HStack {
                    Text("\(flower.seatNumber)")
                        .font(.system(size: max(8, width * 0.26), weight: .heavy, design: .rounded))
                        .foregroundStyle(color)
                    Spacer()
                }
                Spacer()
            }
            Text(flower.chineseName)
                .font(.system(size: width * 0.50, weight: .heavy, design: .serif))
                .foregroundStyle(color)
                .offset(y: width * 0.08)
        }
    }
}

/// Face-down jade green Mahjong tile back for opponent concealed hands.
public struct TileBackView: View {
    public var width: CGFloat = 24
    public var height: CGFloat? = nil

    public init(width: CGFloat = 24, height: CGFloat? = nil) {
        self.width = width
        self.height = height
    }

    public var body: some View {
        let h = height ?? width * 1.36
        RoundedRectangle(cornerRadius: max(3, width * 0.15), style: .continuous)
            .fill(
                LinearGradient(
                    colors: [HKTheme.tileJadeBack, HKTheme.tileJadeBorder],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                )
            )
            .overlay(
                RoundedRectangle(cornerRadius: max(2, width * 0.12), style: .continuous)
                    .stroke(Color.white.opacity(0.22), lineWidth: 1)
                    .padding(1.5)
            )
            .frame(width: width, height: h)
            .shadow(color: .black.opacity(0.28), radius: 1.5, y: 1.5)
    }
}

/// Renders a declared meld (上 / 碰 / 明槓 / 加槓 / 暗槓).
/// Per 香港麻雀總例: 暗槓的四張牌會全部公開直至該局完結.
public struct MeldView: View {
    public let meld: Meld
    public var tileWidth: CGFloat = 26

    public var body: some View {
        HStack(spacing: 1) {
            ForEach(meld.tiles) { tile in
                TileView(kind: tile.kind, width: tileWidth)
            }
        }
        .padding(2)
        .background(
            RoundedRectangle(cornerRadius: 4)
                .fill(meld.kind == .concealedKong ? Color.black.opacity(0.26) : Color.black.opacity(0.14))
        )
        .overlay {
            if meld.kind == .concealedKong {
                RoundedRectangle(cornerRadius: 4)
                    .stroke(HKTheme.brassGold.opacity(0.65), lineWidth: 1)
            }
        }
    }
}
