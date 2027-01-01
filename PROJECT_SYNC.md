# HKMahjong（港式麻雀）專案狀態同步檔

> 最後更新：2027-01-01（基於 `main` 分支 `d1409f6` / PWA v33）
> 規則依據：香港麻雀協會《香港麻雀總例》（三番起糊、十番／十三番封頂、100/底半辣上）

---

## 1. 技術棧與架構

本倉庫為 **多端港式麻雀 Monorepo**，目前開發重心在 **3D 離線 PWA（v33）**，同時保留原生 iOS 與獨立 WebSocket 房間伺服器：

- **Web / iPhone 離線 PWA（`pwa/`，主力迭代）**
  - **框架與渲染**：零建置原生 HTML/CSS/ES6 JS + 內嵌 `Three.js`（`three.vendor.js`）WebGL 真 3D 牌桌渲染（`table_three.js`）+ Service Worker 離線快取（`sw.js`）。
  - **狀態管理**：單檔狀態機（`pwa/index.html` 內的 `app`、`grpNet`、`mp`、`state`）搭配 `localStorage` 持久化（群組與戰績 `hkmahjong.groups.v5`、玩家暱稱 `hkmahjong.playerName.v1`、頭像 `hkmahjong.playerAvatar.v1`、本機最高番 `hkmahjong.playerBestFan.v1`、裝置識別碼 `hkmahjong.clientId.v1`、設定與偏好 `hkmahjong.turnTimeSec` / `popupSpeed` / `showWalls3D`）。
  - **即時連線**：無後端依賴的 MQTT 3.1.1 over WSS（EMQX / HiveMQ / Mosquitto，依 6 碼房間/群組碼前綴自動分流）+ 本地 `BroadcastChannel` 離線測試總線（`net.js`）。
  - **樣式與音效**：`pwa/index.html` 內嵌全實體螢幕滿版橫向 CSS（全出血清晰背景與實體置中主視覺／3D 牌桌、靠邊互動元件動態島安全區避讓、iOS Standalone `100vh` 直向全出血獅子山夕陽引導遮罩、海報式三欄對稱主頁 + 全屏獅子山左右分欄開局大廳與群組中樞 + 暖象牙毛玻璃系列彈窗〔番數表／遊戲設定／單機與開桌設定／建立群組／加入群組／玩家資料〕+ Satin Resin 翡翠紅木牌桌 HUD）+ WebAudio 合成麻雀聲效與觸覺震動（`tactile.js`）。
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
- `pwa/index.html`：PWA 主程式，包含全實體螢幕清晰滿版與實體水平置中、直向引導遮罩（`#portrait-rotate-guard`）、三欄對稱海報式主頁（`#screen-home`）、全屏獅子山左右分欄開局大廳（`#modal-play-lobby`）與群組中樞（`#screen-group`）、暖象牙毛玻璃系列彈窗（`#modal-rules`、`#modal-settings`、`#modal-open-table`、`#modal-create-group`、`#modal-join-room`、`#modal-profile`）、港式麻雀規則引擎、AI、連線協調與 3D 牌桌整合（~13,199 行）。
- `pwa/sw.js`：Service Worker（`hkmahjong-pwa-v33`），對 HTML/JS 採 Network-first 並預快取靜態資源（含 `home-bg.webp`）以支援離線。
- `pwa/manifest.webmanifest`：PWA 橫向全螢幕安裝清單與圖示設定。
- `pwa/sandbox3d.html`：Three.js 3D 牌桌獨立測試沙盒（已引入 `tiles.js`），用於快速驗證鏡頭、材質、牌牆與碰撞排版。
- `pwa/assets/home-bg.webp`：主頁、開局大廳、群組中樞及直屏引導遮罩共用之獅子山夕陽全景背景圖（1344×756 WebP）。
- `pwa/assets/table_three.js`：Three.js 真 3D 牌桌渲染器（v28），採全實體視口水平置中透視投影，同時保留 `setSafeAreaInsets()` 驅動底部 Home Indicator 手牌安全抬升、加寬深胡桃木外桌板、非對稱 `#seat-box-0..3` 與 `.left-tool-dock` 安全邊界及直屏安全暫停／橫向無縫恢復；維持溫潤低曝光暖象牙／翠玉圓角單體牌模、立體拉絲金屬中央風圈底座、翡翠聚光桌布與 `tiles.js` 深墨加權光柵化貼圖。
- `pwa/assets/three.vendor.js`：離線內嵌版 Three.js 核心函式庫（免外部 CDN）。
- `pwa/assets/table3d.js`：牌山開門位置、順時針頭牌／逆時針尾牌消耗與實體牌牆中繼資料計算。
- `pwa/assets/tiles.js`：42 種標準港式麻雀牌的向量 SVG 繪製模組（統一供主頁「中・發・白」與右下玩家資訊卡頭像、開局大廳「八萬」與玩家頭像、玩家資料 5 款頭像快選、建立群組／開桌「紅中」微章、番數表、結算 2D UI 與 3D 牌桌貼圖共用）。
- `pwa/assets/fantable.js`：《香港麻雀總例》完整番種範例資料與番數說明表。
- `pwa/assets/groups.js`：純真人麻雀群組、累積排行榜、歷史對局與多裝置同步的 `localStorage` 資料層。
- `pwa/assets/net.js`：零依賴 MQTT over WSS（含發送失敗重佇列重連容錯）、玩家暱稱（`hkmahjong.playerName.v1`）與裝置 ID（`hkmahjong.clientId.v1`）本機持久化與 `BroadcastChannel` 即時傳輸層。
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
- **`localStorage` Schema**：`hkmahjong.groups.v5`（純真人成員陣列、累積籌碼、對局紀錄與同步碼）、`hkmahjong.clientId.v1`（本機永久裝置 ID，於玩家資料衍生穩定 6 碼數字顯示）、`hkmahjong.playerName.v1`（玩家暱稱，上限 12 字）、`hkmahjong.playerAvatar.v1`（5 款內建麻將頭像代號 `31|32|33|9|27`，預設 `31` 紅中）、`hkmahjong.playerBestFan.v1`（本機最高番紀錄 `{ fan, isLimit }`）、`hkmahjong.turnTimeSec` / `hkmahjong.popupSpeed` / `hkmahjong.showWalls3D`（即時同步之設定偏好）。

