# HKMahjong（港式麻雀）專案狀態同步檔

> 最後更新：2026-12-30（基於 `main` 分支 `931268f` / PWA v22）
> 規則依據：香港麻雀協會《香港麻雀總例》（三番起糊、十番／十三番封頂、100/底半辣上）

---

## 1. 技術棧與架構

本倉庫為 **多端港式麻雀 Monorepo**，目前開發重心在 **3D 離線 PWA（v22）**，同時保留原生 iOS 與獨立 WebSocket 房間伺服器：

- **Web / iPhone 離線 PWA（`pwa/`，主力迭代）**
  - **框架與渲染**：零建置原生 HTML/CSS/ES6 JS + 內嵌 `Three.js`（`three.vendor.js`）WebGL 真 3D 牌桌渲染（`table_three.js`）+ Service Worker 離線快取（`sw.js`）。
  - **狀態管理**：單檔狀態機（`pwa/index.html` 內的 `app`、`grpNet`、`mp`、`state`）搭配 `localStorage` 持久化（群組與戰績 `hkmahjong.groups.v5`、設定與偏好）。
  - **即時連線**：無後端依賴的 MQTT 3.1.1 over WSS（EMQX / HiveMQ / Mosquitto，依 6 碼房間/群組碼前綴自動分流）+ 本地 `BroadcastChannel` 離線測試總線（`net.js`）。
  - **樣式與音效**：`pwa/index.html` 內嵌響應式橫向 CSS（Satin Resin 翡翠紅木牌桌 HUD）+ WebAudio 合成麻雀聲效與觸覺震動（`tactile.js`）。
  - **部署**：GitHub Actions（`.github/workflows/deploy-pwa.yml`）在 `pwa/**` 推送至 `main` 時自動部署至 GitHub Pages。
- **原生 iOS App & 引擎（`HKMahjongApp/` + `Packages/HKMahjongEngine/`）**
  - **框架**：Swift 5.9 / SwiftUI（iOS 17+），核心邏輯抽離為純 Swift Package（`HKMahjongEngine`）附 XCTest。
  - **狀態與連線**：`RoomCoordinator`（`ObservableObject`）統一封裝單機 AI、`MultipeerConnectivity`（藍牙/區域網）、`GameKit` 與 `WebSocketTransport`。
  - **建置**：XcodeGen（`project.yml`）+ GitHub Actions（`.github/workflows/build-ios-ipa.yml`）產出未簽章 `.ipa` 供 Sideload。
- **WebSocket 伺服器（`Server/`）**
  - **框架**：Node.js + TypeScript 5.7 + `ws` 8.18（ESM），提供 6 碼房間碼大廳、公開房列表與點對點中繼（`/health` 健康檢查）。

---

## 2. 完整檔案樹與職責

### 根目錄與 CI 設定
- `README.md`：專案簡介、《香港麻雀總例》規則摘要與 iOS/Server 啟動指南。
- `PROJECT_SYNC.md`：本專案精簡狀態同步檔（同步至 Google Drive `ProjectSync/PROJECT_SYNC.md`）。
- `AGENTS.md`：開發代理永久規範，強制於每次功能／UI／Bug 修改後同步更新 `PROJECT_SYNC.md` 至 Google Drive。
- `SIDELOAD_GUIDE.md`：iOS `.ipa` 透過 Sideloadly / AltStore 安裝說明。
- `project.yml`：XcodeGen 專案定義檔（iOS 17、`com.hkmahjong.ios`、連結 `HKMahjongEngine`）。
- `.github/workflows/deploy-pwa.yml`：自動將 `pwa/` 發布至 GitHub Pages 的 CI 工作流。
- `.github/workflows/build-ios-ipa.yml`：在 macOS runner 執行引擎測試並打包未簽章 iOS `.ipa`。

