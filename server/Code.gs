// 我的日曆：Google Drive 同步伺服器（Google Apps Script）第 5 版
// 由日曆 App 自動產生，已包含你的同步密碼。
// 首次部署：部署 → 新增部署作業 → 網頁應用程式 → 執行身分「我」→ 具有存取權的使用者「所有人」。
// 更新：貼上新程式碼並儲存 → 函式選單選「setup」並按「執行」（授權）→ 部署 → 管理部署作業 → 編輯 → 版本選「新版本」→ 部署（網址不變）。
// 第 5 版新增：Siri 加事項（捷徑以 ?act=siri&text= 呼叫；可選用 AI 理解日期，金鑰只存於此專案的指令碼屬性）。
// 第 4 版新增：Google Drive 自動備份（最近 14 日每日一份、之前 12 週每週一份、12 個月每月一份）、推送通知（Web Push，VAPID 金鑰只儲存在此專案）。
const KEY = "__KEY__";
const FILE_NAME = "my-calendar-data.json";
const SERVER_VERSION = 5;
const CAL_PAST_DAYS = 30, CAL_FUTURE_DAYS = 365, CAL_PULL_EVERY = 90 * 1000, CAL_MAX_PUSH = 40;
const TO_GCOLOR = { "#4F7BFF": "9", "#FFC94D": "5", "#FF6F9C": "4", "#3FE0A5": "10", "#A98BFF": "3", "#3FD3F0": "7", "#8C97B8": "8" };
const FROM_GCOLOR = { "9": "#4F7BFF", "5": "#FFC94D", "6": "#FFC94D", "4": "#FF6F9C", "11": "#FF6F9C", "10": "#3FE0A5", "2": "#3FE0A5", "3": "#A98BFF", "1": "#A98BFF", "7": "#3FD3F0", "8": "#8C97B8" };
const GC_FIELDS = ["gcId", "gcKey", "gcAt", "gcPushed", "gcRec", "src"];

function getFile_() {
  const it = DriveApp.getFilesByName(FILE_NAME);
  if (it.hasNext()) return it.next();
  return DriveApp.createFile(FILE_NAME, JSON.stringify({ app: "my-calendar", events: [] }), "application/json");
}

function readAll_(f) {
  try {
    const d = JSON.parse(f.getBlob().getDataAsString() || "{}");
    if (!Array.isArray(d.events)) d.events = [];
    return d;
  } catch (e) {
    return { events: [] };
  }
}

function read_(f) {
  return readAll_(f).events;
}

function write_(f, events, data) {
  f.setContent(JSON.stringify({ app: "my-calendar", version: 3, updated: Date.now(), calPullAt: (data && data.calPullAt) || 0, events: events }));
}

function merge_(a, b) {
  const m = {};
  [].concat(a || [], b || []).forEach(function (e) {
    if (!e || !e.id) return;
    const o = m[e.id];
    if (!o || (e.updatedAt || 0) > (o.updatedAt || 0)) {
      if (o && !("gcId" in e)) GC_FIELDS.forEach(function (k) { if (k in o) e[k] = o[k]; });
      m[e.id] = e;
    }
  });
  const cutoff = Date.now() - 90 * 864e5;
  return Object.keys(m)
    .map(function (k) { return m[k]; })
    .filter(function (e) { return !(e.deleted && (e.updatedAt || 0) < cutoff); });
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function text_(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT);
}

function toMin_(s) {
  const p = String(s || "0:0").split(":");
  return Number(p[0]) * 60 + Number(p[1] || 0);
}

function fromMin_(m) {
  m = Math.max(0, Math.min(1439, m));
  return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + (m % 60)).slice(-2);
}

function dur_(m) {
  if (m < 60) return Math.max(1, m) + " 分鐘";
  return Math.floor(m / 60) + " 小時" + (m % 60 ? " " + (m % 60) + " 分" : "");
}

// ---------- Google 日曆雙向同步 ----------
function calCfg_(evs) {
  return evs.filter(function (e) { return e && e.id === "cfg-gcal" && !e.deleted; })[0] || null;
}

function ymd_(d, tz) { return Utilities.formatDate(d, tz, "yyyy-MM-dd"); }
function hm_(d, tz) { return Utilities.formatDate(d, tz, "HH:mm"); }
function at_(ds, hm, tz) { return Utilities.parseDate(ds + " " + (hm || "00:00"), tz, "yyyy-MM-dd HH:mm"); }

function calWindow_(tz) {
  const now = Date.now();
  const from = new Date(now - CAL_PAST_DAYS * 864e5), to = new Date(now + CAL_FUTURE_DAYS * 864e5);
  return { from: from, to: to, fromS: ymd_(from, tz), toS: ymd_(to, tz) };
}

function calPush_(evs, cal, tz) {
  const w = calWindow_(tz);
  let n = 0, more = false;
  for (let i = 0; i < evs.length; i++) {
    const e = evs[i];
    if (!e || e.cfg || !e.id || !e.date) continue;
    const dirty = e.gcId ? (e.updatedAt || 0) > (e.gcPushed || 0) : !e.deleted;
    if (!dirty) continue;
    if (e.gcRec) { e.gcPushed = e.updatedAt || 0; continue; }
    if (n >= CAL_MAX_PUSH) { more = true; break; }
    if (e.deleted) {
      try { const g0 = cal.getEventById(e.gcId); if (g0) g0.deleteEvent(); } catch (x) {}
      e.gcId = ""; e.gcKey = ""; e.updatedAt = (e.updatedAt || 0) + 1; e.gcPushed = e.updatedAt; n++;
      continue;
    }
    if (e.date < w.fromS || e.date > w.toS) continue;
    let g = null;
    if (e.gcId) { try { g = cal.getEventById(e.gcId); } catch (x) { g = null; } }
    const title = String(e.title || "（無標題）");
    const opts = { location: e.location || "", description: e.notes || "" };
    const allDay = e.allDay || !e.start;
    let s = null, en = null;
    if (!allDay) {
      s = at_(e.date, e.start, tz);
      en = e.end && toMin_(e.end) > toMin_(e.start) ? at_(e.date, e.end, tz) : new Date(s.getTime() + 60 * 60000);
    }
    if (!g) {
      g = allDay ? cal.createAllDayEvent(title, at_(e.date, "00:00", tz), opts) : cal.createEvent(title, s, en, opts);
      g.setTag("appId", e.id);
    } else {
      g.setTitle(title);
      g.setLocation(opts.location);
      g.setDescription(opts.description);
      if (allDay) g.setAllDayDate(at_(e.date, "00:00", tz)); else g.setTime(s, en);
    }
    if (TO_GCOLOR[e.color]) { try { g.setColor(TO_GCOLOR[e.color]); } catch (x) {} }
    n++;
    e.gcId = g.getId(); e.gcKey = e.gcKey || e.gcId; e.gcRec = false;
    e.gcAt = g.getLastUpdated().getTime();
    e.updatedAt = (e.updatedAt || 0) + 1; e.gcPushed = e.updatedAt;
  }
  return { pushed: n, more: more };
}

