import SwiftUI
import HKMahjongEngine

public struct MainMenuView: View {
    @ObservedObject public var coordinator: RoomCoordinator
    @State private var showRulesSheet = false
    @State private var showSettingsSheet = false
    @State private var showBluetoothRoleDialog = false

    public var body: some View {
        ZStack {
            HKTheme.tableBackground

            // Decorative subtle corner gold border
            RoundedRectangle(cornerRadius: 24)
                .stroke(HKTheme.brassGold.opacity(0.25), lineWidth: 1.5)
                .padding(14)
                .ignoresSafeArea()

            HStack(spacing: 28) {
                // Left Hero Branding
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 8) {
                        TileView(kind: .dragon(.red), width: 38)
                        TileView(kind: .dragon(.green), width: 38)
                        TileView(kind: .dragon(.white), width: 38)
                    }

                    Text("港式麻雀")
                        .font(.system(size: 42, weight: .black, design: .serif))
                        .foregroundStyle(
                            LinearGradient(
                                colors: [Color(red: 0.99, green: 0.92, blue: 0.68), HKTheme.brassGold],
                                startPoint: .top,
                                endPoint: .bottom
                            )
                        )
                        .shadow(color: .black.opacity(0.45), radius: 4, y: 2)

                    Text("香港麻雀協會《香港麻雀總例》標準\n三番起糊・十番例牌・100/底半辣上")
                        .font(.subheadline)
                        .foregroundStyle(.white.opacity(0.84))
                        .lineSpacing(4)

                    // Airplane / Crash Recovery Banner for Host
                    if let saved = coordinator.savedHostSession {
                        HStack(spacing: 8) {
                            Button {
                                coordinator.resumeSavedHostSession()
                            } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Label("恢復上次未完成牌局", systemImage: "arrow.clockwise.circle.fill")
                                        .font(.caption.weight(.black))
                                        .foregroundStyle(.black)
                                    Text("\(saved.engineCheckpoint.summaryRoundLabel)・原雀友可自動重連")
                                        .font(.caption2.weight(.semibold))
                                        .foregroundStyle(.black.opacity(0.75))
                                }
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(HKTheme.brassGold, in: RoundedRectangle(cornerRadius: 12))
                            }
                            .buttonStyle(.plain)

                            Button {
                                coordinator.discardSavedHostSession()
                            } label: {
                                Image(systemName: "trash")
                                    .font(.caption.weight(.bold))
                                    .padding(10)
                                    .background(Color.black.opacity(0.35), in: RoundedRectangle(cornerRadius: 10))
                                    .foregroundStyle(.white.opacity(0.8))
                            }
                            .buttonStyle(.plain)
                        }
                    }

                    Spacer()

                    // Player badge + Utility buttons
                    HStack(spacing: 10) {
                        Button {
                            showSettingsSheet = true
                        } label: {
                            Label(coordinator.playerName, systemImage: "person.crop.circle.fill")
                                .font(.subheadline.weight(.semibold))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(.ultraThinMaterial, in: Capsule())
                                .foregroundStyle(.white)
                        }

                        Button {
                            showRulesSheet = true
                        } label: {
                            Label("香港麻雀總例", systemImage: "book.closed.fill")
                                .font(.subheadline.weight(.semibold))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(HKTheme.brassGold.opacity(0.22), in: Capsule())
                                .overlay(Capsule().stroke(HKTheme.brassGold.opacity(0.5), lineWidth: 1))
                                .foregroundStyle(HKTheme.brassGold)
                        }
                    }
                }
                .frame(maxWidth: 310, alignment: .leading)
                .padding(.vertical, 28)

                // Right Mode Cards Grid
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)], spacing: 14) {
                    ModeCard(
                        mode: .offline,
                        accent: Color(red: 0.25, green: 0.78, blue: 0.56)
                    ) {
                        coordinator.enterOfflineLobby()
                    }

                    ModeCard(
                        mode: .bluetoothLAN,
                        accent: Color(red: 0.30, green: 0.68, blue: 0.98)
                    ) {
                        showBluetoothRoleDialog = true
                    }

                    ModeCard(
                        mode: .onlineWebSocket,
                        accent: HKTheme.brassGold
                    ) {
                        coordinator.openOnlineWebSocketLobby()
                    }

                    ModeCard(
                        mode: .gameCenter,
                        accent: Color(red: 0.92, green: 0.44, blue: 0.42)
                    ) {
                        if let vc = TopViewController.current() {
                            coordinator.launchGameCenterMatch(from: vc)
                        } else {
                            coordinator.errorMessage = "無法開啟 Game Center 介面。"
                        }
                    }
                }
                .frame(maxWidth: 460)
            }
            .padding(.horizontal, 36)
        }
        .confirmationDialog("藍牙 / 飛行模式直連對戰", isPresented: $showBluetoothRoleDialog, titleVisibility: .visible) {
            Button("建立牌檯（房主廣播）") {
                coordinator.openBluetoothLobby(asHost: true)
            }
            Button("搜尋並加入附近牌檯") {
                coordinator.openBluetoothLobby(asHost: false)
            }
            Button("取消", role: .cancel) {}
        } message: {
            Text("飛機離線最佳設定：開啟飛行模式後，同時開啟「Wi-Fi」與「藍牙」（免連路由器）並關閉低電量模式，即可自動啟用高速 5GHz 點對點直連，並支援鎖屏斷線自動重連。")
        }
        .sheet(isPresented: $showRulesSheet) {
            RulesReferenceView()
        }
        .sheet(isPresented: $showSettingsSheet) {
            SettingsSheetView(coordinator: coordinator)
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
}

private struct ModeCard: View {
    let mode: MultiplayerMode
    let accent: Color
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Image(systemName: mode.systemImage)
                        .font(.title2.weight(.bold))
                        .foregroundStyle(accent)
                        .frame(width: 40, height: 40)
                        .background(accent.opacity(0.18), in: RoundedRectangle(cornerRadius: 12))
                    Spacer()
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white.opacity(0.45))
                }

                Text(mode.rawValue)
                    .font(.headline.weight(.bold))
                    .foregroundStyle(.white)

                Text(mode.subtitle)
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.74))
                    .multilineTextAlignment(.leading)
                    .lineLimit(2)
            }
            .padding(16)
            .frame(maxWidth: .infinity, minHeight: 132, alignment: .topLeading)
            .background(Color.black.opacity(0.28), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .stroke(accent.opacity(0.45), lineWidth: 1.2)
            )
        }
        .buttonStyle(.plain)
    }
}

private struct SettingsSheetView: View {
    @ObservedObject var coordinator: RoomCoordinator
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("玩家資料") {
                    TextField("玩家暱稱", text: $coordinator.playerName)
                }
                Section("網上房間伺服器 (WebSocket)") {
                    TextField("ws://your-server:8080", text: $coordinator.serverURL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Text("執行隨附的 Node.js 伺服器後，填寫其 ws:// 或 wss:// 網址即可跨網絡開房對戰。")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("設定")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                }
            }
        }
    }
}
