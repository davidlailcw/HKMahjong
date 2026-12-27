import SwiftUI
import HKMahjongEngine

public struct GameTableView: View {
    @ObservedObject public var coordinator: RoomCoordinator
    @State private var selectedTileId: Int? = nil
    @State private var showChowPicker = false
    @State private var showKongPicker = false
    @State private var showRulesSheet = false
    @State private var showExitConfirm = false
    @State private var showChatPopover = false

    private let quickPhrases = ["食糊啦！", "快啲打啦！", "好牌！", "唔好意思！", "再來一局！"]

    public var body: some View {
        ZStack {
            HKTheme.tableBackground

            if let view = coordinator.viewState {
                tableLayout(view: view)

                // Overlay announcement banner (碰 / 上 / 槓 / 補花 / 搶槓)
                if let ann = view.announcement {
                    VStack {
                        HStack(spacing: 8) {
                            Text(ann.text)
                                .font(.headline.weight(.black))
                                .foregroundStyle(HKTheme.brassGold)
                            if let kind = ann.tileKind {
                                TileView(kind: kind, width: 22)
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                        .background(Color.black.opacity(0.68), in: Capsule())
                        .overlay(Capsule().stroke(HKTheme.brassGold.opacity(0.6), lineWidth: 1))
                        .padding(.top, 52)
                        Spacer()
                    }
                    .allowsHitTesting(false)
                    .transition(.opacity.combined(with: .scale))
                }

                // Airplane reconnect / seat-reclaim status pill
                if let notice = coordinator.reconnectNotice {
                    VStack {
                        HStack(spacing: 6) {
                            ProgressView().controlSize(.mini).tint(.black)
                            Text(notice)
                                .font(.caption.weight(.bold))
                                .foregroundStyle(.black)
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                        .background(HKTheme.brassGold, in: Capsule())
                        .padding(.top, 8)
                        Spacer()
                    }
                    .allowsHitTesting(false)
                } else if let mp = coordinator.multipeer {
                    MultipeerReconnectingPill(multipeer: mp)
                }

                // Quick chat toast
                if let chat = coordinator.chatBanner {
                    VStack {
                        Spacer()
                        Text(chat)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 7)
                            .background(Color.black.opacity(0.75), in: Capsule())
                            .padding(.bottom, 130)
                    }
                    .allowsHitTesting(false)
                }

                // Round End Overlay
                if case let .roundEnded(roundResult) = view.phase {
                    RoundResultView(
                        result: roundResult,
                        seats: view.seats,
                        isHost: coordinator.isHost,
                        onNextRound: { coordinator.requestNextRound() },
                        onExit: { coordinator.leaveToMenu() }
                    )
                }

                // Match End Overlay
                if case let .matchEnded(matchResult) = view.phase {
                    MatchResultView(
                        result: matchResult,
                        onBackToMenu: { coordinator.leaveToMenu() }
                    )
                }
            } else {
                VStack(spacing: 12) {
                    ProgressView().tint(.white)
                    Text("正在同步牌局資料…")
                        .foregroundStyle(.white)
                }
            }
        }
        .sheet(isPresented: $showRulesSheet) {
            RulesReferenceView()
        }
        .confirmationDialog("確定離開牌局？", isPresented: $showExitConfirm, titleVisibility: .visible) {
            Button("離開返回主選單", role: .destructive) {
                coordinator.leaveToMenu()
            }
            Button("繼續對局", role: .cancel) {}
        }
    }

    // MARK: - Main Table Layout (Relative to viewerSeat: Bottom=Self, Right=下家, Top=對家, Left=上家)

    private func tableLayout(view: PlayerViewState) -> some View {
        let selfSeatIdx = view.viewerSeat
        let rightSeatIdx = (selfSeatIdx + 1) % 4 // 下家 (counter-clockwise next)
        let topSeatIdx = (selfSeatIdx + 2) % 4   // 對家
        let leftSeatIdx = (selfSeatIdx + 3) % 4  // 上家

        let selfSeat = view.seats[selfSeatIdx]
        let rightSeat = view.seats[rightSeatIdx]
        let topSeat = view.seats[topSeatIdx]
        let leftSeat = view.seats[leftSeatIdx]

        return VStack(spacing: 4) {
            // Top Row: Utility buttons + Top Opponent (對家)
            ZStack {
                opponentTopStrip(seat: topSeat, isActive: isActiveSeat(topSeatIdx, in: view))
                HStack {
                    Button {
                        showExitConfirm = true
                    } label: {
                        Image(systemName: "rectangle.portrait.and.arrow.right")
                            .font(.subheadline.weight(.bold))
                            .padding(8)
                            .background(Color.black.opacity(0.35), in: Circle())
                            .foregroundStyle(.white)
                    }

                    Button {
                        showRulesSheet = true
                    } label: {
                        Image(systemName: "book.closed.fill")
                            .font(.subheadline.weight(.bold))
                            .padding(8)
                            .background(Color.black.opacity(0.35), in: Circle())
                            .foregroundStyle(HKTheme.brassGold)
                    }

                    Spacer()

                    Button {
                        showChatPopover.toggle()
                    } label: {
                        Image(systemName: "bubble.left.fill")
                            .font(.subheadline.weight(.bold))
                            .padding(8)
                            .background(Color.black.opacity(0.35), in: Circle())
                            .foregroundStyle(.white)
                    }
                    .popover(isPresented: $showChatPopover) {
                        VStack(spacing: 8) {
                            ForEach(quickPhrases, id: \.self) { phrase in
                                Button(phrase) {
                                    coordinator.sendQuickChat(phrase)
                                    showChatPopover = false
                                }
                                .buttonStyle(.bordered)
                            }
                        }
                        .padding(12)
                    }
                }
                .padding(.horizontal, 12)
            }
            .padding(.top, 4)

            // Middle Row: Left Opponent (上家) | Center Compass & 4 Discard Rivers | Right Opponent (下家)
            HStack(spacing: 6) {
                opponentSideStrip(seat: leftSeat, isActive: isActiveSeat(leftSeatIdx, in: view), isLeft: true)

                centerArena(
                    view: view,
                    topSeat: topSeat,
                    leftSeat: leftSeat,
                    rightSeat: rightSeat,
                    selfSeat: selfSeat
                )

                opponentSideStrip(seat: rightSeat, isActive: isActiveSeat(rightSeatIdx, in: view), isLeft: false)
            }
            .frame(maxHeight: .infinity)

            // Action Bar (floating above player's hand when actions exist)
            actionBar(view: view)

            // Bottom Player Area: Melds/Flowers (left-bottom per 總例) + Concealed Hand
            bottomPlayerArea(view: view, seat: selfSeat)
                .padding(.bottom, 6)
        }
        .padding(.horizontal, 8)
    }

    // MARK: - Center Arena (Discard Rivers + Compass Hub)

    private func centerArena(
        view: PlayerViewState,
        topSeat: PublicSeatState,
        leftSeat: PublicSeatState,
        rightSeat: PublicSeatState,
        selfSeat: PublicSeatState
    ) -> some View {
        VStack(spacing: 4) {
            // Top discard river
            discardRiver(discards: topSeat.discards, lastTileId: view.lastDiscardTile?.id, maxPerRow: 9)

            HStack(spacing: 8) {
                // Left discard river
                discardRiver(discards: leftSeat.discards, lastTileId: view.lastDiscardTile?.id, maxPerRow: 5)
                    .frame(maxWidth: 135)

                // Center Compass & Round Info Hub
                VStack(spacing: 4) {
                    Text(view.roundLabel)
                        .font(.headline.weight(.black))
                        .foregroundStyle(HKTheme.brassGold)

                    HStack(spacing: 6) {
                        Label("餘 \(view.remainingWallCount)", systemImage: "square.stack.3d.up.fill")
                            .font(.caption.monospacedDigit().weight(.bold))
                            .foregroundStyle(.white)

                        if !view.dice.isEmpty {
                            Text("🎲 \(view.dice.map(String.init).joined(separator: "·"))")
                                .font(.caption2.monospacedDigit())
                                .foregroundStyle(.white.opacity(0.75))
                        }
                    }

                    if let lastTile = view.lastDiscardTile, let lastSeat = view.lastDiscardSeat {
                        HStack(spacing: 6) {
                            Text("\(view.seats[lastSeat].wind.chineseName)打出")
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(.white.opacity(0.8))
                            TileView(kind: lastTile.kind, width: 26, isHighlighted: true)
                        }
                        .padding(.top, 2)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(Color.black.opacity(0.36), in: RoundedRectangle(cornerRadius: 14))
                .overlay(
                    RoundedRectangle(cornerRadius: 14)
                        .stroke(HKTheme.brassGold.opacity(0.42), lineWidth: 1.2)
                )

                // Right discard river
                discardRiver(discards: rightSeat.discards, lastTileId: view.lastDiscardTile?.id, maxPerRow: 5)
                    .frame(maxWidth: 135)
            }

            // Self discard river
            discardRiver(discards: selfSeat.discards, lastTileId: view.lastDiscardTile?.id, maxPerRow: 9)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func discardRiver(discards: [DiscardedTile], lastTileId: Int?, maxPerRow: Int) -> some View {
        let visible = discards.filter { !$0.wasClaimed }
        let rows = stride(from: 0, to: visible.count, by: maxPerRow).map {
            Array(visible[$0..<min($0 + maxPerRow, visible.count)])
        }
        return VStack(alignment: .leading, spacing: 2) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 2) {
                    ForEach(row) { item in
                        TileView(
                            kind: item.tile.kind,
                            width: 22,
                            isHighlighted: item.tile.id == lastTileId
                        )
                    }
                }
            }
        }
        .frame(minHeight: 34)
    }

    // MARK: - Opponent Strips

    private func opponentTopStrip(seat: PublicSeatState, isActive: Bool) -> some View {
        HStack(spacing: 10) {
            seatBadge(seat: seat, isActive: isActive)

            // Face-down concealed tiles
            HStack(spacing: 1.5) {
                ForEach(0..<min(seat.concealedCount, 14), id: \.self) { _ in
                    TileBackView(width: 17)
                }
            }

            // Open melds & flowers
            HStack(spacing: 4) {
                ForEach(seat.melds) { meld in
                    MeldView(meld: meld, tileWidth: 19)
                }
                if !seat.flowers.isEmpty {
                    HStack(spacing: 1) {
                        ForEach(seat.flowers) { f in
                            TileView(kind: f.kind, width: 18)
                        }
                    }
                }
            }
        }
    }

    private func opponentSideStrip(seat: PublicSeatState, isActive: Bool, isLeft: Bool) -> some View {
        VStack(spacing: 6) {
            seatBadge(seat: seat, isActive: isActive)

            Text("暗手 \(seat.concealedCount) 張")
                .font(.caption2.monospacedDigit())
                .foregroundStyle(.white.opacity(0.78))

            // Melds stacked cleanly
            VStack(spacing: 3) {
                ForEach(seat.melds) { meld in
                    MeldView(meld: meld, tileWidth: 18)
                }
            }

            if !seat.flowers.isEmpty {
                LazyVGrid(columns: [GridItem(.fixed(19)), GridItem(.fixed(19))], spacing: 2) {
                    ForEach(seat.flowers) { f in
                        TileView(kind: f.kind, width: 18)
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .frame(width: 96)
        .padding(.vertical, 4)
    }

    private func seatBadge(seat: PublicSeatState, isActive: Bool) -> some View {
        VStack(spacing: 2) {
            HStack(spacing: 4) {
                Text(seat.wind.chineseName)
                    .font(.caption.weight(.black))
                    .frame(width: 22, height: 22)
                    .background(seat.isDealer ? HKTheme.inkCrimson : Color.black.opacity(0.45), in: Circle())
                    .foregroundStyle(.white)
                Text(seat.info.name)
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.white)
                    .lineLimit(1)
            }
            HStack(spacing: 4) {
                Text("\(seat.score >= 0 ? "+" : "")\(seat.score)")
                    .font(.caption2.monospacedDigit().weight(.bold))
                    .foregroundStyle(seat.score >= 0 ? HKTheme.brassGold : Color.red.opacity(0.9))
                if seat.hasBaoPaiWarning {
                    Text("包")
                        .font(.system(size: 9, weight: .black))
                        .padding(.horizontal, 4)
                        .padding(.vertical, 1)
                        .background(HKTheme.inkCrimson, in: Capsule())
                        .foregroundStyle(.white)
                }
            }
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 5)
        .background(Color.black.opacity(isActive ? 0.52 : 0.28), in: RoundedRectangle(cornerRadius: 10))
        .overlay(
            RoundedRectangle(cornerRadius: 10)
                .stroke(isActive ? HKTheme.brassGold : Color.white.opacity(0.15), lineWidth: isActive ? 2 : 1)
        )
    }

    // MARK: - Action Bar (食糊 / 自摸 / 花糊 / 槓 / 碰 / 上 / 過)

    @ViewBuilder
    private func actionBar(view: PlayerViewState) -> some View {
        let legal = view.legalActions
        let showBar = legal.canFlowerWin || legal.canSelfDrawWin || legal.canClaimWin ||
            legal.canClaimExposedKong || legal.canClaimPong || !legal.chowOptions.isEmpty ||
            !legal.concealedKongKinds.isEmpty || !legal.addedKongKinds.isEmpty

        if showBar {
            HStack(spacing: 10) {
                if legal.canFlowerWin {
                    actionButton(legal.flowerWinCount == 8 ? "大花糊！" : "小花糊！", color: HKTheme.inkCrimson) {
                        coordinator.sendAction(.declareFlowerWin)
                    }
                    actionButton("繼續補花", color: .gray) {
                        coordinator.sendAction(.declineFlowerWin)
                    }
                }

                if legal.canSelfDrawWin {
                    actionButton("自摸！", color: HKTheme.inkCrimson) {
                        coordinator.sendAction(.declareSelfDrawWin)
                    }
                }

                if legal.canClaimWin {
                    actionButton("食糊！", color: HKTheme.inkCrimson) {
                        coordinator.sendAction(.claimWin)
                    }
                }

                if legal.canClaimExposedKong {
                    actionButton("明槓", color: HKTheme.inkCobalt) {
                        coordinator.sendAction(.claimExposedKong)
                    }
                }

                if !legal.concealedKongKinds.isEmpty || !legal.addedKongKinds.isEmpty {
                    actionButton("開槓", color: HKTheme.inkCobalt) {
                        let total = legal.concealedKongKinds.count + legal.addedKongKinds.count
                        if total == 1 {
                            if let k = legal.concealedKongKinds.first {
                                coordinator.sendAction(.declareConcealedKong(kind: k))
                            } else if let k = legal.addedKongKinds.first {
                                coordinator.sendAction(.declareAddedKong(kind: k))
                            }
                        } else {
                            showKongPicker = true
                        }
                    }
                    .popover(isPresented: $showKongPicker) {
                        VStack(spacing: 10) {
                            Text("選擇開槓牌")
                                .font(.headline)
                            ForEach(legal.concealedKongKinds, id: \.self) { k in
                                Button("暗槓 \(k.displayName)") {
                                    coordinator.sendAction(.declareConcealedKong(kind: k))
                                    showKongPicker = false
                                }
                                .buttonStyle(.borderedProminent)
                            }
                            ForEach(legal.addedKongKinds, id: \.self) { k in
                                Button("加槓 \(k.displayName)") {
                                    coordinator.sendAction(.declareAddedKong(kind: k))
                                    showKongPicker = false
                                }
                                .buttonStyle(.borderedProminent)
                            }
                        }
                        .padding()
                    }
                }

                if legal.canClaimPong {
                    actionButton("碰", color: Color(red: 0.85, green: 0.48, blue: 0.12)) {
                        coordinator.sendAction(.claimPong)
                    }
                }

                if !legal.chowOptions.isEmpty {
                    actionButton("上", color: HKTheme.inkBamboo) {
                        if legal.chowOptions.count == 1 {
                            coordinator.sendAction(.claimChow(handTileIds: legal.chowOptions[0].handTiles.map(\.id)))
                        } else {
                            showChowPicker = true
                        }
                    }
                    .popover(isPresented: $showChowPicker) {
                        VStack(spacing: 10) {
                            Text("選擇上牌組合")
                                .font(.headline)
                            ForEach(legal.chowOptions) { opt in
                                Button {
                                    coordinator.sendAction(.claimChow(handTileIds: opt.handTiles.map(\.id)))
                                    showChowPicker = false
                                } label: {
                                    HStack(spacing: 4) {
                                        ForEach(opt.resultingKinds, id: \.self) { kind in
                                            TileView(kind: kind, width: 32)
                                        }
                                    }
                                    .padding(6)
                                    .background(Color.black.opacity(0.1), in: RoundedRectangle(cornerRadius: 8))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding()
                    }
                }

                if legal.canPass && !legal.canFlowerWin {
                    actionButton("過", color: Color.black.opacity(0.65)) {
                        coordinator.sendAction(.pass)
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 6)
            .background(.ultraThinMaterial, in: Capsule())
        }
    }

    private func actionButton(_ title: String, color: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.headline.weight(.black))
                .foregroundStyle(.white)
                .padding(.horizontal, 18)
                .padding(.vertical, 8)
                .background(color, in: Capsule())
                .overlay(Capsule().stroke(HKTheme.brassGold.opacity(0.65), lineWidth: 1.2))
                .shadow(color: .black.opacity(0.35), radius: 3, y: 2)
        }
        .buttonStyle(.plain)
    }

    // MARK: - Bottom Player Hand + Left-Bottom Melds/Flowers

    private func bottomPlayerArea(view: PlayerViewState, seat: PublicSeatState) -> some View {
        let forbiddenSet = Set(view.legalActions.forbiddenDiscardKinds)
        let isMyTurn = isActiveSeat(view.viewerSeat, in: view) && view.legalActions.canDiscard

        return VStack(spacing: 4) {
            // Optional 叫糊 (Waiting) indicator strip + Self seat badge + Melds/Flowers (暗手左下方 per 總例)
            HStack(spacing: 10) {
                seatBadge(seat: seat, isActive: isActiveSeat(view.viewerSeat, in: view))

                // Melds placed at bottom-left of hand
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(seat.melds) { meld in
                            MeldView(meld: meld, tileWidth: 26)
                        }
                        if !seat.flowers.isEmpty {
                            HStack(spacing: 2) {
                                ForEach(seat.flowers) { f in
                                    TileView(kind: f.kind, width: 24)
                                }
                            }
                            .padding(.leading, 4)
                        }
                    }
                }
                .frame(maxHeight: 40)

                if !view.waitingHints.isEmpty {
                    HStack(spacing: 4) {
                        Text("叫糊：")
                            .font(.caption.weight(.black))
                            .foregroundStyle(HKTheme.brassGold)
                        ForEach(view.waitingHints.prefix(6), id: \.self) { hint in
                            TileView(kind: hint, width: 20)
                        }
                    }
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Color.black.opacity(0.45), in: Capsule())
                }
            }
            .padding(.horizontal, 8)

            // Interactive Concealed Hand
            HStack(spacing: 3) {
                let normalTiles = view.myHand.filter { $0.id != view.myLastDrawnTileId }
                let drawnTile = view.myHand.first { $0.id == view.myLastDrawnTileId }

                ForEach(normalTiles) { tile in
                    handTileButton(
                        tile: tile,
                        isSelected: selectedTileId == tile.id,
                        isForbidden: isMyTurn && forbiddenSet.contains(tile.kind),
                        canDiscard: isMyTurn
                    )
                }

                if let drawnTile {
                    Spacer().frame(width: 10)
                    handTileButton(
                        tile: drawnTile,
                        isSelected: selectedTileId == drawnTile.id,
                        isForbidden: isMyTurn && forbiddenSet.contains(drawnTile.kind),
                        canDiscard: isMyTurn
                    )
                }
            }
            .frame(maxWidth: .infinity)
        }
    }

    private func handTileButton(tile: Tile, isSelected: Bool, isForbidden: Bool, canDiscard: Bool) -> some View {
        Button {
            guard !isForbidden else { return }
            if isSelected && canDiscard {
                selectedTileId = nil
                coordinator.sendAction(.discard(tileId: tile.id))
            } else {
                selectedTileId = (selectedTileId == tile.id) ? nil : tile.id
            }
        } label: {
            TileView(
                kind: tile.kind,
                width: 44,
                isSelected: isSelected,
                isDisabled: isForbidden
            )
        }
        .buttonStyle(.plain)
    }

    private func isActiveSeat(_ seat: Int, in view: PlayerViewState) -> Bool {
        switch view.phase {
        case let .playerTurn(active), let .awaitingFlowerWinDecision(active, _):
            return active == seat
        default:
            return false
        }
    }
}

private struct MultipeerReconnectingPill: View {
    @ObservedObject var multipeer: MultipeerTransport

    var body: some View {
        if multipeer.isReconnecting {
            VStack {
                HStack(spacing: 6) {
                    ProgressView().controlSize(.mini).tint(.black)
                    Text("訊號波動，正在自動重連房主…")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.black)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 6)
                .background(Color.orange, in: Capsule())
                .padding(.top, 8)
                Spacer()
            }
            .allowsHitTesting(false)
        }
    }
}

