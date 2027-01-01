# HKMahjong（港式麻雀）專案狀態同步檔

> 最後更新：2027-01-01（基於 `main` 分支 `67f023f` / PWA v36）
> 規則依據：香港麻雀協會《香港麻雀總例》（三番起糊、十番／十三番封頂、100/底半辣上）

---

## 1. 技術棧與架構

本倉庫為 **多端港式麻雀 Monorepo**，目前開發重心在 **3D 離線 PWA（v36）**，同時保留原生 iOS 與獨立 WebSocket 房間伺服器：

- **Web / iPhone 離線 PWA（`pwa/`，主力迭代）**
  - **框架與渲染**：零建置原生 HTML/CSS/ES6 JS + 內嵌 `Three.js`（`three.vendor.js`）WebGL 真 3D 牌桌渲染（`table_three.js`）+ Service Worker 離線快取（`sw.js`，放行認證與雲端 API）。
  - **狀態管理與雲端備份**：單檔狀態機（`pwa/index.html` 內的 `app`、`grpNet`、`mp`、`state`）搭配 `localStorage` 離線優先持久化（`hkmahjong.groups.v5`、`playerName.v1`、`playerAvatar.v1`、`playerBestFan.v1`、`clientId.v1`、`syncMeta.v1`、`turnTimeSec`、`popupSpeed`、`showWalls3D`），並透過獨立 ES 模組 `assets/auth-sync.js` 動態載入 Firebase Modular SDK（Google Auth + 命名 Cloud Firestore Enterprise 資料庫 `hkmahjong-db` `users/{uid}`，專案 `crucial-wharf-vtpdm`，`asia-east1`）提供跨裝置防遺失合併與防抖背景備份。
  - **即時連線**：無後端依賴的 MQTT 3.1.1 over WSS（EMQX / HiveMQ / Mosquitto，依 6 碼房間/群組碼前綴自動分流）+ 本地 `BroadcastChannel` 離線測試總線（`net.js`）。
  - **樣式與音效**：`pwa/index.html` 內嵌全實體螢幕滿版橫向 CSS（全出血清晰背景與實體置中主視覺／3D 牌桌、靠邊互動元件動態島安全區避讓、iOS Standalone `100vh` 直向全出血獅子山夕陽引導遮罩、海報式三欄對稱主頁 + 全屏獅子山左右分欄開局大廳與群組中樞 + 暖象牙毛玻璃系列彈窗〔番數表／遊戲設定／單機與開桌設定／建立群組／加入群組／玩家資料／更換頭像二級彈窗〕+ Satin Resin 翡翠紅木牌桌 HUD）+ WebAudio 合成麻雀聲效與觸覺震動（`tactile.js`）。
  - **部署**：GitHub Actions（`.github/workflows/deploy-pwa.yml`）在 `pwa/**` 推送至 `main` 時自動部署至 GitHub Pages（`https://davidlailcw.github.io/HKMahjong/`）。
- **原生 iOS App & 引擎（`HKMahjongApp/` + `Packages/HKMahjongEngine/`）**
  - **框架**：Swift 5.9 / SwiftUI（iOS 17+），核心邏輯抽離為純 Swift Package（`HKMahjongEngine`）附 XCTest。
  - **狀態與連線**：`RoomCoordinator`（`ObservableObject`）統一封裝單機 AI、`MultipeerConnectivity`（藍牙/區域網）、`GameKit` 與 `WebSocketTransport`。
  - **建置**：XcodeGen（`project.yml`）+ GitHub Actions（`.github/workflows/build-ios-ipa.yml`）產出未簽章 `.ipa` 供 Sideload。
- **WebSocket 伺服器（`Server/`）**
  - **框架**：Node.js + TypeScript 5.7 + `ws` 8.18（ESM），提供 6 碼房間碼大廳、公開房列表與點對點中繼（`/health` 健康檢查）。

---

## 2. 完整檔案樹與職責

