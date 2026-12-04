# 我的日曆（my-calendar）

個人日曆 PWA，主要在 iPhone 主畫面使用。原生 JavaScript、無外部套件；原始碼按功能分檔，建置成單一檔案 `index.html`，託管於 GitHub Pages：https://bonho513.github.io/my-calendar/

## 原始碼及建置

- `src/app/NNN-*.js`（App 程式）、`src/styles/NNN-*.css`、`src/markup/NNN-*.html`、`src/index.html`（骨架）、`server/Code.gs`（Apps Script 伺服器）、`widget/calendar-widget.js`（Scriptable 範本）、`sw.js`、`manifest.webmanifest`、`icons/`。
- `node scripts/build.mjs` 依檔名次序組合成根目錄的 `index.html`（部署檔）及 `dist/demo.html`（示範版）。**不要直接修改根目錄的 `index.html`**；CI 用 `--check` 檢查兩者一致。
- `src/app/*.js` 串連後在同一個 IIFE 內執行，共用作用域。頂層程式依檔名次序執行，所以新檔案的頂層程式不可呼叫較後檔案的 `const`／`let`；只在執行期間呼叫的函式則沒有限制。新功能加新檔案（例如 `330-xxx.js`），開機呼叫加在 `990-boot.js`。
- 純邏輯放獨立檔案（例如 `260-safety.js`、`310-review-core.js`），不可存取 DOM 或 App 狀態，以便單元測試直接載入。

## 測試

- `node --test "tests/unit/*.test.mjs"`：單元測試，毋須安裝套件。`tests/helpers/gas.mjs` 在 Node 模擬 Apps Script（Utilities、DriveApp、PropertiesService 等）載入真正的 `server/Code.gs`；加密功能以 Node 標準加密庫交叉驗證。
- `python -m pytest -q tests/e2e`：Playwright 端對端測試。`tests/helpers/gas-server.mjs` 以 HTTP 提供真正的伺服器程式，測試把 `script.google.com` 轉駁到本機；AI 回應以攔截模擬。Face ID 以 Chrome 虛擬驗證器（PRF）測試。
- GitHub Actions（`.github/workflows/ci.yml`）每次推送都會執行以上全部測試。

## 部署

- 推送到 `main` 即自動部署（GitHub Pages，根目錄）。
- **每次修改都要更新 `package.json` 的 `appVersion`**（格式 `YYYY.MM.DD-n`），建置時寫入 `APP_VERSION`。App 會定時讀取網頁上的版本號，不同即自動重新載入；不更新版本號，使用者的 iPhone 不會取得新版。
- Google Apps Script 伺服器**不會**隨推送更新。修改 `server/Code.gs` 後要提高 `SERVER_VERSION` 及 App 的 `SERVER_LATEST`（`280-server.js`），設定頁會提示使用者更新；使用者在 Apps Script 貼上新程式碼、執行一次 `setup`（授權），再「管理部署作業 → 編輯 → 新版本」。

## 機密資料（絕對不可寫入此 repo）

此 repo 為公開。DeepSeek API Key、同步密碼、Apps Script 網址只存在使用者裝置的 `localStorage`（於 App 設定內輸入）。不要把任何金鑰寫入程式碼、範本、測試或此檔案。

## 架構