function calPull_(evs, cal, tz) {
  const w = calWindow_(tz);
  const byKey = {};
  evs.forEach(function (e) { if (e && e.gcKey) byKey[e.gcKey] = e; });
  const seen = {};
  cal.getEvents(w.from, w.to).forEach(function (g) {
    const rec = g.isRecurringEvent(), allDay = g.isAllDayEvent();
    const st = allDay ? g.getAllDayStartDate() : g.getStartTime();
    const date = ymd_(st, tz);
    const key = g.getId() + (rec ? "|" + date : "");
    seen[key] = true;
    const lu = g.getLastUpdated().getTime();
    let e = byKey[key];
    if (e && (e.deleted || lu <= (e.gcAt || 0))) return;
    let end = "";
    if (!allDay) { const et = g.getEndTime(); end = ymd_(et, tz) === date ? hm_(et, tz) : "23:59"; }
    let notes = String(g.getDescription() || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").slice(0, 2000);
    if (allDay) {
      const last = new Date(g.getAllDayEndDate().getTime() - 864e5);
      if (ymd_(last, tz) > date) notes = ("至 " + ymd_(last, tz) + (notes ? "\n" + notes : "")).slice(0, 2000);
    }
    const f = {
      title: String(g.getTitle() || "（無標題）").slice(0, 60), date: date, allDay: allDay,
      start: allDay ? "" : hm_(g.getStartTime(), tz), end: end, location: g.getLocation() || "", notes: notes
    };
    const gc = FROM_GCOLOR[g.getColor()];
    if (gc) f.color = gc;
    const t = Math.max(Date.now(), e ? (e.updatedAt || 0) + 1 : 0);
    if (!e) {
      e = { id: "gc-" + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, key)).replace(/=+$/, "").slice(0, 16), done: false, color: "", src: "gcal" };
      evs.push(e);
      byKey[key] = e;
    }
    Object.keys(f).forEach(function (k) { e[k] = f[k]; });
    e.gcId = g.getId(); e.gcKey = key; e.gcRec = rec; e.gcAt = lu; e.updatedAt = t; e.gcPushed = t;
  });
  evs.forEach(function (e) {
    if (e && e.gcKey && e.gcAt && !e.deleted && !seen[e.gcKey] && e.date >= w.fromS && e.date <= w.toS) {
      e.deleted = true; e.gcId = ""; e.updatedAt = Math.max(Date.now(), (e.updatedAt || 0) + 1); e.gcPushed = e.updatedAt;
    }
  });
}

function calSync_(evs, data, force) {
  const cfg = calCfg_(evs);
  if (!cfg || !cfg.on) return { more: false };
  const tz = cfg.tz || "Asia/Macau";
  const cal = CalendarApp.getDefaultCalendar();
  const r = calPush_(evs, cal, tz);
  if (force || Date.now() - (data.calPullAt || 0) > CAL_PULL_EVERY) {
    calPull_(evs, cal, tz);
    data.calPullAt = Date.now();
  }
  return { more: r.more };
}

// 在編輯器選擇此函式並按「執行」，即可授權存取 Google 日曆
function authorize() {
  return CalendarApp.getDefaultCalendar().getName();
}

