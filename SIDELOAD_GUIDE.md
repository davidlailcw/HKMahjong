# 無 Mac 安裝指南：GitHub 雲端編譯 `.ipa` 並安裝至 iPhone

完全不需要 Mac 或付費 Apple Developer 帳號，只要一台 **Windows 電腦** ＋ **免費 GitHub 帳號** ＋ **免費 Apple ID**，就能把原生《港式麻雀》裝進 4 部 iPhone，在飛機上無網路直連對戰！

---

## 第一步：將專案推上 GitHub（自動觸發雲端 Mac 編譯）

1. 在 GitHub 建立一個新 Repository（建議設為 **Public** 可享無限免費 macOS 編譯時數；Private 帳號亦含每月免費額度）。
2. 將 `HKMahjong` 資料夾推送至 `main` 分支：
   ```bash
   cd HKMahjong
   git init -b main
   git add .
   git commit -m "Initial HKMahjong iOS app"
   git remote add origin https://github.com/<你的帳號>/<你的Repo名稱>.git
   git push -u origin main
   ```
3. 打開 GitHub 網頁 → 點選上方 **Actions** 分頁 → 點入 **Build iOS IPA (HKMahjong)**：
   - 雲端 Mac 會先自動執行 `HKMahjongEngine` 全部《香港麻雀總例》單元測試。
   - 測試通過後自動編譯 Release 版 `.app` 並打包成 `HKMahjong-iOS.ipa`（約 2–3 分鐘）。
4. 完成後捲到頁面最下方 **Artifacts**，點擊 **`HKMahjong-iOS-IPA`** 下載並解壓，即可取得 **`HKMahjong-iOS.ipa`**！

*(你也可以隨時在 Actions 頁面點 **Run workflow** 手動重新編譯；若日後購買了付費 Apple Developer 帳號並想啟用 Game Center，可在手動觸發時勾選 `enable_game_center`。)*

---

## 第二步：用 Windows 電腦將 `.ipa` 安裝到 iPhone（Sideloadly）

1. 在 Windows 電腦安裝 Apple 官方 **iTunes** 與 **iCloud**（請從官網下載傳統安裝版，而非 Microsoft Store 版）。
2. 下載免費簽章安裝工具 **[Sideloadly](https://sideloadly.io/)** 並開啟。
3. 用 USB 傳輸線將 iPhone 連接 Windows 電腦，並在 iPhone 點選「**信任這部電腦**」。
4. 在 Sideloadly 介面：
   - 將下載好的 **`HKMahjong-iOS.ipa`** 拖入左側 IPA 圖示。
   - **Apple ID** 欄輸入你的免費 Apple ID。
   - 按下 **Start**（首次需輸入 Apple ID 密碼與 6 位數雙重認證碼；Sideloadly 會自動用免費個人憑證重簽並安裝至 iPhone）。
5. **在 iPhone 啟用 App（只需做一次）**：
   - 開啟 **設定 → 私隱與保安 → 開發者模式**（開啟並依提示重新開機）。
   - 開啟 **設定 → 一般 → VPN 與裝置管理** → 點選你的 Apple ID 憑證 → 按「**信任**」。
   - 返回桌面即可點開《港式麻雀》紅中圖示開打！

*(註：免費 Apple ID 簽章的有效期為 7 天，且每台電腦可同時間為多部 iPhone 簽裝；Sideloadly 支援同 Wi-Fi 自動續簽。)*

---

## 第三步：飛機上 4 部 iPhone 無網路連機最佳設定

1. 4 部 iPhone 全部開啟 **飛行模式**，然後**手動把「Wi-Fi」與「藍牙」都打開**（不要連任何 Wi-Fi 路由器，這樣 iOS 會自動啟用 5 GHz 點對點直連 AWDL，延遲低於 20ms）。
2. 4 部手機皆關閉 **低電量模式**，首次進入遊戲允許「藍牙」與「區域網絡」權限。
3. 坐中間的雀友選 **藍牙 / 區域網 → 建立牌檯（房主廣播）**，其餘 3 人選 **搜尋並加入附近牌檯**。
4. 若途中有人誤鎖屏或訊號斷線：
   - 閒家會自動背景重連，15 秒內保留座位，超過 15 秒先由 AI 暫代，回來即秒接回原座位。
   - 萬一連房主都手滑關閉 App，重開主選單直接按金色 **「恢復上次未完成牌局」**，原雀友會自動連回續打，分數與牌河完整保留。
