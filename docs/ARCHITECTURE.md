# 架構

## 整體

```
iPhone 主畫面 App（index.html，GitHub Pages）
  │  localStorage：events、settings　IndexedDB：本機快照、Face ID 包裹金鑰
  │  sw.js：推送通知、離線開啟
  │
  ├─ POST {key, events} ───────────▶ Google Apps Script（server/Code.gs，使用者自己的 Google 帳戶）
  │                                     ├─ Drive：my-calendar-data.json（全部紀錄）
  │                                     ├─ Drive：my-calendar-backups/（每日、每週、每月快照）
  │                                     ├─ Google 日曆雙向同步
  │                                     └─ 每 5 分鐘 pushTick() ──▶ Apple／Google 推送服務 ──▶ sw.js
  ├─ AI（DeepSeek 等，金鑰只存裝置）
  └─ Scriptable 小工具（GET 讀取同一份資料）
```

## 建置方式

App 是單一檔案，方便 iPhone 主畫面使用、離線開啟及版本偵測（App 讀取網上的 `APP_VERSION` 判斷是否要更新）。原始碼按功能分成多個檔案，由 `scripts/build.mjs` 依檔名次序組合：

- `src/app/*.js` 串連後放入同一個 IIFE，共用同一個作用域。檔名的三位數字決定次序；頂層程式按次序執行，函式宣告會提升，所以只在執行期間被呼叫的函式可以放在較後的檔案。
- 純邏輯檔（`260-safety.js`、`310-review-core.js`）不可存取 DOM 或 App 狀態，單元測試以 `tests/helpers/app.mjs` 直接載入。
- `server/Code.gs` 及 `widget/calendar-widget.js` 以文字範本嵌入 App，使用者按「複製」時代入自己的同步密碼（`__KEY__` 等佔位符）。
- 示範版（`dist/demo.html`）把 `DEMO` 設為真，並使用另一組 `localStorage` 鍵。

## 資料安全網

| 層 | 內容 | 位置 | 保留 |
|---|---|---|---|
| 本機每日快照 | 每日首次開啟或同步後 | IndexedDB `mycal/snaps` | 14 份 |
| 本機操作前快照 | 還原、匯入、AI 刪除、同步大量刪除（≥10 項）前 | 同上 | 10 份 |
| 雲端自動快照 | 每日第一次寫入前的檔案 | Drive `my-calendar-backups/` | 最近 14 日每日、12 週每週、12 個月每月 |

還原（`planRestore`）以「新修改」寫回：恢復、移除或改回的紀錄 `updatedAt` 設為現在，經正常同步傳到雲端及其他裝置；不會改動備忘錄及 Google 日曆連接設定。AI 一次刪除三項或以上要先確認。

## 推送通知

- 伺服器第一次需要時產生 VAPID 金鑰（P-256，私鑰只存在 Apps Script 指令碼屬性）。
- 訂閱資料（推送網址、加密公鑰、偏好、時區）存在指令碼屬性，不入日曆資料檔。
- `pushTick()` 每 5 分鐘計算到期通知（`pushPlan_`，補發 30 分鐘內錯過的），同一通知只發一次。
- 內容以 RFC 8291（aes128gcm）加密，VAPID 以 RFC 8292（ES256，RFC 6979 決定性簽署）。Apps Script 沒有橢圓曲線及 AES-GCM，所以以 BigInt 自行實作；單元測試以 Node 標準加密庫交叉驗證。

## 備忘錄加密（第 2 版：信封加密）

```
主密碼 ──PBKDF2 310k──▶ KEK₁ ─┐
救援碼 ──PBKDF2 100k──▶ KEK₂ ─┼─ AES-GCM 包裹 ─▶ 資料金鑰 DEK（隨機 256 位元）──▶ 每項內容 AES-GCM
Face ID ─WebAuthn PRF─▶ KEK₃ ─┘（只存本機）
```

更改主密碼只重新包裹 DEK；第 1 版（內容直接以主密碼金鑰加密）於解鎖時以原金鑰作 DEK 自動升級，內容毋須重新加密。

## 每週回顧

`reviewStats()` 計算本週完成行程、時數、運動、清單、成就、目標步驟、停滯目標（14 日無進展）及下星期概況。使用者按「用 AI 撰寫」才會把統計、目標及步驟名稱傳給 AI；結果存為 `cfg:'review'` 紀錄。建議可一鍵排入日曆，行程與目標步驟以 `gl`／`gs` 連結，完成狀態雙向同步。

## 介面設計（簡潔版）

- 目標：打開即見今日要做的事；裝飾減到最少。
- 顏色全部經 token（`src/styles/010-base.css`），深色為預設，淺色及跟隨 iPhone 可在設定頁「外觀」選擇。舊樣式檔的寫死顏色已轉為 token（`color-mix`），`900-clean.css` 最後覆蓋版面細節。
- 分類色資料不變，顯示時由 `cv()` 對應到 `--k0`…`--k6`，因此深淺兩套主題都清楚。
- 字體用系統字體，不再從 Google Fonts 載入，離線亦一致。

## 重複事項

- 不在顯示時即時計算，而是把每一次寫成一般事項（確定性 id、`updatedAt` = 系列版本），所以小工具、推送通知、Google 日曆、AI、統計全部毋須特別處理。
- 系列只產生今日起 8 週，每日自動延伸；使用者改過的每一次不會被系列覆蓋；單次刪除記錄在系列，墓碑過期亦不會重生。
- 上課時間表是 `tt` 系列：假期自動暫停，不算待辦。

## Siri 加事項

- 捷徑直接呼叫同步伺服器（`?act=siri`），不用打開 App；伺服器可選用 AI（金鑰只存於使用者自己的 Apps Script 指令碼屬性）理解日期，否則加入今日待辦。