// ---------- 地點打卡：iPhone 捷徑「到達／離開」自動化呼叫此功能 ----------
function geo_(p) {
  const tz = p.tz || "Asia/Macau";
  const now = new Date();
  const date = Utilities.formatDate(now, tz, "yyyy-MM-dd");
  const hm = Utilities.formatDate(now, tz, "HH:mm");
  const pid = String(p.pid || "place").slice(0, 40);
  const title = String(p.title || "健身").slice(0, 60);
  const place = String(p.place || "").slice(0, 60);
  const minStay = Number(p.min || 10);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const f = getFile_();
    const data = readAll_(f);
    const evs = data.events;
    const open = evs
      .filter(function (e) { return e.geo === pid && !e.deleted && !e.geoOut; })
      .sort(function (a, b) { return (b.date + b.start).localeCompare(a.date + a.start); });
    let msg;
    if (p.act === "in") {
      const today = open.filter(function (e) { return e.date === date; })[0];
      if (today) {
        msg = title + "已於 " + today.start + " 開始記錄";
      } else {
        evs.push({
          id: "geo-" + date + "-" + pid + "-" + hm.replace(":", ""), title: title, date: date, allDay: false,
          start: hm, end: fromMin_(toMin_(hm) + 1), location: place, notes: "到達地點時自動記錄",
          color: p.color || "#3FE0A5", done: false, geo: pid, geoSeen: now.getTime(), updatedAt: now.getTime()
        });
        write_(f, evs, data);
        msg = "已到達" + (place || "地點") + "，開始記錄" + title + "（" + hm + "）";
      }
    } else {
      const e = open[0];
      if (!e) {
        msg = "未有進行中的" + title + "記錄";
      } else {
        const mins = e.date === date ? toMin_(hm) - toMin_(e.start) : 1440;
        e.geoOut = true;
        e.updatedAt = now.getTime();
        if (e.date === date && mins < minStay) {
          e.deleted = true;
          msg = "停留少於 " + minStay + " 分鐘，未有記錄" + title;
        } else {
          e.end = e.date === date ? hm : "23:59";
          if (toMin_(e.end) <= toMin_(e.start)) e.end = fromMin_(toMin_(e.start) + 1);
          e.done = true;
          msg = "已結束" + title + "，共 " + dur_(toMin_(e.end) - toMin_(e.start));
        }
        write_(f, evs, data);
      }
    }
    return text_(msg);
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== KEY) return p.act ? text_("同步密碼不正確") : out_({ ok: false, error: "unauthorized" });
  if (p.act === "in" || p.act === "out") return geo_(p);
  if (p.act === "snaps") return out_({ ok: true, snaps: snapList_() });
  if (p.act === "snap") return out_(snapGet_(p.name));
  if (p.act === "vapid") return out_({ ok: true, pub: vapid_().pub });
  if (p.act === "siri") return text_(siri_(p.text));
  const f = getFile_();
  return out_({ ok: true, server: SERVER_VERSION, events: read_(f), updated: f.getLastUpdated().getTime() });
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, error: "bad_request" });
  }
  if (!body || body.key !== KEY) return out_({ ok: false, error: "unauthorized" });
  if (body.act === "aikey") return out_(aiKey_(body));
  if (body.act) return out_(pushApi_(body));
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const f = getFile_();
    const data = readAll_(f);
    try { snapshot_(f, data.events); } catch (x) {}
    const merged = merge_(data.events, body.events);
    let more = false, calErr = "";
    try {
      more = calSync_(merged, data, !!body.calForce).more;
    } catch (x) {
      calErr = String((x && x.message) || x).slice(0, 300);
    }
    write_(f, merged, data);
    return out_({ ok: true, server: SERVER_VERSION, events: merged, more: more, calErr: calErr });
  } finally {
    lock.releaseLock();
  }
}

// 第一次使用第 4 版：在編輯器選擇此函式並按「執行」，授權後會自動建立每 5 分鐘的通知排程。
function setup() {
  CalendarApp.getDefaultCalendar().getName();
  UrlFetchApp.getRequest("https://web.push.apple.com/");
  const n = ensureTrigger_();
  vapid_();
  return "已完成設定（通知排程 " + n + " 個）。請記得部署新版本。";
}

// ---------- 自動備份（Google Drive「my-calendar-backups」資料夾） ----------
// 保留：最近 14 份每日備份，另加最近 12 週每週最後一份、最近 12 個月每月最後一份（最多約 38 份）。
const SNAP_FOLDER = "my-calendar-backups", SNAP_KEEP = 14, SNAP_WEEKS = 12, SNAP_MONTHS = 12, SNAP_RE = /^my-calendar-\d{4}-\d{2}-\d{2}\.json$/;
const SNAP_SKIP = { vault: 1, vaultkey: 1, holidays: 1, gcal: 1, prefs: 1 };

function tz_() {
  try { return Session.getScriptTimeZone() || "Asia/Macau"; } catch (e) { return "Asia/Macau"; }
}

function snapFolder_(props) {
  const id = props.getProperty("snapFolder");
  if (id) { try { const f0 = DriveApp.getFolderById(id); if (!f0.isTrashed()) return f0; } catch (e) {} }
  const it = DriveApp.getFoldersByName(SNAP_FOLDER);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(SNAP_FOLDER);
  props.setProperty("snapFolder", f.getId());
  return f;
}

function snapCount_(evs) {
  return (evs || []).filter(function (e) { return e && !e.deleted && !(e.cfg && SNAP_SKIP[e.cfg]); }).length;
}

// 每日第一次寫入前，先保存當時的檔案內容
function snapshot_(f, evs) {
  const props = PropertiesService.getScriptProperties();
  const day = Utilities.formatDate(new Date(), tz_(), "yyyy-MM-dd");
  if (props.getProperty("snapDay") === day) return;
  if (!evs || !evs.length) return;
  const folder = snapFolder_(props), name = "my-calendar-" + day + ".json";
  if (!folder.getFilesByName(name).hasNext()) {
    const x = folder.createFile(name, f.getBlob().getDataAsString(), "application/json");
    x.setDescription(String(snapCount_(evs)));
  }
  props.setProperty("snapDay", day);
  const files = [], it = folder.getFiles();
  while (it.hasNext()) { const y = it.next(); if (SNAP_RE.test(y.getName())) files.push(y); }
  const keep = snapKeep_(files.map(function (y) { return y.getName(); }));
  files.forEach(function (y) { if (!keep[y.getName()]) y.setTrashed(true); });
}

// 決定保留哪些備份（純邏輯，可測試）
function snapKeep_(names) {
  const sorted = names.slice().sort().reverse(), keep = {}, wk = {}, mo = {};
  sorted.slice(0, SNAP_KEEP).forEach(function (n) { keep[n] = true; });
  sorted.forEach(function (n) {
    const d = n.slice(12, 22), p = d.split("-").map(Number), t = Date.UTC(p[0], p[1] - 1, p[2]);
    const w = new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10), m = d.slice(0, 7);
    if (!(w in wk)) wk[w] = n;
    if (!(m in mo)) mo[m] = n;
  });
  Object.keys(wk).sort().reverse().slice(0, SNAP_WEEKS).forEach(function (w) { keep[wk[w]] = true; });
  Object.keys(mo).sort().reverse().slice(0, SNAP_MONTHS).forEach(function (m) { keep[mo[m]] = true; });
  return keep;
}

function snapList_() {
  const folder = snapFolder_(PropertiesService.getScriptProperties()), list = [], it = folder.getFiles();
  while (it.hasNext()) {
    const x = it.next();
    if (!SNAP_RE.test(x.getName())) continue;
    list.push({ name: x.getName(), at: x.getDateCreated().getTime(), count: Number(x.getDescription() || 0) || null });
  }
  return list.sort(function (a, b) { return b.name.localeCompare(a.name); });
}