- 狀態：`events`（陣列，`localStorage` 鍵 `cal.events`）與 `settings`（`cal.settings`）。`persist()` 儲存事項，`saveSettings()` 儲存設定，`scheduleSync()` 排程同步。
- `render()` 依 `view` 重繪；今日頁由 `renderTodo()` 組成（進度卡 → 健身卡 → 清單卡 → 逾期 → 今日 / 明日 / 後續待辦）；`renderChat()` 繪畫 AI 頁。
- 記事及優惠券：今日頁 `noteCard()`、底部表單 `#ovNotes`（列表、搜尋、篩選）及 `#ovNote`（編輯）。點擊由 document 層的 `data-nt*` 處理器統一處理。
- 健身打卡（2026-12-01 起）：不再讀取位置（`geoAutoCheck()` 停用、`settings.geoAuto` 固定為 false）。今日頁健身卡顯示 `gymName()`（`settings.gymName`，預設「耀晉健身房」，經 `cfg-prefs` 同步），點「開始健身」由 `wkStart()` 建立 `wkLive` 行程，「結束健身」由 `geoEnd()` 結束。舊的地點設定及捷徑自動化程式碼仍保留，但介面已隱藏。
- 健身日曆：底部表單 `#ovFit`，`openFit()` / `renderFit()`，由今日頁健身卡及概覽「運動習慣」的 `data-fitcal` 按鈕開啟。是否算作健身由 `isWorkout(e)` 判斷（運動分類，並且有打卡、已完成或有動作紀錄）；顏色深淺按組數或時數。
- 點擊以主委派處理器（`data-*` 屬性）分派；底部表單為 `.overlay > .sheet`，以 `openOv('#id')` / `closeOv(el)` 開關。
- 新功能慣例：CSS、HTML 表單及 JS 各自加新檔案於 `src/styles`、`src/markup`、`src/app`，檔頭以 `/* ---------- 名稱 ---------- */` 標示。

### 事項資料（`events` 內）

一般事項：`{id, title, date:'YYYY-MM-DD', allDay, start, end, location, notes, color, done, updatedAt, deleted?}`。`live()` 只回傳未刪除且非設定紀錄的事項。

附加欄位：
- 健身紀錄：`wk:[{n, s:[{w, r, t}]}]`、`wkAt`；地點打卡：`geo`、`geoOut`、`geoSeen`、`wkLive`。
- Google 日曆：`gcId`、`gcKey`、`gcAt`、`gcPushed`、`gcRec`（重複事項，App 內唯讀）、`src:'gcal'`。
- 清單連結：`li`（清單事項 id）；由清單產生的日曆事項 id 為 `'ev-' + 事項 id`。

設定紀錄（有 `cfg` 欄位，會經雲端同步，但不顯示於日曆，亦不推送到 Google）：
- `cfg-holidays`：`{cfg:'holidays', list:[{id, name, date, end?, yearly, type:'ph'|'comp'|'own'}]}`
- `cfg-gcal`：`{cfg:'gcal', on, tz}`
- `cfg-prefs`：可跨裝置同步的設定（健身地點 `places`、每日簡報、提醒、AI 模型），由 `prefsReconcile()` 處理；API Key、Apps Script 網址及同步密碼不會放入。新裝置未同步前不會用預設值覆蓋雲端設定。
- 清單：`{id:'ls-…', cfg:'list', name, order, updatedAt}`
- 清單事項：`{id:'li-…', cfg:'li', list, text, cat, catSrc, done, doneAt, due, note, order, updatedAt}`（用 `due` 而非 `date`，小工具會忽略）。`cat` 是 `CATS` 的索引（0–6），`catSrc` 為 `'auto'`（關鍵字判斷）、`'ai'`（AI 判斷）或 `'user'`（使用者指定，永不自動覆蓋）。`listReconcile()` 在每次 `render()` 開頭，按 `updatedAt` 較新者雙向同步清單事項與日曆事項（包括分類顏色；日曆事項的 `licat` 記錄顏色來自哪個分類）。

### 重複事項及上課時間表（`330-series.js`）

