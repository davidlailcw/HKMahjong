# HKMahjong（港式麻雀）專案狀態同步檔

> 最後更新：2027-01-02（基於 `main` 分支 `70ed4ae` / PWA v39）
> 規則依據：香港麻雀協會《香港麻雀總例》（三番起糊、十番／十三番封頂、100/底半辣上）

---

## 1. 技術棧與架構

本倉庫為 **多端港式麻雀 Monorepo**，目前開發重心在 **3D 離線 PWA（v39）**，同時保留原生 iOS 與獨立 WebSocket 房間伺服器：

- **Web / iPhone 離線 PWA（`pwa/`，主力迭代）**
  - **框架與渲染**：零建置原生 HTML/CSS/ES6 JS + 內嵌 `Three.js`（`three.vendor.js`）WebGL 真 3D 牌桌渲染（`table_three.js`）+ Service Worker 離線快取（`sw.js`，放行認證與雲端 API）。
  - **狀態管理與雲端備份**：單檔狀態機（`pwa/index.html` 內的 `app`、`grpNet`、`mp`、`state`）搭配 `localStorage` 離線優先持久化（`hkmahjong.groups.v5`、`playerName.v1`、`playerAvatar.v1`、`playerBestFan.v1`、`clientId.v1`、`syncMeta.v1`、`turnTimeSec`、`popupSpeed`、`showWalls3D`），並透過獨立 ES 模組 `assets/auth-sync.js` 預載 Firebase Modular SDK（Google Auth + 命名 Cloud Firestore Enterprise 資料庫 `hkmahjong-db` `users/{uid}`，專案 `crucial-wharf-vtpdm`，`asia-east1`），支援同步手勢 Popup（桌面／iOS Safari）與同源 Google OIDC + `signInWithCredential()`（iOS Standalone PWA）、跨裝置防遺失合併與防抖背景備份。
  - **即時連線**：無後端依賴的 MQTT 3.1.1 over WSS（EMQX / HiveMQ / Mosquitto，依 6 碼房間/群組碼前綴自動分流）+ 本地 `BroadcastChannel` 離線測試總線（`net.js`）。
  - **樣式與音效**：`pwa/index.html` 內嵌全實體螢幕滿版橫向 CSS（全出血清晰背景與實體置中主視覺／3D 牌桌、靠邊互動元件動態島安全區避讓、iOS Standalone `100vh` 直向全出血獅子山夕陽引導遮罩、海報式三欄對稱主頁 + 全屏獅子山左右分欄開局大廳與群組中樞 + 暖象牙毛玻璃系列彈窗〔番數表／遊戲設定／單機與開桌設定／建立群組／加入群組／玩家資料／更換頭像二級彈窗〕+ Satin Resin 翡翠紅木牌桌 4 家頭像 HUD 與開局過場橫幅）+ WebAudio 合成麻雀聲效與觸覺震動（`tactile.js`）。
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
- `pwa/index.html`：PWA 主程式，包含全實體螢幕清晰滿版與實體水平置中、直向引導遮罩（`#portrait-rotate-guard`）、三欄對稱海報式主頁（`#screen-home`）、全屏獅子山左右分欄開局大廳（`#modal-play-lobby`）與群組中樞（`#screen-group`）、暖象牙毛玻璃系列彈窗（含 `#modal-profile` 預載 SDK、`#modal-avatar-picker` 與 `HKProfileSyncBridge` 登入回調銜接）、3D 牌桌 4 家頭像／暱稱 HUD（`#seat-box-{0..3}`）、開局抽風與擲骰過場狀態機（`openingWindDraw`／`openingDice`）與輕量橫幅（`#opening-banner`）、港式麻雀規則引擎、AI 與連線協調（~14,800 行）。
- `pwa/sw.js`：Service Worker（`hkmahjong-pwa-v39`），對 HTML/JS 採 Network-first 並預快取靜態資源（含 `auth-sync.js`、`home-bg.webp` 與 5 張 `assets/avatars/char{1..5}.webp`），明確放行不快取 Firebase/Google OAuth 網域、`/__/auth/`、`/__/firebase/` 及 OAuth 查詢參數回調路徑。
- `pwa/manifest.webmanifest`：PWA 橫向全螢幕安裝清單與圖示設定。
- `pwa/sandbox3d.html`：Three.js 3D 牌桌獨立測試沙盒（已引入 `tiles.js`），用於快速驗證鏡頭、材質、牌牆與碰撞排版。
- `pwa/assets/auth-sync.js`：獨立 ES 模組，內含正式 `FIREBASE_CONFIG`（`crucial-wharf-vtpdm` / `hkmahjong-db` / Google Web OAuth Client ID）、預載 Firebase Modular SDK（Google Auth + Firestore `users/{uid}`）、In-App WebView 攔截引導、零 `await` 同步手勢 `signInWithPopup()`（桌面／iOS Safari）、同源 Google OIDC + `signInWithCredential()`（iOS Standalone PWA，含 `state`/`nonce` 驗證與 bfcache 取消恢復）、結構化 `[HKAuth]` 診斷日誌、跨裝置防遺失合併、1.8s 防抖自動上傳與 `#modal-profile` 三態同步 UI。
- `pwa/assets/avatars/char{1..5}.webp`：5 張內建 Q 版角色頭像靜態資源（256×256 1:1 WebP，分別對應 `preset:char1`～`preset:char5`：紅袍雀神、毛帽發財、西裝東風、紅衣伍萬、紫衣白板）。
- `pwa/assets/home-bg.webp`：主頁、開局大廳、群組中樞及直屏引導遮罩共用之獅子山夕陽全景背景圖（1344×756 WebP）。
- `pwa/assets/table_three.js`：Three.js 真 3D 牌桌渲染器（v38），採全實體視口水平置中透視投影，保留 `setSafeAreaInsets()` 安全區驅動、深胡桃木外桌板、翡翠聚光桌布、`tiles.js` 深墨加權貼圖，並內建開局抽東南西北 3D 洗牌／派發／翻牌動畫、3 粒圓角 3D 骰子精準朝上拋擲與逆時針尋牆金光、3D 牌牆開門缺口對齊及莊家花牌行左側常駐骰子歸位。
- `pwa/assets/three.vendor.js`：離線內嵌版 Three.js 核心函式庫（免外部 CDN）。
- `pwa/assets/table3d.js`：牌山開門位置、逆時針尋牆公式（`computeDiceBreak`）、3D 牌牆開門轉換（`wallMetaTo3DOpen`）、順時針頭牌／逆時針尾牌消耗與實體牌牆中繼資料計算。
- `pwa/assets/tiles.js`：42 種標準港式麻雀牌的向量 SVG 繪製模組（供主頁、大廳、預設玩家頭像、番數表、結算 UI 與 3D 牌桌貼圖共用）。
- `pwa/assets/fantable.js`：《香港麻雀總例》完整番種範例資料與番數說明表。
- `pwa/assets/groups.js`：純真人麻雀群組、累積排行榜、歷史對局與跨裝置雲端合併（`exportCloudSnapshot` / `mergeCloudSnapshot` / `deletedGroups` 刪除標記 / `onStoreChange` 訂閱）之 `localStorage` 資料層。
- `pwa/assets/net.js`：零依賴 MQTT over WSS（含發送失敗重佇列重連容錯）、玩家暱稱（`hkmahjong.playerName.v1`）與裝置 ID（`hkmahjong.clientId.v1`）本機持久化與 `BroadcastChannel` 即時傳輸層。
- `pwa/assets/tactile.js`：WebAudio 動態麻雀落牌與開局洗牌／派牌／擲骰撞擊／尋牆跳點／定莊提示合成音效、iOS 觸覺回饋與標準橫向手勢座標輔助。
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
  - 牌局進度：`roundNumber`, `completedWindHands`, `dealerSeat`, `dice[3]`, `wall[]`, `wallMeta`, `seats[4]`（含各家 `name` 與 `avatar` 欄位，AI 補位配發不重複 `preset:char1`～`char5`）, `phase`（含開局過場 `'openingWindDraw'`、`'openingDice'`）, `activeSeat`, `lastDrawSource`, `opening`（暫態開局動畫資料：`kind`, `windBySeat`, `dealerSeat`, `dice`, `sum`, `offset`, `breakSeat`, `countSeats`, `speed`, `revealed`）
  - 鳴牌與特例：`pendingDiscard`, `pendingRob`, `pendingFlowerDecision`, `justCalledMeld`, `consecutiveKongDraws`, `activeKongSeat`, `lastDiscardSeat/Tile`
  - 互動與計時：`selectedTileId`, `unrevealedTileId`, `slotInTileId`, `handGapAfterIds`, `openingTimer`, `turnDeadlineMs`, `turnTimerTotalMs`, `turnTimerKind`, `claimTimer`, `guestTurnTimer`, `resultModalTimer`, `roundResult`