function snapGet_(name) {
  if (!SNAP_RE.test(String(name || ""))) return { ok: false, error: "bad_name" };
  const it = snapFolder_(PropertiesService.getScriptProperties()).getFilesByName(name);
  if (!it.hasNext()) return { ok: false, error: "not_found" };
  return { ok: true, events: readAll_(it.next()).events };
}

// ---------- 推送通知 ----------
// 訂閱資料（各裝置的推送網址及偏好）儲存在指令碼屬性，不會寫入日曆資料檔。
const PUSH_SUBJECT = "https://bonho513.github.io/my-calendar/";
const PUSH_URL = "https://bonho513.github.io/my-calendar/";
const PUSH_CATCHUP = 30 * 60000, PUSH_TICK_MIN = 5;
const DL_COLOR = "#FFC94D", DL_RE = /考試|測驗|考核|筆試|面試|截止|限期|deadline|exam|quiz|test/i;
const PUSH_PREFS = { ev: true, dl: true, cp: true, brief: false, review: true, lead: 15, briefAt: "07:30" };

function pushLoad_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("push") || "{}"); } catch (e) { return {}; }
}

function pushSave_(st) {
  const sent = st.sent || {}, keys = Object.keys(sent), cut = Date.now() - 3 * 864e5;
  keys.forEach(function (k) { if (sent[k] < cut) delete sent[k]; });
  const ks = Object.keys(sent).sort(function (a, b) { return sent[b] - sent[a]; });
  ks.slice(300).forEach(function (k) { delete sent[k]; });
  st.sent = sent;
  PropertiesService.getScriptProperties().setProperty("push", JSON.stringify(st));
}

function ensureTrigger_() {
  const ts = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === "pushTick"; });
  if (!ts.length) ScriptApp.newTrigger("pushTick").timeBased().everyMinutes(PUSH_TICK_MIN).create();
  return Math.max(1, ts.length);
}

function pushApi_(b) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const st = pushLoad_();
    st.subs = st.subs || [];
    if (b.act === "sub") {
      const sub = b.sub || {}, k = sub.keys || {};
      if (!/^https:\/\//.test(sub.endpoint || "") || !k.p256dh || !k.auth) return { ok: false, error: "bad_subscription" };
      let x = st.subs.filter(function (s) { return s.ep === sub.endpoint; })[0];
      if (!x) { x = { id: Utilities.getUuid().slice(0, 8), ep: sub.endpoint, created: Date.now() }; st.subs.push(x); }
      x.p256dh = k.p256dh; x.auth = k.auth; x.ua = String(b.ua || "").slice(0, 60); x.fail = 0;
      x.tz = String(b.tz || x.tz || "Asia/Macau"); x.prefs = pushPrefs_(b.prefs, x.prefs);
      pushSave_(st);
      let trig = true;
      try { ensureTrigger_(); } catch (e) { trig = false; }
      return { ok: true, id: x.id, prefs: x.prefs, trigger: trig };
    }
    const x = st.subs.filter(function (s) { return s.id === b.id; })[0];
    if (b.act === "unsub") {
      st.subs = st.subs.filter(function (s) { return s.id !== b.id; });
      pushSave_(st);
      return { ok: true };
    }
    if (!x) return { ok: false, error: "no_subscription" };
    if (b.act === "subprefs") {
      x.prefs = pushPrefs_(b.prefs, x.prefs); if (b.tz) x.tz = String(b.tz);
      pushSave_(st);
      return { ok: true, prefs: x.prefs };
    }
    if (b.act === "pushtest") {
      const code = pushSend_(x, { title: "通知已開啟", body: "行程、截止日及優惠券到期時，會在這裡提醒你。", tag: "test", url: PUSH_URL });
      if (code === 404 || code === 410) { st.subs = st.subs.filter(function (s) { return s.id !== x.id; }); pushSave_(st); }
      return { ok: code >= 200 && code < 300, code: code, error: code >= 200 && code < 300 ? "" : "push_" + code };
    }
    return { ok: false, error: "bad_act" };
  } finally {
    lock.releaseLock();
  }
}

function pushPrefs_(p, old) {
  const o = {}, src = p || {}, prev = old || {};
  Object.keys(PUSH_PREFS).forEach(function (k) {
    const v = k in src ? src[k] : k in prev ? prev[k] : PUSH_PREFS[k];
    o[k] = typeof PUSH_PREFS[k] === "boolean" ? !!v : typeof PUSH_PREFS[k] === "number" ? Math.max(0, Math.min(240, Number(v) || 0)) : /^\d{2}:\d{2}$/.test(String(v)) ? String(v) : PUSH_PREFS[k];
  });
  return o;
}

// 由排程每 5 分鐘執行一次
function pushTick() {
  const st = pushLoad_();
  if (!st.subs || !st.subs.length) return;
  const evs = readAll_(getFile_()).events, now = Date.now();
  st.sent = st.sent || {};
  let changed = false;
  st.subs.slice().forEach(function (sub) {
    const due = pushPlan_(evs, sub, now).filter(function (n) { return !st.sent[sub.id + "|" + n.tag]; });
    due.slice(0, 4).forEach(function (n) {
      const code = pushSend_(sub, n);
      if (code >= 200 && code < 300) { st.sent[sub.id + "|" + n.tag] = now; sub.fail = 0; }
      else if (code === 404 || code === 410) { sub.gone = true; }
      else sub.fail = (sub.fail || 0) + 1;
      changed = true;
    });
  });
  const before = st.subs.length;
  st.subs = st.subs.filter(function (s) { return !s.gone && (s.fail || 0) < 50; });
  if (changed || st.subs.length !== before) pushSave_(st);
}

