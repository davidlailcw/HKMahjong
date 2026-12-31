# HKMahjong（港式麻雀）專案狀態同步檔

> 最後更新：2026-12-31（基於 `main` 分支 `717a1c2` / PWA v29）
> 規則依據：香港麻雀協會《香港麻雀總例》（三番起糊、十番／十三番封頂、100/底半辣上）

---

## 1. 技術棧與架構

本倉庫為 **多端港式麻雀 Monorepo**，目前開發重心在 **3D 離線 PWA（v29）**，同時保留原生 iOS 與獨立 WebSocket 房間伺服器：

- **Web / iPhone 離線 PWA（`pwa/`，主力迭代）**
  - **框架與渲染**：零建置原生 HTML/CSS/ES6 JS + 內嵌 `Three.js`（`three.vendor.js`）WebGL 真 3D 牌桌渲染（`table_three.js`）+ Service Worker 離線快取（`sw.js`）。
  - **狀態管理**：單檔狀態機（`pwa/index.html` 內的 `app`、`grpNet`、`mp`、`state`）搭配 `localStorage` 持久化（群組與戰績 `hkmahjong.groups.v5`、玩家暱稱 `hkmahjong.playerName.v1`、設定與偏好 `hkmahjong.turnTimeSec` / `popupSpeed` / `showWalls3D`）。
  - **即時連線**：無後端依賴的 MQTT 3.1.1 over WSS（EMQX / HiveMQ / Mosquitto，依 6 碼房間/群組碼前綴自動分流）+ 本地 `BroadcastChannel` 離線測試總線（`net.js`）。
  - **樣式與音效**：`pwa/index.html` 內嵌全實體螢幕滿版橫向 CSS（全出血清晰背景與實體置中主視覺／3D 牌桌、靠邊互動元件動態島安全區避讓、iOS Standalone `100vh` 直向全出血獅子山夕陽引導遮罩、海報式主頁 + 暖象牙毛玻璃番數表／遊戲設定彈窗 + Satin Resin 翡翠紅木牌桌 HUD）+ WebAudio 合成麻雀聲效與觸覺震動（`tactile.js`）。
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
- `pwa/index.html`：PWA 主程式，包含全實體螢幕清晰滿版與實體水平置中、iOS Standalone `100vh` 直向全出血引導遮罩（`#portrait-rotate-guard`）、暖象牙毛玻璃左分頁右內容番數表彈窗（`#modal-rules`）、暖象牙毛玻璃三段式分組雙欄設定彈窗（`#modal-settings`）、港式麻雀規則引擎、AI、連線協調與 3D 牌桌整合（~9,816 行）。
- `pwa/sw.js`：Service Worker（`hkmahjong-pwa-v29`），對 HTML/JS 採 Network-first 並預快取靜態資源（含 `home-bg.webp`）以支援離線。
- `pwa/manifest.webmanifest`：PWA 橫向全螢幕安裝清單與圖示設定。
- `pwa/sandbox3d.html`：Three.js 3D 牌桌獨立測試沙盒（已引入 `tiles.js`），用於快速驗證鏡頭、材質、牌牆與碰撞排版。
- `pwa/assets/home-bg.webp`：主頁及直屏引導遮罩共用之獅子山夕陽全景背景圖（1344×756 WebP）。
- `pwa/assets/table_three.js`：Three.js 真 3D 牌桌渲染器（v28），採全實體視口水平置中透視投影，同時保留 `setSafeAreaInsets()` 驅動底部 Home Indicator 手牌安全抬升、加寬深胡桃木外桌板、非對稱 `#seat-box-0..3` 與 `.left-tool-dock` 安全邊界及直屏安全暫停／橫向無縫恢復；維持溫潤低曝光暖象牙／翠玉圓角單體牌模、立體拉絲金屬中央風圈底座、翡翠聚光桌布與 `tiles.js` 深墨加權光柵化貼圖。
- `pwa/assets/three.vendor.js`：離線內嵌版 Three.js 核心函式庫（免外部 CDN）。
- `pwa/assets/table3d.js`：牌山開門位置、順時針頭牌／逆時針尾牌消耗與實體牌牆中繼資料計算。
- `pwa/assets/tiles.js`：42 種標準港式麻雀牌的向量 SVG 繪製模組（統一供主頁「中・發・白」與頭像、番數表、結算 2D UI 與 3D 牌桌貼圖共用）。
- `pwa/assets/fantable.js`：《香港麻雀總例》完整番種範例資料與番數說明表。
- `pwa/assets/groups.js`：純真人麻雀群組、累積排行榜、歷史對局與多裝置同步的 `localStorage` 資料層。
- `pwa/assets/net.js`：零依賴 MQTT over WSS（含發送失敗重佇列重連容錯）、玩家暱稱本機持久化（`hkmahjong.playerName.v1`）與 `BroadcastChannel` 即時傳輸層。
- `pwa/assets/tactile.js`：WebAudio 動態麻雀落牌音效、iOS 觸覺回饋與標準橫向手勢座標輔助（v25 已移除直屏 90° 座標換算分支）。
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
- **`app` & `HKViewportSafeArea`**：`app = { screen: 'home'|'group'|'room'|'game', currentGroupId, hubTab, selectedSeatMemberIds[4] }`；`HKViewportSafeArea = { side: 'left'|'right'|'both'|'portrait', hasNotch, top, right, bottom, left, rawTop/Right/Bottom/Left }`（同步至 `html[data-notch-side]`、`html[data-has-notch]` 與 `table3dInstance.setSafeAreaInsets()`）。
- **`state`（對局狀態機）**：
  - `config`：`{ useFlowers, allowDealerStreak, totalWindRounds, showHints, minFan, maxFan, popupSpeed, turnTimeSec }`
  - 牌局進度：`roundNumber`, `completedWindHands`, `dealerSeat`, `dice[3]`, `wall[]`, `wallMeta`, `seats[4]`, `phase`, `activeSeat`, `lastDrawSource`
  - 鳴牌與特例：`pendingDiscard`, `pendingRob`, `pendingFlowerDecision`, `justCalledMeld`, `consecutiveKongDraws`, `activeKongSeat`, `lastDiscardSeat/Tile`
  - 互動與計時：`selectedTileId`, `unrevealedTileId`, `slotInTileId`, `handGapAfterIds`, `turnDeadlineMs`, `turnTimerTotalMs`, `turnTimerKind ('discard'|'claim'|'rob')`, `claimTimer`, `guestTurnTimer`, `resultModalTimer`, `roundResult`
