# 我的日曆

iPhone 主畫面使用的個人日曆網頁 App：以 AI 輸入行程、重複事項及上課時間表、全 App 搜尋、Siri 加事項、Google Drive 跨裝置同步、Google 日曆雙向同步、清單、優惠券、健身紀錄、人生規劃、加密備忘錄、推送通知及 Scriptable 主畫面小工具。

網址：https://bonho513.github.io/my-calendar/

## 專案結構

```
src/
  index.html          頁面骨架（<head>、佔位符）
  styles/NNN-*.css    樣式，按功能分檔，依檔名排序組合
  markup/NNN-*.html   底部表單及頁面結構
  app/NNN-*.js        App 程式，按功能分檔，依檔名排序組合成一個 IIFE
server/Code.gs        Google Apps Script 同步伺服器（App 內「複製伺服器程式碼」的來源）
widget/calendar-widget.js  Scriptable 小工具範本
sw.js                 Service Worker（推送通知、離線開啟）
manifest.webmanifest  主畫面 App 設定
icons/                App 圖示
scripts/build.mjs     組合原始檔 → index.html（部署檔）及 dist/demo.html（示範版）
tests/unit/           單元測試（Node 內建 test runner，毋須安裝套件）
tests/e2e/            端對端測試（Playwright，真正的 App 配合以 Node 執行的真正伺服器程式）
```

根目錄的 `index.html` 是建置結果，由 GitHub Pages 直接發佈。**不要直接修改它**，請修改 `src/` 後執行建置。CI 會檢查兩者一致。

## 開發

```
node scripts/build.mjs                 # 建置 index.html 及 dist/demo.html
node --test "tests/unit/*.test.mjs"    # 單元測試
pip install playwright pytest && python -m playwright install chromium
python -m pytest -q tests/e2e          # 端對端測試
python -m http.server 8765             # 本機預覽 http://localhost:8765/index.html
```

發佈新版：修改 `package.json` 的 `appVersion`（格式 `YYYY.MM.DD-n`）→ 建置 → 測試 → 推送到 `main`。iPhone 上的 App 會偵測到新版本號並自動重新載入。

## 私隱及安全

此 repo 為公開。AI 金鑰、同步密碼、Apps Script 網址只存在使用者裝置，絕不寫入程式碼、測試或文件。詳見 [CLAUDE.md](CLAUDE.md) 及 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。