// 計算現時應該發出的通知（純邏輯，可測試）
function pushPlan_(evs, sub, now) {
  const tz = sub.tz || "Asia/Macau", p = pushPrefs_(sub.prefs), out = [];
  const today = Utilities.formatDate(new Date(now), tz, "yyyy-MM-dd");
  const at = function (ds, hm) { return Utilities.parseDate(ds + " " + hm, tz, "yyyy-MM-dd HH:mm").getTime(); };
  const inWin = function (t) { return t <= now && t > now - PUSH_CATCHUP; };
  const dayOff = function (ds, n) { return Utilities.formatDate(new Date(at(ds, "12:00") + n * 864e5), tz, "yyyy-MM-dd"); };
  const tomorrow = dayOff(today, 1);
  const live = (evs || []).filter(function (e) { return e && !e.deleted; });
  const plain = live.filter(function (e) { return !e.cfg && e.date && !e.nt && !e.geo && !e.done; });
  plain.forEach(function (e) {
    const isDl = e.color === DL_COLOR || DL_RE.test(String(e.title || ""));
    if (p.ev && !e.allDay && e.start && e.date >= today && e.date <= tomorrow) {
      const t0 = at(e.date, e.start), t = t0 - p.lead * 60000;
      if (inWin(t) && t0 > now - 5 * 60000) out.push({ tag: "ev-" + e.id + "-" + e.date + e.start, title: e.title || "行程", body: (p.lead ? p.lead + " 分鐘後開始（" + e.start + "）" : "現在開始（" + e.start + "）") + (e.location ? "・" + e.location : ""), url: PUSH_URL + "#d=" + e.date });
    }
    if (p.dl && isDl) {
      if (e.date === tomorrow && inWin(at(today, "20:00"))) out.push({ tag: "dl1-" + e.id + "-" + e.date, title: "明日：" + (e.title || "截止事項"), body: e.allDay || !e.start ? "全日" : e.start + " 開始，記得預備", url: PUSH_URL + "#d=" + e.date });
      if (e.date === today && (e.allDay || !e.start) && inWin(at(today, "08:00"))) out.push({ tag: "dl0-" + e.id + "-" + e.date, title: "今日：" + (e.title || "截止事項"), body: "今日到期", url: PUSH_URL + "#d=" + e.date });
    }
  });
  if (p.cp) {
    live.filter(function (n) { return n.cfg === "note" && n.kind === "coupon" && !n.used && n.exp; }).forEach(function (n) {
      [[3, "3 日後到期"], [0, "今日到期"]].forEach(function (d) {
        if (n.exp === dayOff(today, d[0]) && inWin(at(today, "09:00"))) out.push({ tag: "cp" + d[0] + "-" + n.id + "-" + n.exp, title: "優惠券" + d[1], body: [n.title, n.value].filter(String).join("・"), url: PUSH_URL });
      });
    });
  }
  if (p.brief && inWin(at(today, p.briefAt))) {
    const td = plain.filter(function (e) { return e.date === today; }).sort(function (a, b) { return String(a.start || "").localeCompare(String(b.start || "")); });
    if (td.length) out.push({ tag: "brief-" + today, title: "今日 " + td.length + " 個行程", body: td.slice(0, 3).map(function (e) { return (e.start ? e.start + " " : "") + e.title; }).join("\n"), url: PUSH_URL });
  }
  if (p.review && Utilities.formatDate(new Date(now), tz, "u") === "7" && inWin(at(today, "20:00"))) {
    out.push({ tag: "review-" + today, title: "本週回顧", body: "花 1 分鐘看看這星期完成了甚麼，並計劃下星期。", url: PUSH_URL + "#review" });
  }
  return out;
}

// ---------- Web Push（RFC 8291 加密內容＋RFC 8292 VAPID ES256），以 BigInt 實作 P-256 ----------
const EC_P = BigInt("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const EC_N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const EC_B = BigInt("0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b");
const EC_G = [BigInt("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"), BigInt("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5")];
const B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3), B8 = BigInt(8), B256 = BigInt(256);

function md_(a, m) { const r = a % m; return r < B0 ? r + m : r; }
function mpow_(b, e, m) { let r = B1; b = md_(b, m); while (e > B0) { if (e & B1) r = r * b % m; b = b * b % m; e >>= B1; } return r; }
function minv_(a, m) { return mpow_(md_(a, m), m - B2, m); }

// Jacobian 座標
function jDbl_(P) {
  const X = P[0], Y = P[1], Z = P[2];
  if (Y === B0 || Z === B0) return [B0, B1, B0];
  const YY = Y * Y % EC_P, S = B2 * B2 * X * YY % EC_P, ZZ = Z * Z % EC_P;
  const M = md_(B3 * (X - ZZ) * (X + ZZ), EC_P);
  const X3 = md_(M * M - B2 * S, EC_P);
  const Y3 = md_(M * (S - X3) - B8 * YY * YY, EC_P);
  const Z3 = B2 * Y * Z % EC_P;
  return [X3, Y3, Z3];
}
function jAdd_(P, Q) {
  if (P[2] === B0) return Q;
  if (Q[2] === B0) return P;
  const Z1Z1 = P[2] * P[2] % EC_P, Z2Z2 = Q[2] * Q[2] % EC_P;
  const U1 = P[0] * Z2Z2 % EC_P, U2 = Q[0] * Z1Z1 % EC_P;
  const S1 = P[1] * Q[2] % EC_P * Z2Z2 % EC_P, S2 = Q[1] * P[2] % EC_P * Z1Z1 % EC_P;
  if (U1 === U2) return S1 === S2 ? jDbl_(P) : [B0, B1, B0];
  const H = md_(U2 - U1, EC_P), R = md_(S2 - S1, EC_P), HH = H * H % EC_P, HHH = H * HH % EC_P, V = U1 * HH % EC_P;
  const X3 = md_(R * R - HHH - B2 * V, EC_P);
  const Y3 = md_(R * (V - X3) - S1 * HHH, EC_P);
  const Z3 = P[2] * Q[2] % EC_P * H % EC_P;
  return [X3, Y3, Z3];
}
function ecMul_(k, pt) {
  let R = [B0, B1, B0], Q = [pt[0], pt[1], B1];
  while (k > B0) { if (k & B1) R = jAdd_(R, Q); Q = jDbl_(Q); k >>= B1; }
  if (R[2] === B0) throw new Error("point at infinity");
  const zi = minv_(R[2], EC_P), zi2 = zi * zi % EC_P;
  return [R[0] * zi2 % EC_P, R[1] * zi2 % EC_P * zi % EC_P];
}
function onCurve_(pt) {
  return md_(pt[1] * pt[1] - (pt[0] * pt[0] * pt[0] - B3 * pt[0] + EC_B), EC_P) === B0;
}