- **`grpNet` & `mp`（連線狀態）**：群組同步頻道（`syncCode`, `liveRooms: Map`）與房間對戰狀態（`mode: 'offline'|'host'|'guest'`, `roomCode`, `mySeat`, `roomSeats[4]`, `seq`, `lastSyncSeq`, `pendingActionLock`, `syncRetryTimer`）。
- **`localStorage` Schema**：`hkmahjong.groups.v5`（純真人成員陣列、累積籌碼、對局紀錄與同步碼）、`hkmahjong.playerName.v1`（玩家暱稱，上限 12 字）、`hkmahjong.turnTimeSec` / `hkmahjong.popupSpeed` / `hkmahjong.showWalls3D`（即時同步之設定偏好）。

### Swift 引擎與 WebSocket 伺服器型別
- **Engine**：`TileKind` / `Tile`、`Meld`、`RuleConfig`、`FanType` / `ScoreResult`、`PlayerViewState`、`LegalActions`、`RoundResult`。
- **Server (`Server/src/server.ts`)**：`Room { code, hostPeerId, isPublic, ruleSummary, peers }`、`ConnectedPeer`、`ClientPacket`。

---

## 4. 現有功能與 UI 佈局

### 已完成功能
- **暖象牙毛玻璃遊戲設定彈窗（v29）**：重構 `#modal-settings` 為與 `#modal-rules` 一致的暖象牙毛玻璃＋三段式分組雙欄橫屏風格（作用域嚴格限定於 `#modal-settings`），100% 保留既有 6 項設定 ID、選項數值、`state.config` 與 `localStorage` 持久化及牌桌內「保存對局／中途結束算分確認」條件區塊；套用對稱安全區避讓達成 v28 實體水平置中、統一等寬雙層細暖金框原生 `<select>`、純 CSS `:checked` 同步之翡翠圓角勾選框與「開啟／關閉」狀態字、共用 `closeSettingsModal()` 關閉流程（完成／繼續遊戲、`✕` 鈕、遮罩點擊）、符合真實即時生效行為之底部固定提示列（聯機客席自動顯示桌主控制說明），於 375–430px 標準橫屏手機一屏完整呈現免捲動。
- **橫向全實體螢幕清晰滿版＋實體置中＋iOS Standalone 直向 `100vh` 修復（v28）**：全橫向背景與 3D 牌桌清晰全出血延伸至實體邊緣；`.home-poster-stack`、`table_three.js`（取消 `camera.setViewOffset`）與置中浮層依實體視口寬度水平置中，靠邊互動元件與手牌底部維持動態島／Home Indicator 安全避讓；於 Standalone 模式改用 `100vh` 根本解決 WebKit Bug 254868 造成 iPhone 直向底部 59–62pt 背景斷層黑邊。
- **暖象牙毛玻璃規則與番數表彈窗（v27）**：重構 `#modal-rules` 為暖象牙毛玻璃「左分頁右內容」雙欄佈局，保留 100% 既有 `fantable.js` 內容與 `tiles.js` SVG 牌面，新增範例牌型純前端番數篩選膠囊、底部固定設定提示列、容器自適應單排不爆版例牌與點擊遮罩關閉。
- **直屏全出血「請將手機橫放」引導遮罩（v25–v28）**：直向視口顯示全出血獅子山夕陽柔焦引導遮罩（`#portrait-rotate-guard`），節能暫停 WebGL／主頁動畫並保留對局與 MQTT 連線，轉回橫向自動無縫恢復。
- **極簡海報式主頁（v23–v28）**：滿版獅子山夕陽全景背景、GPU 暖橘金呼吸泛光與淡斜光束、「中・發・白」微弧立體牌與祥雲、雙層立體金象牙標題「香港清章麻雀」、左上毛玻璃玩家資料膠囊與「教學／開局／設置」浮動按鈕。
- **完整港式麻雀規則與 3D 牌桌互動（v22–v29）**：144/136 張、起糊/封頂、自摸/出銃/搶槓/槓上自摸/花糊/包牌/過水、暖象牙／翠玉圓角單體麻雀牌、拉絲金屬風圈底座、自動理牌、弧線插牌、同牌高亮與思考倒數。
- **多人與群組系統**：過渡期「開局」大廳完整保留單機 AI、真人麻雀群組與累積排行榜、6 碼房號連線開檯、AI 自動補位與跨局輪莊同步。
- **離線與跨端**：PWA 離線安裝即玩；iOS 原生版支援藍牙/區域網、Game Center 與自建 WS 伺服器。

