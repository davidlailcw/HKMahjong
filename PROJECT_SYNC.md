# HKMahjong（港式麻雀）專案狀態同步檔

> 最後更新：2026-12-31（基於 `main` 分支 `febebb9` / PWA v27）
> 規則依據：香港麻雀協會《香港麻雀總例》（三番起糊、十番／十三番封頂、100/底半辣上）

---

## 1. 技術棧與架構

本倉庫為 **多端港式麻雀 Monorepo**，目前開發重心在 **3D 離線 PWA（v27）**，同時保留原生 iOS 與獨立 WebSocket 房間伺服器：

- **Web / iPhone 離線 PWA（`pwa/`，主力迭代）**
  - **框架與渲染**：零建置原生 HTML/CSS/ES6 JS + 內嵌 `Three.js`（`three.vendor.js`）WebGL 真 3D 牌桌渲染（`table_three.js`）+ Service Worker 離線快取（`sw.js`）。
  - **狀態管理**：單檔狀態機（`pwa/index.html` 內的 `app`、`grpNet`、`mp`、`state`）搭配 `localStorage` 持久化（群組與戰績 `hkmahjong.groups.v5`、玩家暱稱 `hkmahjong.playerName.v1`、設定與偏好）。
  - **即時連線**：無後端依賴的 MQTT 3.1.1 over WSS（EMQX / HiveMQ / Mosquitto，依 6 碼房間/群組碼前綴自動分流）+ 本地 `BroadcastChannel` 離線測試總線（`net.js`）。
  - **樣式與音效**：`pwa/index.html` 內嵌滿版響應式橫向 CSS（支援 iPhone 動態島單側 Extend Blur 延伸、非動態島側／底部全出血滿版、直向獅子山夕陽全出血引導遮罩、海報式主頁 + 暖象牙毛玻璃番數表彈窗 + Satin Resin 翡翠紅木牌桌 HUD）+ WebAudio 合成麻雀聲效與觸覺震動（`tactile.js`）。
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
- `pwa/index.html`：PWA 主程式，包含滿版非對稱動態島視口與 180° 方向偵測、直向全出血「請將手機橫放」引導遮罩（`#portrait-rotate-guard` 含 iOS Standalone 實體高度補償與暖暗色邊緣防滲）、主頁 Extend Blur 延伸模糊、暖象牙毛玻璃左分頁右內容番數表彈窗（`#modal-rules`）、港式麻雀規則引擎、AI、連線協調與 3D 牌桌整合（~9,317 行）。
- `pwa/sw.js`：Service Worker（`hkmahjong-pwa-v27`），對 HTML/JS 採 Network-first 並預快取靜態資源（含 `home-bg.webp`）以支援離線。
- `pwa/manifest.webmanifest`：PWA 橫向全螢幕安裝清單與圖示設定。
- `pwa/sandbox3d.html`：Three.js 3D 牌桌獨立測試沙盒（已引入 `tiles.js`），用於快速驗證鏡頭、材質、牌牆與碰撞排版。
- `pwa/assets/home-bg.webp`：主頁及直屏引導遮罩共用之獅子山夕陽全景背景圖（1344×756 WebP）。
- `pwa/assets/table_three.js`：Three.js 真 3D 牌桌渲染器（v25），支援 `camera.setViewOffset` 單側動態島有效寬度置中、底部 Home Indicator 手牌安全抬升、加寬深胡桃木外桌板、非對稱 `#seat-box-0..3` 安全邊界與直屏安全暫停（自動沖刷動畫回呼）／橫向無縫重算恢復；維持溫潤低曝光暖象牙／翠玉圓角單體牌模、立體拉絲金屬中央風圈底座、翡翠聚光桌布與 `tiles.js` 深墨加權光柵化貼圖。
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
- **`localStorage` Schema**：`hkmahjong.groups.v5`（純真人成員陣列、累積籌碼、對局紀錄與同步碼）、`hkmahjong.playerName.v1`（玩家暱稱，上限 12 字，開局與進群自動帶入）。

### Swift 引擎與 WebSocket 伺服器型別
- **Engine**：`TileKind` / `Tile`、`Meld`、`RuleConfig`、`FanType` / `ScoreResult`、`PlayerViewState`、`LegalActions`、`RoundResult`。
- **Server (`Server/src/server.ts`)**：`Room { code, hostPeerId, isPublic, ruleSummary, peers }`、`ConnectedPeer`、`ClientPacket`。