// 位元組工具（Apps Script 的 byte 是 -128..127）
function u8_(a) { return a.map(function (x) { return x & 255; }); }
function s8_(a) { return a.map(function (x) { return x > 127 ? x - 256 : x; }); }
function utf8_(s) { return u8_(Utilities.newBlob(String(s)).getBytes()); }
function b64u_(a) { return Utilities.base64EncodeWebSafe(s8_(a)).replace(/=+$/, ""); }
function unb64u_(s) { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return u8_(Utilities.base64Decode(s)); }
function sha256_(a) { return u8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s8_(a))); }
function hmac_(key, msg) { return u8_(Utilities.computeHmacSha256Signature(s8_(msg), s8_(key))); }
function int_(a) { let n = B0; for (let i = 0; i < a.length; i++) n = n * B256 + BigInt(a[i]); return n; }
function bytes_(n, len) { const a = new Array(len); for (let i = len - 1; i >= 0; i--) { a[i] = Number(n & BigInt(255)); n >>= B8; } return a; }
function rand_(len) {
  let seed = [], out = [];
  for (let i = 0; i < 4; i++) seed = seed.concat(utf8_(Utilities.getUuid()));
  seed = seed.concat(utf8_(String(Date.now()) + String(Math.random())));
  let ctr = 0;
  while (out.length < len) out = out.concat(hmac_(seed, [ctr++]));
  return out.slice(0, len);
}
function genKey_() {
  const d = md_(int_(rand_(40)), EC_N - B1) + B1, Q = ecMul_(d, EC_G);
  return { d: d, pub: [4].concat(bytes_(Q[0], 32), bytes_(Q[1], 32)) };
}

// RFC 6979 決定性 k，避免依賴隨機數品質
function rfc6979_(d, h1) {
  const x = bytes_(d, 32), h = bytes_(md_(int_(h1), EC_N), 32);
  let V = [], K = [];
  for (let i = 0; i < 32; i++) { V.push(1); K.push(0); }
  K = hmac_(K, V.concat([0], x, h)); V = hmac_(K, V);
  K = hmac_(K, V.concat([1], x, h)); V = hmac_(K, V);
  for (;;) {
    V = hmac_(K, V);
    const k = int_(V);
    if (k > B0 && k < EC_N) return k;
    K = hmac_(K, V.concat([0])); V = hmac_(K, V);
  }
}
function es256_(msgBytes, d) {
  const h1 = sha256_(msgBytes), e = int_(h1), k = rfc6979_(d, h1);
  const r = md_(ecMul_(k, EC_G)[0], EC_N);
  const s = md_(minv_(k, EC_N) * (e + r * d), EC_N);
  return bytes_(r, 32).concat(bytes_(s, 32));
}

function vapid_() {
  const props = PropertiesService.getScriptProperties();
  let v = null;
  try { v = JSON.parse(props.getProperty("vapid") || "null"); } catch (e) {}
  if (!v || !v.d || !v.pub) {
    const kp = genKey_();
    v = { d: kp.d.toString(16), pub: b64u_(kp.pub) };
    props.setProperty("vapid", JSON.stringify(v));
  }
  return v;
}
function vapidJwt_(aud, v) {
  const enc = function (o) { return b64u_(utf8_(JSON.stringify(o))); };
  const input = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: PUSH_SUBJECT });
  return input + "." + b64u_(es256_(utf8_(input), BigInt("0x" + v.d)));
}