- 系列記錄：`{id:'sr-…', cfg:'sr', title, allDay, start, end, location, notes, color, freq:'d'|'wd'|'w'|'m', iv:1|2, days:[0–6，JS getDay], from, until, skipHol, tt, ex:[日期], rv, updatedAt}`。
- 每一次是一般事項：id `'sv-' + 系列 id 去掉 'sr-' + '-' + yyyymmdd`（確定性，各裝置產生相同 id），欄位 `sr`（系列 id）、`srv`（產生時的系列 `rv`）。`srReconcile()` 在 `render()` 開頭產生今日起 `SR_AHEAD`（56）日；月曆或週曆看得較遠時 `srEnsure()` 延伸。
- 產生的事項 `updatedAt = 系列 rv`，所以各裝置版本相同；使用者改動（較新）一定勝出。只有「原樣」（未完成、沒有 `srx`）的每一次會跟系列更新或清除。
- 單次修改：設 `srx:1`。單次刪除：日期記入系列 `ex`（墓碑過期後亦不會重生）。因假期暫停而刪的墓碑有 `srh:1`，假期取消後恢復。
- 「改這次及之後」（`srEditFrom`）：日期在今日之後就分拆（舊系列 `until` 改為前一日，新系列由該日開始）；今日或以前就原地更新（今日起生效）。「刪除這次及之後」（`srDeleteFrom`）改 `until`，由開始日刪除則整個系列刪除。
- 上課（`tt:1`，`#ovTT` 上課時間表，每節一個系列，`skipHol` 預設開）：沒有勾選、不計入完成進度（`isTask()`）、逾期、每週回顧；今日頁 `ttLine()` 顯示「上緊／下一節」，完結後收入「已上 n 節」；明日只顯示「n 節課」一行；「之後」不列課堂，其他重複事項只列下一次。
- 大量刪除安全網不計算有 `sr` 的墓碑。AI 動作 `repeat`（建立系列）、`repeat_stop`（這次及之後刪除）；AI 對話只看到重複事項最近兩星期的每一次（附 `repeat` 規則文字）。

### 搜尋（`340-search.js`、`#ovSearch`）

- 頂部放大鏡開啟，只在本機搜尋：行程（標題、地點、備註）、清單事項、記事及優惠券、人生規劃（目標、步驟、成就）。空格分隔多個字詞，全部符合才算。
- 行程未來的排先（近到遠），之後是過去（近到遠）；重複事項每個系列只列一次。點選結果直接開啟編輯畫面。

### Siri 加事項（`350-siri.js`、`#ovSiri`、伺服器第 5 版）

- 捷徑：「要求輸入」→「URL 編碼」→「文字」（`同步網址?act=siri&key=同步密碼&text=` + 已編碼文字）→「取得 URL 的內容」→「朗讀文字」。伺服器 `siri_()` 即時寫入雲端並回覆一句。
- 「用 AI 理解日期及時間」：App POST `{act:'aikey', ai:{k,b,m}, tz}`，伺服器存於指令碼屬性 `ai`（`ai:null` 刪除）。沒有啟用時加入今日全日待辦。重複句子只寫系列記錄，App 開啟時產生每一次。
- Siri 加入的記錄有 `via:'siri'`，同步後 `siriNotice()` 以本機 `cal.siriSeen` 提示一次。

### 自動分類

- `classify(text)` 以關鍵字規則（優先次序：截止 → 健康 → 運動 → 學習 → 工作 → 生活）即時判斷，找不到回傳 -1。
- `aiClassify()` 在背景以 AI 修正：清單事項中 `catSrc` 不是 `'ai'`/`'user'` 的，以及帶 `cq:1`（新增時關鍵字判斷不到）的日曆事項。AI 回答「其他」時不會覆蓋關鍵字已判斷的結果。
- 新增行程的編輯器在使用者未手動選分類前，會隨輸入自動選分類（`catAuto`）。

### AI 助手

- `chatPrompt()` 提供行程及清單內容；AI 回傳 `{reply, actions}`，動作有 `add`、`update`、`delete`、`todo`（加入清單）、`todo_done`（完成清單事項）。`applyActions()` 執行並回傳結果，`undo()` 可撤銷。
- 介面：`aiHead()`（連接狀態）、`aiWelcome()`（今日概況及建議）、`resCard()`（結果卡片）。

### 記事及優惠券