### PWA 畫面區塊結構（`pwa/index.html`）
1. **`#screen-home`**：全實體螢幕清晰滿版極簡橫屏主頁（單層清晰 `home-bg.webp`＋夕陽泛光層＋左上動態島避讓玩家膠囊＋物理中心對齊標題與「教學／開局／設置」浮動列）。
2. **`#screen-group`**：群組中樞（全螢幕清晰滿版底色＋安全區內距＋排行榜 / 成員 / 歷史戰績分頁 + 線上開檯列表）。
3. **`#screen-room`**：4 人房間大廳（全螢幕清晰滿版底色＋安全區內距＋座位、準備狀態、AI 補位與倒數）。
4. **`#screen-game`（真 3D 牌桌）**：全螢幕清晰滿版 `#webgl-table-root`（物理置中 3D 牌桌）、`.hud-tl-wrap`、`#seat-box-{0..3}`、`.left-tool-dock`、`#calli-action-wrap`。
5. **全域覆蓋與彈窗**：`#portrait-rotate-guard`（直向全出血旋轉引導遮罩，`z-index: 9999`）；`#modal-rules`（暖象牙毛玻璃番數表彈窗）；`#modal-settings`（暖象牙毛玻璃分組雙欄遊戲設定彈窗）；`#modal-play-lobby`、`#modal-profile`、`#modal-result`、`#modal-create-group`、`#modal-join-room`、`#modal-open-table`。

---

## 5. 最近改動與待辦／已知問題

### 最近 5 次重要變更
1. **`717a1c2`（v29）**：重構 `#modal-settings` 為暖象牙毛玻璃＋三段式分組雙欄橫屏風格（對齊 `#modal-rules` 與 v28 實體水平置中＋安全區避讓），零改動 6 項設定 ID／選項值／`state.config`／`localStorage` 邏輯；新增等寬雙金框原生 `<select>`、純 CSS 同步翡翠勾選框與「開啟／關閉」狀態字、共用關閉／遮罩流程、暖象牙牌桌內保存／中途算分確認卡與符合真實即時生效行為之底部提示列（`sw.js` 升版 `v29`）。
2. **`d76b47a`（docs）**：同步 `PROJECT_SYNC.md` 至 PWA v28。
3. **`04541ed`（v28）**：全面改為橫向全實體螢幕清晰滿版並實體水平置中，移除 Extend Blur／`.screen-notch-veil` 與 `camera.setViewOffset`，並於 Standalone 模式改用 `100vh` 修復 iPhone 直向底部 59–62pt 背景斷層黑邊（`sw.js` 升版 `v28`）。
4. **`a803977`（docs）**：同步 `PROJECT_SYNC.md` 至 PWA v27。
5. **`febebb9`（v27）**：將 `#modal-rules` 規則與番數表彈窗重構為暖象牙毛玻璃＋翡翠玉綠「左分頁右內容」雙欄風格，新增番數快速篩選膠囊與單排自適應例牌（`sw.js` 升版 `v27`）。

### 待辦與已知注意事項
- **下一批次介面重構**：目前「開局」入口採用過渡期毛玻璃大廳（`#modal-play-lobby`），待下一批次重做完整開局大廳與玩家資料彈窗（`#modal-profile`）以全面統一暖象牙毛玻璃風格。
- **單檔體積**：`pwa/index.html` 目前約 9,816 行（集結 HTML/CSS/引擎/連線），後續可評估拆出獨立 CSS 與引擎 JS 模組以利維護。
- **左側工具列預留項**：`.left-tool-dock` 內的 `.dock-expand-arrow` 仍為預留擴展位，尚未綁定額外快捷功能。
- **PWA 與原生 iOS 進度差異**：近期 v14–v29 視覺與群組同步迭代皆集中於 `pwa/`，iOS 原生 SwiftUI 介面仍維持前期架構。