// AES-128（只需加密方向）及 GCM
const AES_SBOX = [99,124,119,123,242,107,111,197,48,1,103,43,254,215,171,118,202,130,201,125,250,89,71,240,173,212,162,175,156,164,114,192,183,253,147,38,54,63,247,204,52,165,229,241,113,216,49,21,4,199,35,195,24,150,5,154,7,18,128,226,235,39,178,117,9,131,44,26,27,110,90,160,82,59,214,179,41,227,47,132,83,209,0,237,32,252,177,91,106,203,190,57,74,76,88,207,208,239,170,251,67,77,51,133,69,249,2,127,80,60,159,168,81,163,64,143,146,157,56,245,188,182,218,33,16,255,243,210,205,12,19,236,95,151,68,23,196,167,126,61,100,93,25,115,96,129,79,220,34,42,144,136,70,238,184,20,222,94,11,219,224,50,58,10,73,6,36,92,194,211,172,98,145,149,228,121,231,200,55,109,141,213,78,169,108,86,244,234,101,122,174,8,186,120,37,46,28,166,180,198,232,221,116,31,75,189,139,138,112,62,181,102,72,3,246,14,97,53,87,185,134,193,29,158,225,248,152,17,105,217,142,148,155,30,135,233,206,85,40,223,140,161,137,13,191,230,66,104,65,153,45,15,176,84,187,22];
function aesKey_(key) {
  const w = key.slice(), rc = [1, 2, 4, 8, 16, 32, 64, 128, 0x1b, 0x36];
  for (let i = 16; i < 176; i += 4) {
    let t = w.slice(i - 4, i);
    if (i % 16 === 0) { t = [AES_SBOX[t[1]] ^ rc[i / 16 - 1], AES_SBOX[t[2]], AES_SBOX[t[3]], AES_SBOX[t[0]]]; }
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 16 + j] ^ t[j];
  }
  return w;
}
function xt_(a) { return ((a << 1) ^ (a & 128 ? 0x1b : 0)) & 255; }
function aesBlock_(w, inp) {
  let s = inp.map(function (b, i) { return b ^ w[i]; });
  for (let r = 1; r <= 10; r++) {
    const t = new Array(16);
    for (let c = 0; c < 4; c++) for (let row = 0; row < 4; row++) t[c * 4 + row] = AES_SBOX[s[((c + row) % 4) * 4 + row]];
    if (r < 10) {
      for (let c = 0; c < 4; c++) {
        const a0 = t[c * 4], a1 = t[c * 4 + 1], a2 = t[c * 4 + 2], a3 = t[c * 4 + 3];
        t[c * 4] = xt_(a0) ^ xt_(a1) ^ a1 ^ a2 ^ a3;
        t[c * 4 + 1] = a0 ^ xt_(a1) ^ xt_(a2) ^ a2 ^ a3;
        t[c * 4 + 2] = a0 ^ a1 ^ xt_(a2) ^ xt_(a3) ^ a3;
        t[c * 4 + 3] = xt_(a0) ^ a0 ^ a1 ^ a2 ^ xt_(a3);
      }
    }
    s = t.map(function (b, i) { return b ^ w[r * 16 + i]; });
  }
  return s;
}
function gmul_(X, Y) {
  const R = BigInt("0xe1") << BigInt(120);
  let Z = B0, V = Y;
  for (let i = BigInt(127); i >= B0; i--) {
    if ((X >> i) & B1) Z ^= V;
    V = V & B1 ? (V >> B1) ^ R : V >> B1;
  }
  return Z;
}
function aesGcm_(key, iv, pt) {
  const w = aesKey_(key), H = int_(aesBlock_(w, new Array(16).fill(0)));
  const ctr = function (n) { return iv.concat(bytes_(BigInt(n), 4)); };
  const ct = [];
  for (let i = 0; i < pt.length; i += 16) {
    const ks = aesBlock_(w, ctr(2 + i / 16)), blk = pt.slice(i, i + 16);
    for (let j = 0; j < blk.length; j++) ct.push(blk[j] ^ ks[j]);
  }
  let S = B0;
  for (let i = 0; i < ct.length; i += 16) {
    const blk = ct.slice(i, i + 16); while (blk.length < 16) blk.push(0);
    S = gmul_(S ^ int_(blk), H);
  }
  S = gmul_(S ^ BigInt(ct.length * 8), H);
  const tag = bytes_(S ^ int_(aesBlock_(w, ctr(1))), 16);
  return ct.concat(tag);
}

// RFC 8291：以訂閱者公鑰加密通知內容
function encrypt_(sub, text) {
  const ua = unb64u_(sub.p256dh), auth = unb64u_(sub.auth);
  const uaPt = [int_(ua.slice(1, 33)), int_(ua.slice(33, 65))];
  if (ua.length !== 65 || ua[0] !== 4 || !onCurve_(uaPt)) throw new Error("bad_p256dh");
  const eph = genKey_(), secret = bytes_(ecMul_(eph.d, uaPt)[0], 32);
  const prkKey = hmac_(auth, secret);
  const ikm = hmac_(prkKey, utf8_("WebPush: info").concat([0], ua, eph.pub, [1]));
  const salt = rand_(16), prk = hmac_(salt, ikm);
  const cek = hmac_(prk, utf8_("Content-Encoding: aes128gcm").concat([0, 1])).slice(0, 16);
  const nonce = hmac_(prk, utf8_("Content-Encoding: nonce").concat([0, 1])).slice(0, 12);
  const body = aesGcm_(cek, nonce, utf8_(text).concat([2]));
  return salt.concat([0, 0, 16, 0], [65], eph.pub, body);
}

function pushSend_(sub, n) {
  const v = vapid_(), aud = String(sub.ep).match(/^https:\/\/[^\/]+/)[0];
  const payload = encrypt_(sub, JSON.stringify({ title: n.title, body: n.body || "", tag: n.tag, url: n.url || PUSH_URL }));
  const r = UrlFetchApp.fetch(sub.ep, {
    method: "post",
    contentType: "application/octet-stream",
    payload: s8_(payload),
    headers: { Authorization: "vapid t=" + vapidJwt_(aud, v) + ", k=" + v.pub, TTL: "86400", Urgency: "high", "Content-Encoding": "aes128gcm" },
    muteHttpExceptions: true
  });
  return r.getResponseCode();
}

// ---------- Siri 加事項（第 5 版） ----------
// 捷徑：「要求輸入」→「URL 編碼」→ 本網址 ?act=siri&key=同步密碼&text=句子 →「取得 URL 內容」→「朗讀文字」。
// 有 AI 設定時用 AI 理解日期及時間；沒有時加入今日全日待辦。重複事項只寫入系列，App 開啟時產生每一次。
const SIRI_CATS = [["工作", "#4F7BFF"], ["截止", "#FFC94D"], ["生活", "#FF6F9C"], ["運動", "#3FE0A5"], ["學習", "#A98BFF"], ["健康", "#3FD3F0"], ["其他", "#8C97B8"]];
const SIRI_WD = "日一二三四五六";

function aiKey_(b) {
  const props = PropertiesService.getScriptProperties();
  if (!b.ai || !b.ai.k) { props.deleteProperty("ai"); return { ok: true, on: false }; }
  props.setProperty("ai", JSON.stringify({ k: String(b.ai.k), b: String(b.ai.b || "https://api.deepseek.com"), m: String(b.ai.m || "deepseek-chat"), tz: String(b.tz || "") }));
  return { ok: true, on: true };
}

function aiCfg_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("ai") || "null"); } catch (e) { return null; }
}

function siriWd_(ds, tz) {
  return Number(Utilities.formatDate(Utilities.parseDate(ds + " 12:00", tz, "yyyy-MM-dd HH:mm"), tz, "u")) % 7;
}