- 記事紀錄：`{id:'nt-…', cfg:'note', kind:'coupon'|'note', title, value, code, exp, body, pin, cal, used, usedAt, created, updatedAt}`（用 `exp` 而非 `date`）。
- `cal` 為真且有 `exp` 的優惠券，會由 `ntReconcile()` 建立全日事項 `'ev-' + 記事 id`（欄位 `nt`，生活分類），完成狀態與 `used` 雙向同步；這類事項不會列入逾期。
- 「貼上文字自動填寫」先用 AI（`ntParseAI`），失敗時用 `ntParseLocal()` 的規則。AI 對話動作另有 `note` 及 `note_used`。
- 優惠券遍及全 App：月曆格子、日程列（`ntEvRow` / `ntTdRow`，點選開優惠券而非行程編輯器）、行程及清單事項按商戶名稱配對相關優惠券（`ntMatchText` / `ntChip`）、行程編輯器（`#fCoupons`）、概覽（`ntStatsCard`，按優惠內容估算節省金額）、AI 歡迎頁、每日簡報及明日預告。今日頁的待辦列表不列出優惠券到期事項（由記事卡顯示）。

### 人生規劃

- 目標：`{id:'gl-…', cfg:'goal', title, area, hz:'y1'|'y3'|'y5'|'life', due, why, steps:[{id,t,done,doneAt}], status:'active'|'done', doneAt, created, order, updatedAt}`。
- 成就：`{id:'ac-…', cfg:'ach', title, date, area, note, updatedAt}`。「我的足跡」由成就及已達成的目標合併顯示（`lfFeed()`），不會複製紀錄。
- 範疇 `LF_AREAS`：事業、學習、健康、財務、家庭、人際、興趣、旅遊。入口是今日頁 `spaceTiles()` 的方塊，介面在 `#ovLife`、`#ovGoal`、`#ovAch`。
- AI 對話動作 `achieve`（記錄成就）及 `goal`（新增目標，可附步驟），只寫入；人生規劃內容不會放入 AI 對話提示（使用者已獲告知），不可改為傳送。
- 每週回顧（`310-review-core.js`、`320-review.js`、`#ovReview`）：`reviewStats()` 本機計算；只有使用者按「用 AI 撰寫」才會傳送本週統計、目標及步驟名稱（介面已註明），結果存為 `{id:'rv-<週一>', cfg:'review', week, ai:{summary,wins,stuck,next}, note, stats}`。今日頁於星期日 18 時後及星期一、二顯示提示（`reviewBanner()`）。
- 目標步驟排期：`goalSchedule()` 建立全日行程，行程有 `gl`（目標 id）及 `gs`（步驟 id），步驟有 `ev`（行程 id）。`goalLinkDone()`（行程 → 步驟）及 `goalStepsToEvents()`（步驟 → 行程）雙向同步完成狀態。

### 備忘錄（加密，第 2 版信封加密）

- 內容以隨機資料金鑰（DEK，AES-256-GCM）加密。DEK 以主密碼（PBKDF2-SHA256 310,000 次）包裹成 `wk`，以救援碼（24 字元 Crockford Base32，PBKDF2 100,000 次）包裹成 `rc`；Face ID 以 WebAuthn PRF 包裹，只存本機 IndexedDB（`kv/vtbio`）。DEK、主密碼、救援碼及明文只在記憶體，永不儲存、同步或傳送給 AI。
- `cfg-vault`（`cfg:'vaultkey'`）存 `v:2`、`salt`、`iter`、`kid`、`wk`、`rc`、驗證密文 `chk`（以 DEK 加密）及提示 `hint`；每項內容一個 `{id:'vt-…', cfg:'vault', kid, iv, ct, updatedAt}`。
- 第 1 版（`v` 未設定，內容直接以主密碼金鑰加密）於下次解鎖時自動升級：原金鑰即為 DEK，`kid` 不變，內容毋須重新加密。
- 更改主密碼或以救援碼重設只會重新包裹 DEK（`vtRewrap`），`kid` 不變，Face ID 及救援碼繼續有效。
- 閒置 3 分鐘或 App 轉到背景超過 30 秒會自動鎖上（`vtLock`）。複製密碼後 30 秒，下一次觸碰時清除剪貼簿（iPhone 只容許用戶操作時寫入剪貼簿）。
- 建立主密碼前會先同步一次，避免兩部裝置各自建立。不可加入任何繞過主密碼、記錄主密碼、救援碼或 DEK，或把內容加入 AI 對話的功能。