### PWA 前端（`pwa/`，目前主開發區）
- `pwa/index.html`：PWA 主程式，包含所有頁面 DOM/CSS、港式麻雀規則引擎、AI、連線協調與 3D 牌桌整合（~7,359 行）。
- `pwa/sw.js`：Service Worker（`hkmahjong-pwa-v22`），對 HTML/JS 採 Network-first 並快取所有靜態資源以支援離線。
- `pwa/manifest.webmanifest`：PWA 橫向全螢幕安裝清單與圖示設定。
- `pwa/sandbox3d.html`：Three.js 3D 牌桌獨立測試沙盒（已引入 `tiles.js`），用於快速驗證鏡頭、材質、牌牆與碰撞排版。
- `pwa/assets/table_three.js`：Three.js 真 3D 牌桌渲染器（v22），溫潤低曝光暖象牙／翠玉圓角單體牌模（`MeshStandardMaterial`＋離線柔光 `envMap`＋`ACESFilmicToneMapping` `0.86`＋局部 Z 軸 `70/30` 著色分層＋柔和倒角 AO 與左右立牌微間距＋按需 `PCFShadowMap` 柔影）、立體內嵌拉絲金屬中央風圈底座、翡翠聚光桌布與低反光深胡桃紅木邊框、統一由 `tiles.js` 高解析度深墨實心加權光柵化 42 張牌面（強化索子／筒子遠景辨識度）、動態 3D 安全邊界 `#seat-box-0` 定位與 3D 鳴牌／同牌高亮。
- `pwa/assets/three.vendor.js`：離線內嵌版 Three.js 核心函式庫（免外部 CDN）。
- `pwa/assets/table3d.js`：牌山開門位置、順時針頭牌／逆時針尾牌消耗與實體牌牆中繼資料計算。
- `pwa/assets/tiles.js`：42 種標準港式麻雀牌的向量 SVG 繪製模組（統一供番數表、結算 2D UI 與 3D 牌桌貼圖共用）。
- `pwa/assets/fantable.js`：《香港麻雀總例》完整番種範例資料與番數說明表。
- `pwa/assets/groups.js`：純真人麻雀群組、累積排行榜、歷史對局與多裝置同步的 `localStorage` 資料層。
- `pwa/assets/net.js`：零依賴 MQTT over WSS（含發送失敗重佇列重連容錯）與 `BroadcastChannel` 即時房間/群組同步傳輸層。
- `pwa/assets/tactile.js`：WebAudio 動態麻雀落牌音效、iOS 觸覺回饋與橫向手勢座標計算。
- `pwa/assets/tiles_sprite.webp`：麻雀牌精靈圖資源。
- `pwa/icons/icon-{180,192,512}.png`：PWA 與 iOS 主畫面圖示。

### 原生 iOS App 與 Swift 引擎
- `HKMahjongApp/HKMahjongApp.swift`：SwiftUI App 進入點。
- `HKMahjongApp/Info.plist` & `HKMahjong.entitlements`：藍牙、區域網 Bonjour（`_hkmj-p2p`）、橫向鎖定與 Game Center 權限。
- `HKMahjongApp/Networking/RoomCoordinator.swift`：管理畫面切換、房主權威引擎同步與斷線重連的核心協調器。
- `HKMahjongApp/Networking/GameProtocol.swift`：連線模式、封包 `NetworkEnvelope`、`RoomSnapshot` 與 `MatchCheckpointStore` 協定定義。
- `HKMahjongApp/Networking/{Multipeer,GameKit,WebSocket}Transport.swift`：藍牙/區域網、Game Center 與 WebSocket 三種傳輸實作。
- `HKMahjongApp/Views/{MainMenu,Lobby,GameTable,RoundResult,RulesReference,Tile}View.swift` & `Theme.swift`：iOS 端主選單、大廳、翡翠牌桌、結算、總例參考與手繪牌面視圖。
- `Packages/HKMahjongEngine/Package.swift`：Swift Package 定義檔。
- `Packages/HKMahjongEngine/Sources/HKMahjongEngine/Models/{Tile,Meld,Fan}.swift`：牌種、副露、規則設定、番種與 100/底半辣上分數表模型。
- `Packages/HKMahjongEngine/Sources/HKMahjongEngine/Engine/{GameEngine,PlayerViewState}.swift`：完整港式麻雀狀態機、包牌/搶槓/過水規則與玩家脫敏視角狀態。
- `Packages/HKMahjongEngine/Sources/HKMahjongEngine/Scoring/ScoringEngine.swift`：手牌拆解、完全複合番種計算與最高番擇優引擎。
- `Packages/HKMahjongEngine/Sources/HKMahjongEngine/AI/MahjongAI.swift`：iOS 端單機／補位 AI 決策模組。
- `Packages/HKMahjongEngine/Tests/HKMahjongEngineTests/HKMahjongEngineTests.swift`：規則與計分 XCTest 單元測試。