### Swift 引擎與 WebSocket 伺服器型別
- **Engine**：`TileKind` / `Tile`、`Meld`、`RuleConfig`、`FanType` / `ScoreResult`、`PlayerViewState`、`LegalActions`、`RoundResult`。
- **Server (`Server/src/server.ts`)**：`Room { code, hostPeerId, isPublic, ruleSummary, peers }`、`ConnectedPeer`、`ClientPacket`。

---

## 4. 現有功能與 UI 佈局

### 已完成功能
- **主頁中下方等高三欄對稱操作列與玩家資訊卡（v33）**：移除 `#screen-home` 左上角獨立浮動玩家膠囊以淨空獅子山夕陽頂部（完整保留 `#modal-play-lobby` 右上角玩家膠囊）；將底部重構為實體水平置中、左右等寬、三欄等高 CSS Grid（左欄「教學／設置」雙暖象牙膠囊上下堆疊、中欄加高版四內角回紋翡翠「開局」主鈕正對上方標題中心、右欄同高暖象牙毛玻璃「玩家資訊卡」整合古銅金雙環麻將頭像、單行截斷暱稱與由 `computeLocalCareerStats()` 即時計算的本機生涯累計點數「分數：XXX 點」），並微調主視覺與操作列垂直重心與安全區避讓。
- **暖象牙毛玻璃雙欄玩家資料彈窗與頭像／戰績系統（v32）**：重構 `#modal-profile` 為橫屏雙欄暖象牙毛玻璃風格（v28 實體水平置中與動態島安全區避讓，844×390 一屏無捲軸）：左欄整合雙金環大頭像預覽、「✎ 更換頭像」高亮提示、12 字暱稱輸入、由 `clientId` 衍生之 6 碼玩家 ID 一鍵複製、5 款 `tiles.js` 麻將牌頭像快選（中／發／白／一筒／東）與翡翠「儲存修改」按鈕（持久化至 `hkmahjong.playerAvatar.v1` 並即時同步主頁玩家卡與開局大廳膠囊）；右欄整合「帳號同步 (雲端備份)」預留卡（`window.HKProfileAuth.bindGoogle` 掛載點）與「生涯戰績」5 格真實本機統計。
- **暖象牙毛玻璃設定／群組彈窗與全屏獅子山群組中樞（v31）**：重構 `#modal-open-table`、`#modal-create-group`、`#modal-join-room` 與 `#screen-group` 為統一暖象牙毛玻璃與全屏獅子山雙欄風格，100% 保留既有 DOM ID 與 `localStorage` 邏輯。
- **全屏獅子山左右分欄開局大廳（v30）**：重構 `#modal-play-lobby`，透出清晰 `#screen-home` 獅子山夕陽全景，頂部安全區避讓＋主體雙欄實體置中（翡翠雙金框「單機打 AI」主卡與右欄暖象牙「我的麻將群組」清單）。
- **暖象牙毛玻璃番數表與遊戲設定彈窗（v27 / v29）**：`#modal-rules` 雙欄毛玻璃番數表（含番數篩選膠囊與單排自適應例牌）與 `#modal-settings` 三段式分組雙欄設定彈窗。
- **橫向全實體螢幕清晰滿版＋實體置中＋直屏引導遮罩（v25–v28）**：全橫向背景與 3D 牌桌清晰全出血並實體水平置中，靠邊互動元件維持動態島／Home Indicator 安全避讓；直向顯示全出血獅子山柔焦引導遮罩（`#portrait-rotate-guard`），iOS Standalone 採 `100vh` 修復底部斷層。
- **極簡海報式主頁與完整港式麻雀 3D 牌桌互動（v22–v33）**：滿版獅子山夕陽全景、「中・發・白」微弧立體牌、144/136 張完整規則引擎、暖象牙／翠玉圓角單體 3D 麻雀牌、拉絲金屬風圈底座、自動理牌、弧線插牌、同牌高亮與思考倒數；支援跨裝置 MQTT 群組連線與離線 PWA／原生 iOS。

