import SwiftUI
import UIKit
import HKMahjongEngine

public struct LobbyView: View {
    @ObservedObject public var coordinator: RoomCoordinator
    @State private var joinCodeInput: String = ""

    public var body: some View {
        ZStack {
            HKTheme.tableBackground

            VStack(spacing: 14) {
                // Top Header Bar
                HStack {
                    Button {
                        coordinator.leaveToMenu()
                    } label: {
                        Label("返回主選單", systemImage: "chevron.left")
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .background(.ultraThinMaterial, in: Capsule())
                            .foregroundStyle(.white)
                    }

                    Spacer()

                    VStack(spacing: 2) {
                        Text(coordinator.mode.rawValue)
                            .font(.headline.weight(.bold))
                            .foregroundStyle(HKTheme.brassGold)
                        if !coordinator.roomSnapshot.roomCode.isEmpty {
                            Text("房間：\(coordinator.roomSnapshot.roomCode)")
                                .font(.caption.monospaced())
                                .foregroundStyle(.white.opacity(0.85))
                        }
                    }

                    Spacer()

                    if let status = coordinator.statusBanner {
                        Text(status)
                            .font(.caption)
                            .foregroundStyle(.white.opacity(0.8))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(Color.black.opacity(0.3), in: Capsule())
                    }
                }
                .padding(.horizontal, 20)
                .padding(.top, 10)

                HStack(spacing: 18) {
                    // Left: 4-Seat Table Preview OR Nearby/Online Discovery
                    if coordinator.mode == .bluetoothLAN && !coordinator.isHost && !hasJoinedRoom {
                        bluetoothBrowserPanel
                    } else if coordinator.mode == .onlineWebSocket && coordinator.roomSnapshot.roomCode.isEmpty {
                        onlineRoomFinderPanel
                    } else {
                        seatsPanel
                    }

                    // Right: Rule Settings & Start CTA
                    rulesAndActionPanel
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 16)
            }
        }
        .alert("提示", isPresented: Binding(
            get: { coordinator.errorMessage != nil },
            set: { if !$0 { coordinator.errorMessage = nil } }
        )) {
            Button("確定", role: .cancel) { coordinator.errorMessage = nil }
        } message: {
            Text(coordinator.errorMessage ?? "")
        }
    }

    private var hasJoinedRoom: Bool {
        coordinator.roomSnapshot.seats.contains { $0.isConnected }
    }

    // MARK: - 4-Seat Panel