### WebSocket 房間伺服器（`Server/`）
- `Server/package.json` & `Server/tsconfig.json`：Node ESM 與 TypeScript 編譯設定。
- `Server/src/server.ts`：HTTP `/health` 與 WebSocket 房間建立、加入、公開房查詢與封包中繼伺服器。
- `Server/src/server.test.ts`：WebSocket 房間與中繼功能的整合測試。

---

## 3. 核心資料結構與狀態

### PWA 核心狀態（`pwa/index.html`、`groups.js`、`net.js`）
- **`app`**：`{ screen: 'home'|'group'|'room'|'game', currentGroupId, hubTab: 'leaderboard'|'members'|'history', selectedSeatMemberIds[4] }`
- **`state`（對局狀態機）**：
  - `config`：`{ useFlowers, allowDealerStreak, totalWindRounds, showHints, minFan, maxFan, popupSpeed, turnTimeSec }`
  - 牌局進度：`roundNumber`, `completedWindHands`, `dealerSeat`, `dice[3]`, `wall[]`, `wallMeta`, `seats[4]`, `phase`, `activeSeat`, `lastDrawSource`
  - 鳴牌與特例：`pendingDiscard`, `pendingRob`, `pendingFlowerDecision`, `justCalledMeld`, `consecutiveKongDraws`, `activeKongSeat`, `lastDiscardSeat/Tile`
  - 互動與計時：`selectedTileId`, `unrevealedTileId`, `slotInTileId`, `handGapAfterIds`, `turnDeadlineMs`, `turnTimerTotalMs`, `turnTimerKind ('discard'|'claim'|'rob')`, `claimTimer`, `guestTurnTimer`, `resultModalTimer`, `roundResult`
- **`grpNet` & `mp`（連線狀態）**：群組同步頻道（`syncCode`, `liveRooms: Map`）與房間對戰狀態（`mode: 'offline'|'host'|'guest'`, `roomCode`, `mySeat`, `roomSeats[4]`, `seq`, `lastSyncSeq`, `pendingActionLock`, `syncRetryTimer`）。
- **`localStorage` Schema（`hkmahjong.groups.v5`）**：群組物件含純真人成員陣列（AI 凳腳不入榜）、累積籌碼（起始 0、零和結算）、對局紀錄與同步碼。

### Swift 引擎與 WebSocket 伺服器型別
- **Engine**：`TileKind` / `Tile`、`Meld`、`RuleConfig`、`FanType` / `ScoreResult`、`PlayerViewState`（僅暴露己方手牌與各家公開副露/棄牌/花牌）、`LegalActions`、`RoundResult`。
- **Server (`Server/src/server.ts`)**：`Room { code, hostPeerId, isPublic, ruleSummary, peers }`、`ConnectedPeer`、`ClientPacket { type, roomCode, peerId, displayName, isPublic, targetPeerId, payloadBase64, ruleSummary }`。

---

## 4. 現有功能與 UI 佈局

### 已完成功能
- **完整港式麻雀規則**：144 張有花／136 張無花、起糊/封頂設定、自摸/出銃/搶槓/槓上自摸/花糊/包牌/過水、自動摸牌與 3D 牌牆頭尾飛牌動畫。
- **3D 牌桌互動（v22）**：溫潤低曝光暖象牙／翠玉圓角單體微緞面麻雀牌（`exposure: 0.86`、強化柔和倒角 AO 與左右對家立牌微間距 `1.020`、`PCFShadowMap` 柔和接觸陰影）、立體內嵌拉絲金屬中央風圈底座（斜坡倒角＋內凹暖色發光條＋桌布壓痕 AO）、頭頂暖調柔光與翡翠聚光暈影桌布、低反光縱向紋理深胡桃紅木邊框、全 42 張 3D 牌面統一由 `tiles.js` 深墨加權光柵化（索子淡玉綠實心內襯與筒子線粗補強、rAF 防抖）、`#seat-box-0` 依 3D 手牌與花牌／副露安全邊界動態貼靠避讓 0–8 張花牌、防碰撞副露與手牌動態排版、四家花牌獨立置於副露上方、單機／房主／客端一致的自動理牌與弧線插牌、選牌同牌青色高亮、鳴牌金光與書法橫幅、右側思考倒數與 Host 端防死鎖逾時保護。
- **多人與群組系統**：首頁單機 AI 快開、真人麻雀群組與累積排行榜、6 碼房號連線開檯、人數不足自動 AI 補位與開局倒數、跨局輪莊與重連 `syncReq` 狀態補發。
- **離線與跨端**：PWA 離線安裝即玩；iOS 原生版支援藍牙/區域網、Game Center 與自建 WS 伺服器。

