# 港式麻雀 iOS（HKMahjong）

依據 **香港麻雀協會《香港麻雀總例》** 打造的原生 iOS SwiftUI 港式麻雀遊戲，支援 **藍牙／區域網對戰**、**網上房間碼／大廳對戰**、**Apple Game Center 對戰** 及 **單機智能 AI 練習**。

---

## 核心規則實作（香港麻雀總例）

- **雙模式切換**：
  - **花牌規則（144 張）**：支援正花（門風花）、無花、一台花、小花糊（7 花）、大花糊（8 花）、輪流補花與「閒家起手七隻花」特例。
  - **無花規則（136 張）**：啟用「門前清」一番。
- **起糊與封頂**：三番起糊、十番例牌上限、完全複合原則、自動選取最高番數解讀、**100/底半辣上**分數換算表（3 番 32 / 16×3 至 10 番 512 / 256×3）。
- **完整番種**：平糊、門風花、無花、一台花、自摸、三元牌、門風／圈風（重疊計兩番）、花么（加計對對糊）、搶槓、槓上自摸（補花狀態重設）、海底撈月、門前清、混一色、對對糊、小三元（實計 5 番）、小花糊、大三元（實計 8 番）、清一色，以及全套十番例牌（全番子、小四喜、大四喜、坎坎糊、十八羅漢、清么九、天糊、地糊、十三么、槓上槓自摸、九子連環、大花糊）。
- **嚴格牌例執行**：
  - **包牌規則**：十二章包（張張包）與大三元包（包後不包先；暗槓不觸發；槓後自摸不用包）。
  - **搶槓當自摸**：開槓者獨付 3× 自摸分並取代原有包牌責任；十三么可搶暗槓。
  - **鳴牌優先序**：食糊 > 碰／大明槓 > 上（只可上上家；上／碰後不可即時開槓；暗槓四張全部公開）。
  - **食換（偷張）禁止** 與 **蘇州過後無艇搭（同巡過水禁食跟張）**。
  - **輪莊與連莊**：初賽標準四圈 16 局無連莊，可切換決賽模式（莊家食糊連莊、流局永不連莊）。

---

## 專案結構

```text
HKMahjong/
├── HKMahjong.xcodeproj/          # 直接用 Xcode 開啟的 iOS 專案
├── project.yml                   # XcodeGen 設定檔（可選用 xcodegen generate 重新生成）
├── Packages/
│   └── HKMahjongEngine/          # 純 Swift 遊戲引擎、計分系統、AI 與 XCTest 單元測試
│       ├── Sources/HKMahjongEngine/
│       └── Tests/HKMahjongEngineTests/
├── HKMahjongApp/                 # iOS SwiftUI App
│   ├── Networking/               # MultipeerConnectivity / GameKit / WebSocket / RoomCoordinator
│   ├── Views/                    # 翡翠牌桌、手繪向量麻雀牌、大廳、結算、香港麻雀總例參考
│   ├── Info.plist                # 藍牙、區域網絡、Bonjour (_hkmj-p2p) 與橫向畫面權限
│   └── HKMahjong.entitlements    # Game Center 權限
└── Server/                       # Node.js + TypeScript 網上對戰房間 WebSocket 伺服器
```

---

## 開始使用（macOS + Xcode）

### 1. 執行 iOS App 與引擎測試
1. 在 macOS 開啟 `HKMahjong/HKMahjong.xcodeproj`（需要 Xcode 15.4+、iOS 17+）。
2. 在 **Signing & Capabilities** 選擇你的 Apple Developer Team。
3. 執行引擎單元測試：`Cmd + U`（或於 `Packages/HKMahjongEngine` 執行 `swift test`）。
4. 選擇 iPhone／iPad 實機或模擬器按 `Cmd + R` 執行。

### 2. 藍牙／區域網對戰（MultipeerConnectivity）
- 建議使用兩部或以上實體 iPhone／iPad（模擬器無實體藍牙）。
- 首次開啟請允許「藍牙」與「區域網絡」權限。
- 一位玩家按「藍牙 / 區域網 → 建立牌檯」，其他玩家按「搜尋並加入附近牌檯」即可免互聯網連線（不足 4 人可自動由 AI 補位）。

### 3. 網上對戰
- **方式 A — Apple Game Center**：在 Xcode 開啟 Game Center capability 並在 App Store Connect 建立對應 Bundle ID 後，即可直接使用系統內建好友邀請與自動配對。
- **方式 B — 自建 WebSocket 房間伺服器**：
  ```bash
  cd HKMahjong/Server
  npm install
  npm run build
  npm start        # 預設監聽 ws://0.0.0.0:8080（健康檢查 /health）
  ```
  在 iOS App 主選單點選「玩家設定」輸入伺服器網址（例如 `ws://<你的電腦IP>:8080` 或部署後的 `wss://your-domain.com`），即可使用 6 位房間碼、公開大廳或快速配對開檯。

---

## 規則版權聲明

本遊戲內建牌例參考自香港麻雀協會《香港麻雀總例》（版權所有 © 2025 香港麻雀協會）。如用於公開賽事，請依總例規定向香港麻雀協會申請借用。