    private var seatsPanel: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("座位安排（逆時針輪莊）")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(HKTheme.brassGold)
                Spacer()
                if coordinator.mode == .onlineWebSocket && !coordinator.roomSnapshot.roomCode.isEmpty {
                    Button {
                        UIPasteboard.general.string = coordinator.roomSnapshot.roomCode
                        coordinator.statusBanner = "已複製房間碼：\(coordinator.roomSnapshot.roomCode)"
                    } label: {
                        Label("複製房碼 \(coordinator.roomSnapshot.roomCode)", systemImage: "doc.on.doc")
                            .font(.caption.weight(.bold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(HKTheme.brassGold.opacity(0.22), in: Capsule())
                            .foregroundStyle(HKTheme.brassGold)
                    }
                }
            }

            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                ForEach(coordinator.roomSnapshot.seats) { seat in
                    HStack(spacing: 12) {
                        Text(seat.wind.chineseName)
                            .font(.title2.weight(.black))
                            .frame(width: 44, height: 44)
                            .background(
                                seat.seat == 0 ? HKTheme.inkCrimson : Color.black.opacity(0.35),
                                in: RoundedRectangle(cornerRadius: 12)
                            )
                            .foregroundStyle(.white)

                        VStack(alignment: .leading, spacing: 3) {
                            HStack(spacing: 4) {
                                Text(seat.name)
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(.white)
                                    .lineLimit(1)
                                if seat.isHost {
                                    Text("房主")
                                        .font(.caption2.weight(.bold))
                                        .padding(.horizontal, 5)
                                        .padding(.vertical, 2)
                                        .background(HKTheme.brassGold, in: Capsule())
                                        .foregroundStyle(.black)
                                }
                            }
                            Text(seatStatusLabel(seat))
                                .font(.caption)
                                .foregroundStyle(seat.isConnected ? Color.green.opacity(0.9) : .white.opacity(0.55))
                        }
                        Spacer()
                    }
                    .padding(12)
                    .background(Color.black.opacity(0.26), in: RoundedRectangle(cornerRadius: 14))
                    .overlay(
                        RoundedRectangle(cornerRadius: 14)
                            .stroke(seat.seat == coordinator.localSeat ? HKTheme.brassGold : Color.white.opacity(0.12), lineWidth: 1.2)
                    )
                }
            }
            Spacer()
        }
        .padding(16)
        .frame(maxWidth: .infinity)
        .background(Color.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 18))
    }

    private func seatStatusLabel(_ seat: LobbySeat) -> String {
        if seat.isAI { return "AI 智能雀友" }
        if seat.isConnected { return seat.isReady ? "已準備" : "已連線" }
        return coordinator.roomSnapshot.ruleConfig.fillWithAI ? "開局時自動補 AI" : "空位"
    }

    // MARK: - Bluetooth Nearby Browser

    private var bluetoothBrowserPanel: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("附近的藍牙 / 區域網牌檯", systemImage: "dot.radiowaves.left.and.right")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(HKTheme.brassGold)
                Spacer()
                ProgressView().tint(.white)
            }

            if let mp = coordinator.multipeer {
                BluetoothHostListView(multipeer: mp) { host in
                    coordinator.joinNearbyHost(host)
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity)
        .background(Color.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 18))
    }

    // MARK: - Online WebSocket Room Finder

    private var onlineRoomFinderPanel: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("網上對戰大廳")
                .font(.subheadline.weight(.bold))
                .foregroundStyle(HKTheme.brassGold)

            HStack(spacing: 10) {
                Button {
                    coordinator.createOnlineRoom(isPublic: true)
                } label: {
                    Label("建立公開房", systemImage: "plus.circle.fill")
                        .font(.subheadline.weight(.bold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(HKTheme.brassGold, in: RoundedRectangle(cornerRadius: 12))
                        .foregroundStyle(.black)
                }

                Button {
                    coordinator.quickMatchOnline()
                } label: {
                    Label("快速配對", systemImage: "bolt.fill")
                        .font(.subheadline.weight(.bold))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 10)
                        .background(Color.green.opacity(0.8), in: RoundedRectangle(cornerRadius: 12))
                        .foregroundStyle(.white)
                }
            }

            HStack(spacing: 8) {
                TextField("輸入 6 位房間碼", text: $joinCodeInput)
                    .textFieldStyle(.roundedBorder)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                Button("加入") {
                    coordinator.joinOnlineRoom(code: joinCodeInput)
                }
                .buttonStyle(.borderedProminent)
                .tint(HKTheme.brassGold)
                .disabled(joinCodeInput.trimmingCharacters(in: .whitespaces).count < 4)
            }

            Divider().overlay(.white.opacity(0.2))

            HStack {
                Text("公開房間列表")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.75))
                Spacer()
                Button("刷新") {
                    coordinator.webSocket?.fetchPublicRooms()
                }
                .font(.caption.weight(.bold))
                .foregroundStyle(HKTheme.brassGold)
            }

            if let ws = coordinator.webSocket {
                OnlineRoomListView(webSocket: ws) { code in
                    coordinator.joinOnlineRoom(code: code)
                }
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity)
        .background(Color.black.opacity(0.22), in: RoundedRectangle(cornerRadius: 18))
    }

    // MARK: - Rule Configuration & Start Button

    private var rulesAndActionPanel: some View {
        let cfgBinding = Binding<RuleConfig>(
            get: { coordinator.roomSnapshot.ruleConfig },
            set: { coordinator.updateRuleConfig($0) }
        )

        return VStack(alignment: .leading, spacing: 10) {
            Text("牌例設定（香港麻雀總例）")
                .font(.subheadline.weight(.bold))
                .foregroundStyle(HKTheme.brassGold)

            Toggle("花牌規則（144張；關閉則 136張＋門前清）", isOn: cfgBinding.useFlowers)
                .font(.caption)
                .tint(HKTheme.brassGold)
                .disabled(!coordinator.isHost)

            Toggle("決賽連莊（莊家食糊連莊；流局不連莊）", isOn: cfgBinding.allowDealerStreak)
                .font(.caption)
                .tint(HKTheme.brassGold)
                .disabled(!coordinator.isHost)

            Toggle("空位自動補 AI 電腦雀友", isOn: cfgBinding.fillWithAI)
                .font(.caption)
                .tint(HKTheme.brassGold)
                .disabled(!coordinator.isHost)

            HStack {
                Text("局數")
                    .font(.caption)
                Spacer()
                Picker("局數", selection: cfgBinding.totalWindRounds) {
                    Text("一圈（東圈4局）").tag(1)
                    Text("四圈（東南西北16局）").tag(4)
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 195)
                .disabled(!coordinator.isHost)
            }

            HStack {
                Text("起糊 / 封頂")
                    .font(.caption)
                Spacer()
                Text("三番起糊・十番上限（100/底半辣上）")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(HKTheme.brassGold)
            }

            Spacer()

            if coordinator.isHost {
                Button {
                    coordinator.startMatch()
                } label: {
                    Text("立即開檯")
                        .font(.headline.weight(.heavy))
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(HKTheme.brassGold, in: RoundedRectangle(cornerRadius: 14))
                        .foregroundStyle(.black)
                }
            } else if hasJoinedRoom {
                Text("等待房主按「立即開檯」…")
                    .font(.subheadline.weight(.semibold))
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                    .background(Color.black.opacity(0.32), in: RoundedRectangle(cornerRadius: 14))
                    .foregroundStyle(.white.opacity(0.85))
            }
        }
        .foregroundStyle(.white)
        .padding(16)
        .frame(width: 310)
        .background(Color.black.opacity(0.26), in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct BluetoothHostListView: View {
    @ObservedObject var multipeer: MultipeerTransport
    let onSelect: (DiscoveredNearbyHost) -> Void

    var body: some View {
        if !multipeer.discoveredHosts.isEmpty {
            ScrollView {
                VStack(spacing: 10) {
                    ForEach(multipeer.discoveredHosts) { host in
                        Button {
                            onSelect(host)
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(host.roomTitle)
                                        .font(.headline)
                                        .foregroundStyle(.white)
                                    Text(host.ruleSummary)
                                        .font(.caption)
                                        .foregroundStyle(.white.opacity(0.75))
                                }
                                Spacer()
                                Text(host.playerCountText)
                                    .font(.caption.monospacedDigit().weight(.bold))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(HKTheme.brassGold.opacity(0.25), in: Capsule())
                                    .foregroundStyle(HKTheme.brassGold)
                                    Text(host.isReconnectOnly ? "原局重連" : "加入")
                                        .font(.subheadline.weight(.bold))
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 6)
                                        .background(host.isReconnectOnly ? Color.orange : HKTheme.brassGold, in: Capsule())
                                        .foregroundStyle(.black)
                            }
                            .padding(12)
                            .background(Color.black.opacity(0.32), in: RoundedRectangle(cornerRadius: 14))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        } else {
            Spacer()
            VStack(spacing: 8) {
                Image(systemName: "antenna.radiowaves.left.and.right")
                    .font(.largeTitle)
                    .foregroundStyle(.white.opacity(0.5))
                Text("請確保房主已開啟「建立牌檯」，且雙方在飛行模式下同時開啟「Wi-Fi」與「藍牙」（免連路由器）。")
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.72))
                    .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            Spacer()
        }
    }
}

private struct OnlineRoomListView: View {
    @ObservedObject var webSocket: WebSocketTransport
    let onJoin: (String) -> Void

    var body: some View {
        if !webSocket.publicRooms.isEmpty {
            ScrollView {
                VStack(spacing: 8) {
                    ForEach(webSocket.publicRooms) { room in
                        Button {
                            onJoin(room.roomCode)
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("\(room.hostName) 的房間（\(room.roomCode)）")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(.white)
                                    Text(room.ruleSummary)
                                        .font(.caption2)
                                        .foregroundStyle(.white.opacity(0.7))
                                }
                                Spacer()
                                Text("\(room.playerCount)/4")
                                    .font(.caption.monospacedDigit())
                                    .foregroundStyle(HKTheme.brassGold)
                            }
                            .padding(10)
                            .background(Color.black.opacity(0.28), in: RoundedRectangle(cornerRadius: 10))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        } else {
            Text("暫無公開房間，可立即建立新房間或按「快速配對」。")
                .font(.caption)
                .foregroundStyle(.white.opacity(0.6))
            Spacer()
        }
    }
}