### PWA 畫面區塊結構（`pwa/index.html`）
1. **`#screen-home`**：主頁 Hero 麻雀展示、單機 AI 入口、群組列表與加入/建立入口。
2. **`#screen-group`**：群組中樞（排行榜 / 成員 / 歷史戰績分頁 + 線上開檯列表）。
3. **`#screen-room`**：4 人房間大廳（座位、準備狀態、AI 補位與倒數）。
4. **`#screen-game`（真 3D 牌桌）**：
   - `#webgl-table-root`：全螢幕 Three.js 3D 牌桌畫布。
   - `.hud-tl-wrap`：左上精簡圈局/餘牌資訊卡 + 收合式工具選單（3D 牌牆、音效、番數表、牌局設定、保存對局）；右上角保持淨空。
   - `#seat-box-{0..3}`：依 3D 牌桌比例縮放的四家半透明玩家資訊卡（`#seat-box-0` 動態貼靠自家最左牌上方並自動避讓花牌／副露／工具列）。
   - `.left-tool-dock`：左側快捷開關（「理」自動理牌、「亮」同牌高亮、預留擴展箭頭）。
   - `#calli-action-wrap`：底部偏右書法風格鳴牌動作列（上/碰/槓/糊/過）＋ 右側圓形思考倒數計時器。
5. **全域彈窗**：`#modal-result`（結算明細）、`#modal-create-group`、`#modal-join-room`、`#modal-open-table`（雙頁開檯設定）、`#modal-rules`（番數表）、`#modal-settings`。

---

## 5. 最近改動與待辦／已知問題

### 最近 5 次重要變更
1. **`931268f`（v22）**：3D 牌桌質感全面升級與最終光影收尾——重製立體內嵌拉絲金屬中央風圈底座、翡翠聚光桌布與低反光深胡桃紅木邊框；麻雀牌改為溫潤低曝光暖象牙／翠玉圓角單體微緞面模型（`exposure: 0.86`、強化柔和倒角 AO 與左右立牌微間距 `1.020`、單牌 Draw Call 減少逾 75%、按需 `PCFShadowMap` 柔影）；全 42 張 3D 牌面統一由 `tiles.js` 深墨加權光柵化（2–9 索淡玉綠實心內襯 `×1.42`、筒子 `×1.36`、rAF 防抖）；`#seat-box-0` 依 3D 手牌與 0–8 花牌安全邊界動態避讓（`sw.js` 升版 `v22`）。
2. **`4b63244`（docs）**：同步 `PROJECT_SYNC.md` 至 PWA v19。
3. **`fb712f3`（v19）**：3D 牌背深翡翠描邊貼圖＋立牌/牌牆微間隙與雙層分縫；修復 Guest 自動理牌與手切弧線插牌；補齊 Host `pass` 指令、Guest `eligible`/倒數同步、跨局狀態清理、Host 端防死鎖逾時保護與 `net.js` 發送失敗重試（`sw.js` 升版 `v19`）。
4. **`a442141`（v18）**：動態防碰撞副露與手牌排版、棄牌河第 3 排與牌牆間距修正、更明亮的象牙白牌面與自然 3D 緞面斜角。
5. **`0bc08ea`（v17）**：新增手牌內同牌高亮、自動摸牌與 3D 牌牆頭尾飛牌動畫、右側思考倒數與超時自動執行、四家花牌分離列於副露上方。

### 待辦與已知注意事項
- **單檔體積**：`pwa/index.html` 目前已達 ~7,359 行（集結 HTML/CSS/引擎/連線），後續可評估拆出獨立 CSS 與引擎 JS 模組以利維護。
- **左側工具列預留項**：`.left-tool-dock` 內的 `.dock-expand-arrow` 目前標記為「更多快捷開關（預留）」，尚未綁定額外快捷功能。
- **PWA 與原生 iOS 進度差異**：近期 v14–v22 3D 牌桌與群組同步迭代皆集中於 `pwa/`，iOS 原生 SwiftUI 介面與引擎仍維持前期架構，尚未同步 PWA 新增的群組/3D 視覺特性。
- **連線依賴**：PWA 線上對戰預設使用公開 MQTT Broker（EMQX/HiveMQ/Mosquitto），極端網路環境可能受限；若有穩定自託管需求可整合 `Server/`。