- **`grpNet` & `mp`（連線狀態）**：群組同步頻道（`syncCode`, `liveRooms: Map`）與房間對戰狀態（`mode: 'offline'|'host'|'guest'`, `roomCode`, `mySeat`, `roomSeats[4]`〔含 `avatar` 於 `lobbySync` 一次同步，高頻 `stateSync` 與存檔快照略過大型 Base64 防膨脹，並隨 `stateSync` 下發房主權威旋轉後之 `opening` 封包〕, `seq`, `lastSyncSeq`, `pendingActionLock`, `syncRetryTimer`）。
- **`localStorage` & Firestore Schema**：
  - 本機鍵：`hkmahjong.groups.v5`（v8，含群組 `updatedAt` 與 `deletedGroups` 墓碑）、`hkmahjong.clientId.v1`、`hkmahjong.playerName.v1`、`hkmahjong.playerAvatar.v1`（向下相容 5 款麻將牌代號 `31|32|33|9|27`、5 款 Q 版角色短代號 `preset:char1`～`preset:char5` 及前端 160×160 壓縮自訂頭像 `data:image/webp|jpeg;base64,...` ≤ 30 KB，無效值安全降級回 `31`）、`hkmahjong.playerBestFan.v1`、`hkmahjong.turnTimeSec` / `popupSpeed` / `showWalls3D`、`hkmahjong.syncMeta.v1`（分區 `updatedAt`、`lastSyncAt`、`dirty`、`cachedAccount`、`linkedClientIds`）。
  - 雲端文件 `hkmahjong-db/users/{uid}`：`{ uid, schemaVersion: 1, updatedAt, profile, bestFan, prefs, linkedClientIds, groups, deletedGroups }`（受已部署之 `firestore.rules` 鎖定僅本人 `uid` 讀寫且禁列舉，內建 ≤ 850 KB 文件體積防呆）。