### 根目錄、Firebase 與 CI 設定
- `README.md`：專案簡介、《香港麻雀總例》規則摘要與 iOS/Server 啟動指南。
- `PROJECT_SYNC.md`：本專案精簡狀態同步檔（同步至 Google Drive `ProjectSync/PROJECT_SYNC.md`）。
- `AGENTS.md`：開發代理永久規範，強制於每次功能／UI／Bug 修改後同步更新 `PROJECT_SYNC.md` 至 Google Drive。
- `SIDELOAD_GUIDE.md`：iOS `.ipa` 透過 Sideloadly / AltStore 安裝說明。
- `.firebaserc` & `firebase-applet-config.json`：Firebase 專案（`crucial-wharf-vtpdm`）、Web App SDK 設定與命名 Firestore 資料庫（`hkmahjong-db`）組態。
- `firestore.rules`：經獨立安全審計 5/5 並已部署至 `cloud.firestore/hkmahjong-db` 之最小權限安全規則（僅本人 `uid` 讀寫 `users/{userId}`、禁止列表與其他路徑）。
- `project.yml`：XcodeGen 專案定義檔（iOS 17、`com.hkmahjong.ios`、連結 `HKMahjongEngine`）。
- `.github/workflows/deploy-pwa.yml`：自動將 `pwa/` 發布至 GitHub Pages 的 CI 工作流。
- `.github/workflows/build-ios-ipa.yml`：在 macOS runner 執行引擎測試並打包未簽章 iOS `.ipa`。

### PWA 前端（`pwa/`，目前主開發區）
- `pwa/index.html`：PWA 主程式，包含全實體螢幕清晰滿版與實體水平置中、直向引導遮罩（`#portrait-rotate-guard`）、三欄對稱海報式主頁（`#screen-home`）、全屏獅子山左右分欄開局大廳（`#modal-play-lobby`）與群組中樞（`#screen-group`）、暖象牙毛玻璃系列彈窗（含精簡 `#modal-profile`、`#modal-avatar-picker` 二級頭像選擇〔5 款麻將牌＋5 款 Q 版角色＋自訂 `<canvas>` 1:1 裁切壓縮〕、三態雲端同步卡與 `HKProfileSyncBridge`）、港式麻雀規則引擎、AI、連線協調與 3D 牌桌整合（~14,166 行）。
- `pwa/sw.js`：Service Worker（`hkmahjong-pwa-v36`），對 HTML/JS 採 Network-first 並預快取靜態資源（含 `auth-sync.js`、`home-bg.webp` 與 5 張 `assets/avatars/char{1..5}.webp`），明確放行不快取 Firebase/Google OAuth 網域及 `/__/auth/`、`/__/firebase/` 路徑。
- `pwa/manifest.webmanifest`：PWA 橫向全螢幕安裝清單與圖示設定。
- `pwa/sandbox3d.html`：Three.js 3D 牌桌獨立測試沙盒（已引入 `tiles.js`），用於快速驗證鏡頭、材質、牌牆與碰撞排版。
- `pwa/assets/auth-sync.js`：獨立 ES 模組，內含正式 `FIREBASE_CONFIG`（`crucial-wharf-vtpdm` / `hkmahjong-db`）、動態載入 Firebase Modular SDK（Google Auth + Firestore `users/{uid}`）、In-App WebView 攔截引導、Popup／iOS Standalone Redirect 降級、跨裝置防遺失合併、1.8s 防抖自動上傳、離線佇列補同步與 `#modal-profile` 三態同步 UI。
- `pwa/assets/avatars/char{1..5}.webp`：5 張內建 Q 版角色頭像靜態資源（256×256 1:1 WebP，分別對應 `preset:char1`～`preset:char5`：紅袍雀神、毛帽發財、西裝東風、紅衣伍萬、紫衣白板）。
- `pwa/assets/home-bg.webp`：主頁、開局大廳、群組中樞及直屏引導遮罩共用之獅子山夕陽全景背景圖（1344×756 WebP）。
- `pwa/assets/table_three.js`：Three.js 真 3D 牌桌渲染器（v28），採全實體視口水平置中透視投影，保留 `setSafeAreaInsets()` 安全區驅動、深胡桃木外桌板、翡翠聚光桌布與 `tiles.js` 深墨加權光柵化貼圖。
- `pwa/assets/three.vendor.js`：離線內嵌版 Three.js 核心函式庫（免外部 CDN）。
- `pwa/assets/table3d.js`：牌山開門位置、順時針頭牌／逆時針尾牌消耗與實體牌牆中繼資料計算。
- `pwa/assets/tiles.js`：42 種標準港式麻雀牌的向量 SVG 繪製模組（供主頁、大廳、預設玩家頭像、番數表、結算 UI 與 3D 牌桌貼圖共用）。
- `pwa/assets/fantable.js`：《香港麻雀總例》完整番種範例資料與番數說明表。
- `pwa/assets/groups.js`：純真人麻雀群組、累積排行榜、歷史對局與跨裝置雲端合併（`exportCloudSnapshot` / `mergeCloudSnapshot` / `deletedGroups` 刪除標記 / `onStoreChange` 訂閱）之 `localStorage` 資料層。
- `pwa/assets/net.js`：零依賴 MQTT over WSS（含發送失敗重佇列重連容錯）、玩家暱稱（`hkmahjong.playerName.v1`）與裝置 ID（`hkmahjong.clientId.v1`）本機持久化與 `BroadcastChannel` 即時傳輸層。
- `pwa/assets/tactile.js`：WebAudio 動態麻雀落牌音效、iOS 觸覺回饋與標準橫向手勢座標輔助。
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