刪除一律用墓碑（`deleted:true` 並更新 `updatedAt`），不可直接從陣列移除，否則同步會把它帶回來。

### 資料安全網（`260-safety.js`、`270-backup.js`）

- 本機快照存 IndexedDB `mycal`（示範版 `mycal-demo`）的 `snaps`：每日一份（`d-日期`，保留 14 份），以及還原、匯入、AI 刪除、同步大量刪除（≥10 項，`safetyAfterMerge`）前的操作快照（`o-時間`，保留 10 份）。
- 伺服器第 4 版在每日第一次寫入前，把資料檔複製到 Drive 的 `my-calendar-backups/`；`snapKeep_()` 保留最近 14 份每日、12 週每週最後一份及 12 個月每月最後一份。`?act=snaps` 列出，`?act=snap&name=` 讀取。
- `planRestore()` 把快照以新修改寫回（`updatedAt` 為現在），不改動備忘錄及 `cfg-gcal`／`cfg-prefs`，亦不刪除快照沒有的設定。還原前一定先另存快照。
- AI 一次刪除三項或以上（`aiSplitDeletes`）會暫緩，在對話顯示確認卡（`aiDelBlock`）。

### 推送通知（`300-push.js`、`sw.js`、伺服器第 4 版或以上）

- 只有主畫面 App（iOS 16.4 或以上）可以開啟；需要 `manifest.webmanifest`（`display: standalone`）及 `sw.js`。
- 流程：`Notification.requestPermission()`（必須在按鈕事件內第一個呼叫）→ `?act=vapid` 取得公鑰 → `pushManager.subscribe` → POST `{act:'sub', sub, prefs, tz}`。偏好：`ev` 行程開始前（提早時間跟「提早提醒」）、`dl` 截止及考試前一晚、`cp` 優惠券到期、`brief` 早晨摘要、`review` 星期日回顧。
- 伺服器 `pushTick()` 由排程每 5 分鐘執行，`pushPlan_()` 計算通知；內容以 RFC 8291 加密，VAPID 以 ES256 簽署（BigInt 實作的 P-256，私鑰只在指令碼屬性）。404／410 會自動移除訂閱。
- 通知連結 `#d=日期` 開啟該日，`#review` 開啟每週回顧（`openFromLink()`）。

### iPhone 小工具（Scriptable）

- 程式碼範本在 `<script type="text/plain" id="tplWidget">`，`widgetCode()` 代入同步網址、密碼及 App 網址後供使用者複製。細尺寸：待辦＋概覽一行；中尺寸：月曆＋待辦＋概覽一行；大尺寸「全覽」：月曆、未來 7 天、清單進度、優惠券、本週健身。
- 清單、優惠券、健身只在有資料時顯示（`SHOW_LIST` / `SHOW_CP` / `SHOW_GYM`），全部沒有時大尺寸行程改用全闊。今日以嵌入本週底色的玻璃方塊標示（`todayChip`）。
- Scriptable 細格內不可用彈性 `addSpacer()`（最少約 8pt），用固定尺寸 stack 置中；行數按可用高度計算（`agenda()`）。
- 修改範本後使用者須重新複製程式碼到 Scriptable 才會生效。

### 同步