### Swift 引擎與 WebSocket 伺服器型別
- **Engine**：`TileKind` / `Tile`、`Meld`、`RuleConfig`、`FanType` / `ScoreResult`、`PlayerViewState`、`LegalActions`、`RoundResult`。
- **Server (`Server/src/server.ts`)**：`Room { code, hostPeerId, isPublic, ruleSummary, peers }`、`ConnectedPeer`、`ClientPacket`。

---

## 4. 現有功能與 UI 佈局

### 已完成功能
- **開局抽風定莊＋莊家擲三骰尋牆與骰子歸位（v38，批次一）**：新增 `openingWindDraw`（僅整雀首局觸發，保留原位輪轉莊家：4 張 3D 暗牌圓周洗牌→弧線派發→依序翻面揭曉東南西北→莊家金光與 `#opening-banner` 動態播報並同步刷新 `#seat-box-{0..3}` 與中央風盤）與 `openingDice`（每局觸發：3 粒圓角 3D 骰子程序化三段拋物線彈跳＋三軸旋轉精準朝上對齊 `state.dice[3]`→逆時針金光跳點尋牆 1…S 並對齊 3D 牌牆開門缺口〔無牌牆模式亦相容〕→縮小滑行常駐歸位至當局莊家花牌行左側）；過場期間全面隔離 `turnDeadlineMs`、AI、玩家誤觸與 Guest 指令，依 `popupSpeed` 等比縮放，房主權威旋轉下發 `opening` 封包且搭配 `tactile.js` 6 組開局 WebAudio 合成音效。
- **3D 牌桌 4 家座位 HUD 自訂暱稱與頭像同步（v37）**：移除 `#seat-box-0` 硬編碼 `自家(東)`，於單機／群組／連線模式完整顯示玩家自訂暱稱並新增圓形頭像容器（`.p-avatar-ring`／`.p-avatar-slot`），AI 雀腳自動配發不重複 Q 版角色頭像，連線透過 `lobbySync` 同步完整頭像並於高頻 `stateSync` 省略 Base64 防膨脹。
- **內建 5 款 Q 版角色頭像庫與二級「更換頭像」彈窗（v35–v36）**：精簡 `#modal-profile` 左欄並提供暖象牙毛玻璃二級彈窗 `#modal-avatar-picker`（`z-index: 105`），支援即時圓形預覽、5 款 `tiles.js` 預設麻將牌、5 款內建 Q 版角色頭像（`preset:char1`～`preset:char5`）及自訂圖片上傳（160×160、WebP/JPEG ≤ 30 KB），同步全站與雲端備份。
- **Google 帳號綁定與跨裝置雲端備份同步（v34→v39）**：獨立 `assets/auth-sync.js` 串接 `window.HKProfileAuth` 與 `HKProfileSyncBridge`，連結免費 Starter Tier 專案 `crucial-wharf-vtpdm`（Google 登入、命名 Firestore `hkmahjong-db` 與 5/5 審計安全規則）；已於 GCP OAuth 用戶端授權 `https://davidlailcw.github.io/HKMahjong/`，支援開啟 `#modal-profile` 預載 SDK、桌面與 iOS Safari 零 `await` 同步手勢 `signInWithPopup()`、iOS 主畫面 Standalone PWA 同源 Google OIDC + `signInWithCredential()`（零跨網域 iframe / 第三方儲存隔離）與群組／歷史無損合併。
- **主頁三欄對稱操作列、暖象牙毛玻璃彈窗與真 3D 牌桌（v22–v33）**：全實體螢幕清晰滿版、直屏引導遮罩、144/136 張完整港式麻雀規則引擎、WebGL 3D 牌桌、自動理牌、同牌高亮、思考倒數與跨裝置 MQTT 群組連線。