### PWA 核心狀態（`pwa/index.html`、`groups.js`、`net.js`、`auth-sync.js`）
- **`app` & `HKViewportSafeArea`**：`app = { screen: 'home'|'group'|'room'|'game', currentGroupId, hubTab, selectedSeatMemberIds[4] }`；`HKViewportSafeArea = { side: 'left'|'right'|'both'|'portrait', hasNotch, top, right, bottom, left, rawTop/Right/Bottom/Left }`（同步至 `html[data-notch-side]`、`html[data-has-notch]` 與 `table3dInstance.setSafeAreaInsets()`）。
- **`state`（對局狀態機）**：
  - `config`：`{ useFlowers, allowDealerStreak, totalWindRounds, showHints, minFan, maxFan, popupSpeed ('short'|'medium'|'long'), turnTimeSec (0|10|30|60) }`
  - 牌局進度：`roundNumber`, `completedWindHands`, `dealerSeat`, `dice[3]`, `wall[]`, `wallMeta`, `seats[4]`, `phase`, `activeSeat`, `lastDrawSource`
  - 鳴牌與特例：`pendingDiscard`, `pendingRob`, `pendingFlowerDecision`, `justCalledMeld`, `consecutiveKongDraws`, `activeKongSeat`, `lastDiscardSeat/Tile`
  - 互動與計時：`selectedTileId`, `unrevealedTileId`, `slotInTileId`, `handGapAfterIds`, `turnDeadlineMs`, `turnTimerTotalMs`, `turnTimerKind`, `claimTimer`, `guestTurnTimer`, `resultModalTimer`, `roundResult`