---

## 4. 現有功能與 UI 佈局

### 已完成功能
- **暖象牙毛玻璃規則與番數表彈窗（v27）**：重構 `#modal-rules` 為「暖象牙毛玻璃・左分頁右內容」橫屏雙欄佈局（作用域限定不影響其餘彈窗），保留 100% 既有 `fantable.js` 文字／牌例／計分表與 `tiles.js` SVG 牌面；左側垂直翡翠玉綠漸層作用中分頁欄、右側三段式 Flexbox（固定頂列＋獨立細捲軸滾動區＋底部固定目前設定提示列）；範例牌型頁籤新增純前端番數篩選膠囊（`全部` / `0–2 番` / `3–6 番` / `7–最大番`）與單欄全寬卡片，並以容器寬度自適應牌面確保 12–14 張及 18 張（十八羅漢）例牌在 667–852px 橫屏手機單排完整不擠壓不爆版，支援點擊遮罩關閉。
- **直屏全出血「請將手機橫放」引導遮罩（v25–v26）**：移除直屏強制 CSS 90° 旋轉與雙套觸控／飛牌／WebGL 座標換算；直向視口（`data-notch-side="portrait"`）顯示上下全出血獅子山夕陽柔焦遮罩（`#portrait-rotate-guard`，復用 `home-bg.webp` 加大外擴出血模糊＋`.portrait-guard-stage` 依可視高度置中＋純 SVG 轉屏動畫＋支援 `prefers-reduced-motion`＋「關閉直向鎖定」提示），並針對 iOS Standalone `black-translucent` 以 `--portrait-full-h` / `--portrait-vis-h` 與暖暗底色 `#120c08`（同步 `theme-color`）消除底部 50–60px 綠邊與頂部微綠透色，同時節能暫停 WebGL／主頁動畫並完整保留對局與 MQTT 連線，轉回橫向後自動還原橫向樣式與安全區。
- **iPhone 橫向全出血＋動態島 Extend Blur 適配（v24）**：`#app-stage` 橫向滿版撐滿整個實體視口消除左右與底部深綠空邊；偵測 `screen.orientation.angle`／`window.orientation` 支援 180° 旋轉即時切換左右動態島狀態（桌面與未知裝置自動回退對稱安全區）；主頁動態島側採低開銷靜態模糊延伸（Extend Blur）＋36px 羽化遮罩、非動態島側與底部全出血清晰呈現；3D 牌桌以 `camera.setViewOffset` 於有效可視寬度居中、手牌底部避開 Home Indicator、HUD／`.left-tool-dock`／`#seat-box-0..3` 與群組／房間／彈窗全面同步避讓。
- **極簡海報式主頁（v23）**：滿版獅子山夕陽全景背景（`home-bg.webp` + 暖夕陽漸層 fallback）、純 CSS GPU 暖橘金呼吸泛光與淡斜光束、中上方復用 `tiles.js` 的「中・發・白」微弧立體牌與兩側暖金祥雲錯相飄動動畫、雙層立體金象牙標題「香港清章麻雀」、左上毛玻璃玩家資料膠囊（可快速改名寫入 `localStorage`、右上淨空）、中下方「教學／開局／設置」三顆浮動按鈕；離開主頁或開啟過渡大廳時自動暫停主頁動畫並支援 `prefers-reduced-motion`。
- **完整港式麻雀規則與 3D 牌桌互動（v22）**：144 張有花／136 張無花、起糊/封頂、自摸/出銃/搶槓/槓上自摸/花糊/包牌/過水、溫潤低曝光暖象牙／翠玉圓角單體微緞面麻雀牌、立體內嵌拉絲金屬中央風圈底座、翡翠聚光桌布與深胡桃紅木邊框、`tiles.js` 深墨加權光柵化貼圖、`#seat-box-0` 動態安全邊界避讓、自動理牌與弧線插牌、同牌高亮與思考倒數。
- **多人與群組系統**：過渡期「開局」大廳完整保留單機 AI、真人麻雀群組與累積排行榜、6 碼房號連線開檯、AI 自動補位與跨局輪莊同步。
- **離線與跨端**：PWA 離線安裝即玩；iOS 原生版支援藍牙/區域網、Game Center 與自建 WS 伺服器。