### PWA 畫面區塊結構（`pwa/index.html`）
1. **`#screen-home`**：全實體螢幕清晰滿版極簡橫屏主頁（三欄對稱操作列：教學／設置｜翡翠開局｜暖象牙玩家資訊卡）。
2. **`#screen-group`**：全屏獅子山暖象牙雙欄群組中樞（積分榜／成員／戰績＋即時牌桌／已保存對局／開桌）。
3. **`#screen-room`**：4 人房間大廳（座位、準備狀態、AI 補位與倒數）。
4. **`#screen-game`（真 3D 牌桌）**：`#webgl-table-root`、`.hud-tl-wrap`、`#seat-box-{0..3}`（門風章＋圓形頭像＋暱稱／分數）、`.left-tool-dock`、`#opening-banner`、`#calli-action-wrap`。
5. **全域覆蓋與彈窗**：`#portrait-rotate-guard`（`z-index: 9999`）、`#toast-bar`（`z-index: 120`）、`#modal-avatar-picker`（`z-index: 105`）、`#modal-profile`（`z-index: 96`）、`#modal-play-lobby`（`z-index: 90`）、其餘暖象牙毛玻璃彈窗與 `#modal-result`。

---

## 5. 最近改動與待辦／已知問題

### 最近 5 次重要變更
1. **`70ed4ae`（v39，修復 iPhone Safari 與主畫面 Standalone PWA Google 登入失效）**：透過免費 Starter Tier `gcloud alpha firebase auth providers enable` 為 Google Web OAuth 用戶端補上 `https://davidlailcw.github.io/HKMahjong/` 授權重新導向 URI；改寫 `auth-sync.js` 移除跨網域 `signInWithRedirect()` 降級，新增 `preload()` 與零 `await` 同步手勢 `signInWithPopup()`（修復 iOS Safari 手勢遺失），iOS Standalone PWA 全面改走同源 Google OIDC (`response_type=id_token`) + `signInWithCredential()`（附 `state`/`nonce`/`aud`/`exp` 驗證、`localStorage` 防進程重啟遺失、立即清除 `#id_token`、`HKProfileSyncBridge.onAuthReturn` 自動開啟並刷新 `#modal-profile`、`pageshow`/`visibilitychange` 取消恢復與結構化 `[HKAuth]` 診斷日誌）；更新 `index.html` 開窗預載與 `?v=39`，並將 `sw.js` 升版至 `hkmahjong-pwa-v39` 放行 OAuth 回調查詢參數。
2. **`074757d`（v38，批次一：開局抽風定莊＋莊家擲三骰尋牆與骰子歸位）**：於 `table3d.js` 新增 `computeDiceBreak`／`wallMetaTo3DOpen` 並修正 `table_three.js` 3D 牌牆開門缺口對齊；實作 `openingWindDraw` 與 `openingDice` 狀態機、4 張 3D 風牌洗牌派發翻牌與莊家金光、3 粒圓角 3D 骰子精準朝上彈跳＋逆時針尋牆跳點金光（相容 `showWalls3D` 關閉）＋常駐莊家花牌行左側歸位、`tactile.js` 6 組開局音效、`#opening-banner` 動態播報、房主權威旋轉 `stateSync` 與計時／AI／誤觸隔離；升版 `sw.js` 至 `hkmahjong-pwa-v38`。
3. **`3282d80`（v37）**：修補 `#screen-game` 3D 牌桌 `#seat-box-{0..3}` 未顯示自訂暱稱與頭像問題，移除 `自家(東)` 硬編碼並新增圓形頭像框，為 AI 配發不重複 Q 版頭像並支援連線頭像同步（`sw.js` `v37`）。
4. **`67f023f`（v36）**：新增 5 張 `256×256` WebP Q 版角色頭像（`preset:char1`～`preset:char5`）與 `#modal-avatar-picker` 橫排和小視口防呆（`sw.js` `v36`）。
5. **`6ceced9`（v35）**：重構 `#modal-profile` 並新增二級「更換頭像」彈窗 `#modal-avatar-picker`，支援 5 款預設麻將牌與自訂圖片 `<canvas>` 1:1 裁切壓縮（`sw.js` `v35`）。

### 待辦與已知注意事項
- **批次二（開局配牌演出）**：本批次保留擲骰後既有瞬間配牌銜接，待批次二替換為逐棟開牌與跳牌動畫。
- **下一批次介面重構**：`#screen-room`（房間大廳）與 `#modal-result`（結算面板）仍維持早期深綠風格，待統一升級暖象牙毛玻璃主題。
- **單檔體積與左側工具列預留項**：`pwa/index.html` 約 14,800 行，後續可評估持續拆出獨立 CSS/引擎模組；`.left-tool-dock` 的 `.dock-expand-arrow` 仍為預留位。
- **PWA 與原生 iOS 進度差異**：近期 v14–v39 視覺、群組、開局過場與雲端同步迭代集中於 `pwa/`，iOS 原生 SwiftUI 介面仍維持前期架構。