- **`grpNet` & `mp`（連線狀態）**：群組同步頻道（`syncCode`, `liveRooms: Map`）與房間對戰狀態（`mode: 'offline'|'host'|'guest'`, `roomCode`, `mySeat`, `roomSeats[4]`, `seq`, `lastSyncSeq`, `pendingActionLock`, `syncRetryTimer`）。
- **`localStorage` & Firestore Schema**：
  - 本機鍵：`hkmahjong.groups.v5`（v8，含群組 `updatedAt` 與 `deletedGroups` 墓碑）、`hkmahjong.clientId.v1`、`hkmahjong.playerName.v1`、`hkmahjong.playerAvatar.v1`（向下相容 5 款麻將牌代號 `31|32|33|9|27`、5 款 Q 版角色短代號 `preset:char1`～`preset:char5` 及前端 160×160 壓縮自訂頭像 `data:image/webp|jpeg;base64,...` ≤ 30 KB，無效值安全降級回 `31`）、`hkmahjong.playerBestFan.v1`、`hkmahjong.turnTimeSec` / `popupSpeed` / `showWalls3D`、`hkmahjong.syncMeta.v1`（分區 `updatedAt`、`lastSyncAt`、`dirty`、`cachedAccount`、`linkedClientIds`）。
  - 雲端文件 `hkmahjong-db/users/{uid}`：`{ uid, schemaVersion: 1, updatedAt, profile, bestFan, prefs, linkedClientIds, groups, deletedGroups }`（受已部署之 `firestore.rules` 鎖定僅本人 `uid` 讀寫且禁列舉，內建 ≤ 850 KB 文件體積防呆）。

### Swift 引擎與 WebSocket 伺服器型別
- **Engine**：`TileKind` / `Tile`、`Meld`、`RuleConfig`、`FanType` / `ScoreResult`、`PlayerViewState`、`LegalActions`、`RoundResult`。
- **Server (`Server/src/server.ts`)**：`Room { code, hostPeerId, isPublic, ruleSummary, peers }`、`ConnectedPeer`、`ClientPacket`。

---

## 4. 現有功能與 UI 佈局

### 已完成功能
- **內建 5 款 Q 版角色頭像庫與二級「更換頭像」彈窗（v35–v36）**：精簡 `#modal-profile` 左欄並提供暖象牙毛玻璃二級彈窗 `#modal-avatar-picker`（`z-index: 105`，右欄獨立捲動區＋固定底部操作列防呆小視口溢出），支援即時圓形預覽、5 款 `tiles.js` 預設麻將牌、5 款內建 Q 版角色頭像（`256×256` WebP、`preset:char1`～`preset:char5` 短代號儲存與 `onerror` 降級保護）及自訂圖片上傳（`<canvas>` 1:1 置中裁切至 160×160、WebP/JPEG ≤ 30 KB）；由統一 `renderPlayerAvatarInto()` 同步全站 3 處頭像並透傳觸發雲端備份。
- **Google 帳號綁定與跨裝置雲端備份同步（v34）**：獨立 `assets/auth-sync.js` 串接 `window.HKProfileAuth` 與 `HKProfileSyncBridge`，連結免費 Starter Tier 專案 `crucial-wharf-vtpdm`（Google 登入、`davidlailcw.github.io` 授權網域、命名 Firestore `hkmahjong-db` `asia-east1` 與 5/5 審計安全規則）；支援 WebView 攔截、Popup／iOS Standalone Redirect 降級、群組／歷史無損合併與 1.8s 防抖自動上傳。
- **主頁三欄對稱操作列與玩家資訊卡（v33）**：淨空 `#screen-home` 頂部獅子山夕陽，底部為實體水平置中三欄等高 Grid（教學／設置｜加高翡翠開局｜暖象牙玩家資訊卡含即時累計點數）。
- **暖象牙毛玻璃系列彈窗與全屏獅子山大廳／群組中樞（v27–v32）**：統一升級 `#modal-rules`、`#modal-settings`、`#modal-play-lobby`、`#modal-open-table`、`#modal-create-group`、`#modal-join-room`、`#modal-profile` 與 `#screen-group` 為暖象牙毛玻璃主題。
- **橫向全實體螢幕清晰滿版＋直屏引導遮罩＋真 3D 牌桌（v22–v28）**：144/136 張完整港式麻雀規則引擎、WebGL 3D 牌桌、自動理牌、同牌高亮、思考倒數與跨裝置 MQTT 群組連線。