### PWA 畫面區塊結構（`pwa/index.html`）
1. **`#screen-home`**：置中海報式極簡橫屏主頁（Extend Blur 動態島延伸層＋羽化主圖層＋夕陽泛光層＋左上玩家膠囊＋有效寬度置中「中・發・白」祥雲標題與「教學／開局／設置」浮動列）。
2. **`#screen-group`**：群組中樞（滿版底色＋動態島羽化遮罩＋排行榜 / 成員 / 歷史戰績分頁 + 線上開檯列表）。
3. **`#screen-room`**：4 人房間大廳（滿版底色＋動態島羽化遮罩＋座位、準備狀態、AI 補位與倒數）。
4. **`#screen-game`（真 3D 牌桌）**：滿版 `#webgl-table-root`、純 CSS 羽化動態島遮罩（零 WebGL `backdrop-filter` 開銷）、`.hud-tl-wrap`、`#seat-box-{0..3}`、`.left-tool-dock`（左動態島時轉為獨立圓角膠囊）、`#calli-action-wrap`。
5. **全域覆蓋與彈窗**：`#portrait-rotate-guard`（直向全出血旋轉引導遮罩，`z-index: 9999`，位於 `#app-stage` 外層）；`#modal-rules`（暖象牙毛玻璃左分頁右內容番數表與規則彈窗）；`#modal-play-lobby`、`#modal-profile`、`#modal-result`、`#modal-create-group`、`#modal-join-room`、`#modal-open-table`、`#modal-settings`（全部套用非對稱安全區內距）。

---

## 5. 最近改動與待辦／已知問題

### 最近 5 次重要變更
1. **`febebb9`（v27）**：將 `#modal-rules` 規則與番數表彈窗重構為暖象牙毛玻璃＋翡翠玉綠「左分頁右內容」雙欄風格（零改動 `fantable.js` / `tiles.js` 內容），新增範例牌型純前端番數快速篩選膠囊、底部固定起糊／爆棚設定列、獨立細捲軸、點擊遮罩關閉及容器自適應牌面確保 14／18 張例牌於 667–852px 橫屏手機單排不爆版（`sw.js` 升版 `v27`）。
2. **`e39cb26`（docs）**：同步 `PROJECT_SYNC.md` 至 PWA v26。
3. **`73da69f`（v26）**：修復 iPhone Standalone PWA 直向 `#portrait-rotate-guard` 底部 50–60px 深墨綠空邊與頂部微綠透色——新增 `--portrait-full-h` / `--portrait-vis-h` 與 `.portrait-guard-stage` 分離全出血背景與置中高度、直向解除 `html`/`body` 裁切並暫切 `#120c08` 底色與 `theme-color`、`.portrait-guard-bg` 擴大 `-40px` 出血與 `scale(1.16)`、切回橫向自動還原並重設捲動（`sw.js` 升版 `v26`）。
4. **`e578629`（docs）**：同步 `PROJECT_SYNC.md` 至 PWA v25。
5. **`4a2101c`（v25）**：移除 iPhone PWA 直屏強制 90° CSS 旋轉與 `tactile.js` / `table_three.js` / `index.html` 的雙套旋轉座標換算，改為獅子山夕陽全出血 `#portrait-rotate-guard` 引導遮罩（SVG 旋轉動畫＋`prefers-reduced-motion`＋直向鎖定提示＋觸控隔離）；直向自動暫停 WebGL 並安全沖刷動畫回呼以保護對局／AI／MQTT 連線，切回橫向時依視口尺寸與安全區即時無縫恢復（`sw.js` 升版 `v25`）。

### 待辦與已知注意事項
- **下一批次介面重構**：目前「開局」入口採用過渡期毛玻璃大廳（`#modal-play-lobby`），待下一批次重做完整開局大廳、設定彈窗與玩家資料彈窗以全面統一暖象牙毛玻璃風格。
- **單檔體積**：`pwa/index.html` 目前已達 ~9,317 行（集結 HTML/CSS/引擎/連線），後續可評估拆出獨立 CSS 與引擎 JS 模組以利維護。
- **左側工具列預留項**：`.left-tool-dock` 內的 `.dock-expand-arrow` 仍為預留擴展位，尚未綁定額外快捷功能。
- **PWA 與原生 iOS 進度差異**：近期 v14–v27 視覺與群組同步迭代皆集中於 `pwa/`，iOS 原生 SwiftUI 介面仍維持前期架構。