### PWA 畫面區塊結構（`pwa/index.html`）
1. **`#screen-home`**：全實體螢幕清晰滿版極簡橫屏主頁（單層清晰 `home-bg.webp`＋夕陽泛光層＋淨空頂部＋物理中心對齊「中・發・白／香港清章麻雀」標題＋純粹留白＋中下方等高三欄對稱操作列〔教學／設置雙鈕｜加高翡翠開局｜暖象牙玩家資訊卡〕）。
2. **`#screen-group`**：全屏獅子山暖象牙雙欄群組中樞（清晰滿版底圖＋動態島安全區頂部工具列＋物理水平置中左右雙欄毛玻璃面板：積分榜／成員／戰績與即時牌桌／已保存對局／開桌）。
3. **`#screen-room`**：4 人房間大廳（全螢幕清晰滿版底色＋安全區內距＋座位、準備狀態、AI 補位與倒數）。
4. **`#screen-game`（真 3D 牌桌）**：全螢幕清晰滿版 `#webgl-table-root`（物理置中 3D 牌桌）、`.hud-tl-wrap`、`#seat-box-{0..3}`、`.left-tool-dock`、`#calli-action-wrap`。
5. **全域覆蓋與彈窗**：`#portrait-rotate-guard`（直向旋轉引導遮罩，`z-index: 9999`）；`#modal-play-lobby`（全屏開局大廳，`z-index: 90`）；暖象牙毛玻璃系列彈窗（`#modal-rules`、`#modal-settings`、`#modal-open-table`、`#modal-create-group`、`#modal-join-room`、`#modal-profile`）；`#modal-result`。

---

## 5. 最近改動與待辦／已知問題

### 最近 5 次重要變更
1. **`d1409f6`（v33）**：重構 `#screen-home` 移除左上角浮動玩家膠囊，改為實體水平置中之等高三欄對稱操作列（左欄「教學／設置」雙暖象牙膠囊、中欄加高四內角回紋翡翠「開局」主鈕、右欄同高暖象牙玩家資訊卡含 `tiles.js` 雙環頭像、單行截斷暱稱與 `computeLocalCareerStats()` 真實本機累計點數同步，並於結算／遠端歷史合併即時刷新），微調垂直重心並通過 844×390、932×430、667×375 與 1280×720 橫屏驗證（`sw.js` 升版 `v33`）。
2. **`3d19e2f` / `20be1f0`（v32）**：將 `#modal-profile` 重構為暖象牙毛玻璃雙欄玩家資料彈窗，支援 5 款 `tiles.js` 麻將頭像選擇持久化（`hkmahjong.playerAvatar.v1`）、6 碼玩家 ID 一鍵複製、Google 雲端同步預留介面（`window.HKProfileAuth`）與真實本機生涯戰績彙整（`sw.js` 升版 `v32`）。
3. **`256ee8a` / `07ae717`（v31）**：將 `#modal-open-table`、`#modal-create-group`、`#modal-join-room` 與 `#screen-group` 全面重構為統一「暖象牙毛玻璃・翡翠玉綠與細暖金邊框」及全屏獅子山雙欄風格，修復舊 `select.sel` 樣式覆蓋衝突（`sw.js` 升版 `v31`）。
4. **`377c0ae` / `54bbb29`（v30）**：將 `#modal-play-lobby` 重構為全屏清晰獅子山背景・左右分欄開局大廳，新增右上同步改名資料膠囊、翡翠雙金框單機卡片、暖金可複製群碼膠囊與空狀態引導（`sw.js` 升版 `v30`）。
5. **`717a1c2` / `691a65b`（v29）**：重構 `#modal-settings` 為暖象牙毛玻璃＋三段式分組雙欄橫屏風格，零改動 6 項設定 ID 與 `localStorage` 邏輯（`sw.js` 升版 `v29`）。

### 待辦與已知注意事項
- **下一批次介面重構**：剩餘次級畫面（`#screen-room` 等待開桌房間大廳、`#modal-result` 結算面板）仍維持早期深綠風格，待後續批次統一升級為暖象牙毛玻璃主題。
- **雲端帳號同步（預留）**：`#modal-profile` 已保留 `window.HKProfileAuth.bindGoogle()` 掛載點，待日後導入 Firebase Auth / 雲端儲存時接入。
- **單檔體積**：`pwa/index.html` 目前約 13,199 行（集結 HTML/CSS/引擎/連線），後續可評估拆出獨立 CSS 與引擎 JS 模組以利維護。
- **左側工具列預留項**：`.left-tool-dock` 內的 `.dock-expand-arrow` 仍為預留擴展位，尚未綁定額外快捷功能。
- **PWA 與原生 iOS 進度差異**：近期 v14–v33 視覺與群組同步迭代皆集中於 `pwa/`，iOS 原生 SwiftUI 介面仍維持前期架構。