### PWA 畫面區塊結構（`pwa/index.html`）
1. **`#screen-home`**：全實體螢幕清晰滿版極簡橫屏主頁（三欄對稱操作列：教學／設置｜翡翠開局｜暖象牙玩家資訊卡）。
2. **`#screen-group`**：全屏獅子山暖象牙雙欄群組中樞（積分榜／成員／戰績＋即時牌桌／已保存對局／開桌）。
3. **`#screen-room`**：4 人房間大廳（座位、準備狀態、AI 補位與倒數）。
4. **`#screen-game`（真 3D 牌桌）**：`#webgl-table-root`、`.hud-tl-wrap`、`#seat-box-{0..3}`、`.left-tool-dock`、`#calli-action-wrap`。
5. **全域覆蓋與彈窗**：`#portrait-rotate-guard`（`z-index: 9999`）、`#toast-bar`（`z-index: 120`）、`#modal-avatar-picker`（`z-index: 105`）、`#modal-profile`（`z-index: 96`）、`#modal-play-lobby`（`z-index: 90`）、其餘暖象牙毛玻璃彈窗（`#modal-rules`、`#modal-settings`、`#modal-open-table`、`#modal-create-group`、`#modal-join-room`）與 `#modal-result`。

---

## 5. 最近改動與待辦／已知問題

### 最近 5 次重要變更
1. **`67f023f`（v36）**：新增 5 張 `256×256` WebP Q 版角色頭像（`pwa/assets/avatars/char1.webp`～`char5.webp`）與 `preset:char1`～`preset:char5` 短代號機制，於 `#modal-avatar-picker` 新增「Q 版角色頭像」橫排與右欄獨立捲動／固定按鈕列小視口防呆，擴充 `renderPlayerAvatarInto()` 全站渲染與 `onerror` 降級保護，更新 `sw.js` 預快取並升版至 `hkmahjong-pwa-v36`，通過 Chrome 4 視口（667×375／844×390／932×430／1280×720）與雲端合併驗證。
2. **`6ceced9`（v35）**：重構 `#modal-profile` 移除玩家 ID 下方 5 顆頭像快選列並新增二級「更換頭像」彈窗 `#modal-avatar-picker`，支援 5 款預設麻將牌與自訂圖片 `<canvas>` 1:1 裁切壓縮（160×160、WebP/JPEG ≤ 30 KB）、統一 `renderPlayerAvatarInto()` 同步全站 3 處頭像與雲端備份（`sw.js` `v35`）。
3. **`d7da343` / `19c8343`（v34）**：正式上線 `#modal-profile` Google 帳號綁定與雲端備份（免費 Starter Tier 專案 `crucial-wharf-vtpdm`、命名 Firestore `hkmahjong-db`、5/5 審計 `firestore.rules`、`auth-sync.js`、`groups.js` 無損合併、`sw.js` `v34`）。
4. **`d1409f6`（v33）**：重構 `#screen-home` 為實體水平置中三欄等高對稱操作列與右下暖象牙玩家資訊卡（`sw.js` 升版 `v33`）。
5. **`3d19e2f`（v32）**：將 `#modal-profile` 重構為暖象牙毛玻璃雙欄玩家資料彈窗、5 款麻將頭像選擇與真實本機生涯戰績（`sw.js` 升版 `v32`）。

### 待辦與已知注意事項
- **下一批次介面重構**：`#screen-room`（房間大廳）與 `#modal-result`（結算面板）仍維持早期深綠風格，待統一升級暖象牙毛玻璃主題。
- **單檔體積與左側工具列預留項**：`pwa/index.html` 約 14,166 行，後續可評估持續拆出獨立 CSS/引擎模組；`.left-tool-dock` 的 `.dock-expand-arrow` 仍為預留位。
- **PWA 與原生 iOS 進度差異**：近期 v14–v36 視覺、群組與雲端同步迭代集中於 `pwa/`，iOS 原生 SwiftUI 介面仍維持前期架構。