function siriParse_(text, ai, tz) {
  const now = new Date(), ds = Utilities.formatDate(now, tz, "yyyy-MM-dd"), hm = Utilities.formatDate(now, tz, "HH:mm");
  const sys = "你是日曆助手。現在是 " + ds + " " + hm + "，星期" + SIRI_WD[siriWd_(ds, tz)] + "。一週由星期一開始。\n" +
    "把使用者講的一句話變成一個行程，只輸出 JSON：{\"title\":\"15 字內\",\"date\":\"YYYY-MM-DD\",\"start\":\"HH:MM\" 或 null,\"end\":\"HH:MM\" 或 null,\"allDay\":true 或 false,\"location\":\"\",\"notes\":\"\",\"category\":\"工作|截止|生活|運動|學習|健康|其他\",\"repeat\":null 或 {\"freq\":\"daily|weekdays|weekly|biweekly|monthly\",\"days\":[\"一\"],\"until\":\"YYYY-MM-DD\" 或 null,\"class\":true 或 false}}\n" +
    "規則：「聽日/明天、後日、下星期三、月尾、15號」換算成實際日期；只講日子時取最近的未來日期；「下星期X」= 下一個日曆週的星期X。沒有日期 → 今日。" +
    "時間用 24 小時制（下午3點 = 15:00，晚上7點半 = 19:30，中午 = 12:00）；沒有時間 → allDay true。只有開始時間就按性質估計結束時間（例如會議 1 小時）。" +
    "交功課、考試、報名、deadline → 截止；會議、工作 → 工作；上課、溫習 → 學習；食飯、聚會、生日 → 生活；運動 → 運動；睇醫生 → 健康；其他 → 其他。" +
    "句子有「逢、每」才用 repeat；上課、班別（例如高一戊）→ class true。title 精簡，地點放 location，其他細節放 notes。";
  const base = String(ai.b || "https://api.deepseek.com").replace(/\/+$/, "");
  const url = /\/chat\/completions$/.test(base) ? base : base + "/chat/completions";
  const body = { model: ai.m || "deepseek-chat", temperature: 0, response_format: { type: "json_object" }, messages: [{ role: "system", content: sys }, { role: "user", content: text }] };
  const go = function (b) { return UrlFetchApp.fetch(url, { method: "post", contentType: "application/json", headers: { Authorization: "Bearer " + ai.k }, payload: JSON.stringify(b), muteHttpExceptions: true }); };
  let r = go(body);
  if (r.getResponseCode() === 400) { delete body.response_format; r = go(body); }
  if (r.getResponseCode() !== 200) return null;
  const c = String(JSON.parse(r.getContentText()).choices[0].message.content || "");
  const m = c.match(/\{[\s\S]*\}/);
  return m ? JSON.parse(m[0]) : null;
}

function siri_(text) {
  text = String(text || "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!text) return "未聽到內容，請再講一次。";
  const ai = aiCfg_(), tz = (ai && ai.tz) || tz_(), now = Date.now(), today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd");
  const okd = function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); };
  const okt = function (v) { return /^\d{2}:\d{2}$/.test(String(v || "")); };
  const mdw = function (ds) { const p = ds.split("-"); return Number(p[1]) + "月" + Number(p[2]) + "日（星期" + SIRI_WD[siriWd_(ds, tz)] + "）"; };
  let p = null;
  if (ai) { try { p = siriParse_(text, ai, tz); } catch (e) { p = null; } }
  let rec, say;
  if (p && p.title) {
    const ci = SIRI_CATS.map(function (c) { return c[0]; }).indexOf(String(p.category || ""));
    const allDay = !!p.allDay || !okt(p.start);
    const base = { title: String(p.title).slice(0, 60), allDay: allDay, start: allDay ? "" : p.start, end: allDay ? "" : (okt(p.end) ? p.end : ""), location: String(p.location || "").slice(0, 80), notes: String(p.notes || "").slice(0, 300), color: SIRI_CATS[ci < 0 ? 6 : ci][1] };
    const date = okd(p.date) ? p.date : today;
    const when = allDay ? "全日" : base.start + (base.end ? " 至 " + base.end : "");
    if (p.repeat && p.repeat.freq) {
      const fq = String(p.repeat.freq);
      const days = (p.repeat.days || []).map(function (d) { return SIRI_WD.indexOf(String(d).replace(/星期|週|周/g, "").trim()); }).filter(function (x) { return x >= 0; });
      const freq = fq === "daily" ? "d" : fq === "weekdays" ? "wd" : fq === "monthly" ? "m" : "w";
      rec = Object.assign({ id: "sr-" + Utilities.getUuid().replace(/-/g, "").slice(0, 14), cfg: "sr" }, base, {
        freq: freq, iv: fq === "biweekly" ? 2 : 1, days: freq === "w" ? (days.length ? days : [siriWd_(date, tz)]) : [], from: date,
        until: okd(p.repeat.until) ? p.repeat.until : "", skipHol: !!p.repeat.class, ex: [], rv: now, updatedAt: now, via: "siri" });
      if (p.repeat.class) rec.tt = 1;
      const rule = freq === "d" ? "每日" : freq === "wd" ? "逢星期一至五" : freq === "m" ? "每月" : (rec.iv > 1 ? "每兩週" : "逢") + "星期" + rec.days.map(function (d) { return SIRI_WD[d]; }).join("、");
      say = "已加入重複事項：" + rule + " " + when + "，" + base.title + "。打開 App 後會顯示每一次。";
    } else {
      rec = Object.assign({ id: "si-" + Utilities.getUuid().replace(/-/g, "").slice(0, 14), date: date }, base, { done: false, updatedAt: now, via: "siri" });
      say = "已加入：" + mdw(date) + " " + when + "，" + base.title + (base.location ? "，地點 " + base.location : "") + "。";
    }
  } else {
    rec = { id: "si-" + Utilities.getUuid().replace(/-/g, "").slice(0, 14), title: text.slice(0, 60), date: today, allDay: true, start: "", end: "", location: "", notes: "", color: "#8C97B8", done: false, updatedAt: now, via: "siri" };
    say = (ai ? "未能理解日期，已加入今日待辦：" : "已加入今日待辦：") + rec.title + "。";
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const f = getFile_(), data = readAll_(f);
    try { snapshot_(f, data.events); } catch (x) {}
    write_(f, merge_(data.events, [rec]), data);
  } finally {
    lock.releaseLock();
  }
  return say;
}
