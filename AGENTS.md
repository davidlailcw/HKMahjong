# HKMahjong Agent Guidelines

## 專案狀態自動同步規則（強制執行）

每次完成功能開發、UI 修改或 Bug 修復後，必須同步更新根目錄的 `PROJECT_SYNC.md`，並透過已建立的 Google Drive 同步方式，將最新版本更新覆蓋到 Google Drive 的 `ProjectSync/PROJECT_SYNC.md`。

### `PROJECT_SYNC.md` 維護規範
- **行數限制**：全文嚴格控制在 **200 行以內**（建議 120–170 行），保持精簡高資訊密度。
- **固定 5 大區塊**：
  1. 技術棧與架構（框架、狀態管理、樣式、部署方式）
  2. 完整檔案樹與職責（每檔 1 句話說明用途，略過 `node_modules`、`dist`、`.git`）
  3. 核心資料結構與狀態（關鍵 State、型別、Storage/API Schema）
  4. 現有功能與 UI 佈局（已完成功能與畫面區塊結構）
  5. 最近改動與待辦／已知問題（最近 5 次重要變更與未完成項目）
- 每次更新時同步刷新頂部的「最後更新日期、commit hash 與版本號」。

### Google Drive 同步方式（`gdrive` CLI）
- **目標資料夾**：Google Drive `ProjectSync`（Folder ID：`1J6VYz0sWvd68NFyZyc_w5P7wsPZkA61e`）
- **目標檔案**：`ProjectSync/PROJECT_SYNC.md`（File ID：`1l9u0H7ZnLdDFOYIlJKHnNAO5xnKwV1Mp`）
- **原地覆蓋更新指令**（保留既有 File ID、連結與權限）：
  ```bash
  gdrive mutate update 1l9u0H7ZnLdDFOYIlJKHnNAO5xnKwV1Mp ./PROJECT_SYNC.md --mime-type "text/markdown"
  ```
- **檢查連線狀態**（若更新失敗可先確認）：
  ```bash
  gdrive auth status
  ```
- 若既有 File ID 不存在（例如檔案曾被手動刪除重建），請先以 `gdrive readonly ls 1J6VYz0sWvd68NFyZyc_w5P7wsPZkA61e` 查詢或重新上傳至該資料夾，並同步更新本檔記錄的 File ID。