- 換機碼：`MYCAL1-` 加 base64url 的 `{u, k, a, b, m}`（Apps Script 網址、同步密碼、AI 金鑰、AI 網址、模型），只在使用者裝置產生及輸入（`swMake()` / `swParse()`），不可記錄在任何地方。未設定同步時，今日頁會顯示 `cloudCard()` 提示。
- Google Drive：App 以 `text/plain` POST `{key, events, calForce}` 到 Apps Script；伺服器以 `updatedAt` 較新者合併（墓碑 90 日後清除），寫入 Drive 的 `my-calendar-data.json`，回傳 `{ok, events, more, calErr}`。
- Google 日曆（伺服器 v3 起）：推送 App 事項到預設日曆，每 90 秒（或手動同步時）拉取 −30 至 +365 日的事項。
- 伺服器版本由同步回應的 `server` 欄位得知（`settings.gdServer`）；`gdCan(4)` 判斷可否使用備份及推送功能。
- 另有舊的 GitHub Gist 同步模式。

## 介面與文字慣例

- 正式書面繁體中文；App 介面不用 emoji。
- 簡潔版設計（2026-12-03 起）：一個主色（澳門葡式瓷磚藍），分組靠底色及間距；不用磨砂玻璃、光暈、漸層、背景花紋；大字只用於日期（`--round`，即 SF Pro Rounded）；其餘用系統字體 `--sans`（PingFang TC）。
- 外觀：預設深色（`settings.theme` 為 `dark`／`light`／`auto`，只存本機，`src/app/325-theme.js`）。顏色 token 在 `src/styles/010-base.css`：`--bg`、`--surface`、`--surface-2`、`--ink`、`--muted`、`--faint`、`--line`、`--line-hi`、`--accent`、`--on-color`、`--ok`、`--warn`、`--danger`、`--tkt`、`--violet`、分類色 `--k0`…`--k6`。舊名 `--cyan`、`--cobalt`、`--ai`、`--glass` 指向新 token。新樣式一律用 token，不寫死色碼；半透明用 `color-mix(in srgb,var(--x) N%,transparent)`。
- 主畫面 App 狀態列是 `black-translucent`（白字），改 meta 不會影響已加入主畫面的 App，所以預設保持深色；淺色在主畫面 App 頂部加深色窄條。
- `src/styles/900-clean.css` 最後載入，集中覆蓋舊樣式；改介面先看這個檔。
- 今日頁次序（`renderTodo`）：大日期標題 → 快速新增 → 進度條、下一節課及下一項 → 逾期 → 今日 → 健身卡 → 清單（前 4 項）→ 明日 → 之後 → 記事（只顯示 7 日內到期優惠券及置頂）→「更多」（上課時間表、記事、人生規劃、備忘錄）。分組用 `grp(title,{cnt,act,cls,body})`：標題在外、內容在 `.gl` 圓角組。
- 區塊樣式：`.chk` 圓形勾選（顏色用 `--c`）、`.sempty` 空白提示、`.donefold` 已完成摺疊、`.more-btn`、`.mrow` 設定式列。
- 類別顏色（`CATS`）資料仍存原色碼：工作 #4F7BFF、截止 #FFC94D、生活 #FF6F9C、運動 #3FE0A5、學習 #A98BFF、健康 #3FD3F0、其他 #8C97B8；畫面一律經 `cv(色碼)` 轉成主題變數（例如 `--c:${cv(e.color)}`）。
- 密度（2026-12-03 用戶要求「唔好似老人家版本」）：內文 14px、列標題 15px、分組標題 15px、大日期 38px、列上下 padding 9px；輸入框保持 16px（低於 16px 時 iPhone 聚焦會自動放大）。
- 縮放：`*{touch-action:manipulation}`——雙擊不放大，兩指拉闊仍可放大；viewport 不可加 `user-scalable=no` 或 `maximum-scale`。
- 頂部有搜尋、「＋」及設定；`#syncBtn` 平時隱藏，同步失敗（`body.syncerr`）才顯示。月曆格用彩色圓點，不顯示文字。

## 本機預覽

```
node scripts/build.mjs && python -m http.server 8765
```

然後開啟 http://localhost:8765/index.html 或 http://localhost:8765/dist/demo.html（建議用手機尺寸 390×844）。不要連接真實的同步網址；端對端測試已示範如何攔截 `script.google.com`。提交前執行全部測試。
