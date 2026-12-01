// 我的日曆：iPhone 主畫面小工具（Scriptable）
// 由日曆 App 自動產生，已包含你的同步網址及密碼。
// 細：待辦＋概覽　中：月曆＋待辦＋概覽　大（全覽）：月曆＋未來 7 天＋清單＋優惠券＋健身
// 清單、優惠券、健身只在有資料時才顯示
const SYNC_URL = "__URL__";
const SYNC_KEY = "__KEY__";
const APP_URL = "__APP__";

const C = {
  ink: new Color("#EAF0FF"),
  muted: new Color("#8B96C2"),
  faint: new Color("#56628F"),
  cyan: new Color("#4FE3FF"),
  red: new Color("#FF5C7A"),
  orange: new Color("#FF9E5E"),
  yellow: new Color("#FFC94D"),
  green: new Color("#3FE0A5"),
  sat: new Color("#8FB4FF"),
  sun: new Color("#FF7B8E"),
  leave: new Color("#FFA36B"),
  dark: new Color("#061032"),
  week: new Color("#7FD8FF", 0.08)
};
const WK = ["日", "一", "二", "三", "四", "五", "六"];
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// 按手機螢幕估算小工具尺寸（寧小勿大，避免右邊被裁走）
const SCR = Device.screenSize();
const sw = Math.min(SCR.width, SCR.height), sh = Math.max(SCR.width, SCR.height);
const SZ = sw >= 428 ? [170, 364, 382] : sw >= 414 ? (sh >= 890 ? [169, 360, 379] : [159, 348, 357])
  : sw >= 390 ? [158, 338, 354] : sw >= 375 ? (sh >= 800 ? [155, 329, 345] : [148, 321, 324])
  : sw >= 360 ? [155, 329, 345] : [141, 292, 311];
const SMALL = SZ[0], WIDE = SZ[1], TALL = SZ[2];

async function loadEvents() {
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.documentsDirectory(), "my-calendar-widget-cache.json");
  try {
    const req = new Request(SYNC_URL + "?key=" + encodeURIComponent(SYNC_KEY));
    req.timeoutInterval = 20;
    const j = await req.loadJSON();
    if (j && j.ok) {
      fm.writeString(cache, JSON.stringify({ at: Date.now(), events: j.events || [] }));
      return { events: j.events || [], at: Date.now(), offline: false, empty: false };
    }
  } catch (e) {}
  if (fm.fileExists(cache)) {
    const c = JSON.parse(fm.readString(cache));
    return { events: c.events || [], at: c.at, offline: true, empty: false };
  }
  return { events: [], at: 0, offline: true, empty: true };
}

const data = await loadEvents();
const now = new Date();
const T = ymd(now), TM = ymd(addDays(now, 1)), END = ymd(addDays(now, 7)), BACK = ymd(addDays(now, -30));
const live = data.events.filter(e => e && !e.deleted && !e.cfg && !e.nt && e.date);
const sk = e => (e.allDay || !e.start) ? "00:00" : e.start;
const byTime = (a, b) => (a.date + sk(a)).localeCompare(b.date + sk(b));
const todo = live.filter(e => !e.done && e.date === T).sort(byTime);
const upcoming = live.filter(e => !e.done && e.date >= T && e.date < END).sort(byTime);
const overdue = live.filter(e => !e.done && e.src !== "gcal" && e.date < T && e.date >= BACK && (e.allDay || !e.start || e.color === "#FFC94D"));
const fam = config.widgetFamily || "large";
const dd = ds => Math.round((new Date(ds + "T00:00:00") - new Date(T + "T00:00:00")) / 864e5);
const CP = data.events.filter(e => e && e.cfg === "note" && !e.deleted && e.kind === "coupon" && !e.used && e.exp && e.exp >= T).sort((a, b) => a.exp.localeCompare(b.exp));
const cpSoon = CP.filter(c => dd(c.exp) <= 7);

// 清單：只計仍有未完成事項的清單
const LISTS = data.events.filter(e => e && e.cfg === "list" && !e.deleted).sort((a, b) => (a.order || 0) - (b.order || 0));
const ITEMS = data.events.filter(e => e && e.cfg === "li" && !e.deleted);
const openLists = LISTS.map(l => {
  const it = ITEMS.filter(x => x.list === l.id).sort((a, b) => (a.order || 0) - (b.order || 0));
  return { l, it, left: it.filter(x => !x.done) };
}).filter(x => x.left.length);
const lsDone = openLists.reduce((a, x) => a + x.it.length - x.left.length, 0);
const lsAll = openLists.reduce((a, x) => a + x.it.length, 0);
// 健身：運動分類並已打卡／完成／有紀錄組數
const isWorkout = e => String(e.color || "").toUpperCase() === "#3FE0A5" && !!(e.geo || e.wkLive || e.done || (e.wk && e.wk.length));
const MON = addDays(now, -((now.getDay() + 6) % 7));
const weekDays = [0, 1, 2, 3, 4, 5, 6].map(i => ymd(addDays(MON, i)));
const gymWeek = live.filter(e => isWorkout(e) && e.date >= weekDays[0] && e.date <= weekDays[6]);
const gymSet = new Set(gymWeek.map(e => e.date));
const gymPlan = new Set(live.filter(e => String(e.color || "").toUpperCase() === "#3FE0A5" && !isWorkout(e) && e.date >= T).map(e => e.date));
const gymPast = live.filter(e => isWorkout(e) && e.date <= T).sort((a, b) => (b.date + (b.start || "")).localeCompare(a.date + (a.start || "")));
// 有資料先顯示：清單要有未完成事項；優惠券要有未用及未過期；健身要最近 14 天做過或未來 7 天已安排
const SHOW_LIST = openLists.length > 0;
const SHOW_CP = CP.length > 0;
const SHOW_GYM = gymWeek.length > 0 || (gymPast[0] && gymPast[0].date >= ymd(addDays(now, -14))) || [...gymPlan].some(d => d < END);
const HAS_STATS = SHOW_LIST || SHOW_CP || SHOW_GYM;

const HCFG = data.events.find(e => e && e.id === "cfg-holidays" && !e.deleted);
const HLIST = HCFG && Array.isArray(HCFG.list) ? HCFG.list : [];
function holOn(ds) {
  return HLIST.filter(h => {
    if (!h || !h.date) return false;
    const a = h.date, b = h.end && h.end >= h.date ? h.end : h.date;
    if (h.yearly) { const md = ds.slice(5), am = a.slice(5), bm = b.slice(5); return am <= bm ? (md >= am && md <= bm) : (md >= am || md <= bm); }
    return ds >= a && ds <= b;
  });
}
function dayColor(d, ds) {
  const hs = holOn(ds);
  if (d.getDay() === 0 || hs.some(h => h.type !== "own")) return C.sun;
  if (hs.length) return C.leave;
  if (d.getDay() === 6) return C.sat;
  return null;
}
const HOL = holOn(T);
const DAY_COLOR = dayColor(now, T);
const byDay = {};
for (const e of live) (byDay[e.date] = byDay[e.date] || []).push(e);
const cpDay = {};
for (const c of CP) (cpDay[c.exp] = cpDay[c.exp] || []).push(c);

function txt(p, s, size, color, bold, lines) {
  const t = p.addText(s);
  t.font = bold ? Font.boldSystemFont(size) : Font.mediumSystemFont(size);
  t.textColor = color;
  if (lines) t.lineLimit = lines;
  return t;
}
function whenOf(e, short) {
  const allDay = e.allDay || !e.start;
  if (e.date === T) return allDay ? "全日" : e.start;
  if (e.date === TM) return short || allDay ? "明天" : "明 " + e.start;
  return "週" + WK[new Date(e.date + "T00:00:00").getDay()];
}
// 一行行程：左邊時間或日子，右邊標題
function rowTo(p, e, o) {
  const s = p.addStack();
  s.centerAlignContent();
  s.spacing = 6;
  const bar = s.addStack();
  bar.size = new Size(3, o.bar);
  bar.cornerRadius = 1.5;
  bar.backgroundColor = new Color(e.color || "#4F7BFF");
  const ts = s.addStack();
  ts.size = new Size(o.col, 0);
  const w = whenOf(e, o.short);
  const tt = txt(ts, w, o.font - 1.5, e.date === T ? C.muted : C.cyan, false, 1);
  tt.minimumScaleFactor = 0.8;
  ts.addSpacer();
  txt(s, e.title || "", o.font, C.ink, false, 1);
  s.addSpacer();
  p.addSpacer(o.gap);
}
function cpRowTo(p, c, o) {
  const s = p.addStack();
  s.centerAlignContent();
  s.spacing = 6;
  const bar = s.addStack();
  bar.size = new Size(3, o.bar);
  bar.cornerRadius = 1.5;
  bar.backgroundColor = C.orange;
  const ts = s.addStack();
  ts.size = new Size(o.col, 0);
  const d = dd(c.exp);
  const tt = txt(ts, d === 0 ? "今日" : d === 1 ? "明天" : d + " 天", o.font - 1.5, d <= 3 ? C.orange : C.muted, true, 1);
  tt.minimumScaleFactor = 0.8;
  ts.addSpacer();
  txt(s, (c.title || "優惠券") + (c.value ? "　" + c.value : ""), o.font, C.orange, false, 1);
  s.addSpacer();
  p.addSpacer(o.gap);
}
function moreTo(p, n, size) {
  if (n > 0) txt(p, "另有 " + n + " 項", size || 10, C.faint);
}
function footer(p, more) {
  const at = data.at ? new Date(data.at) : null;
  const f = p.addStack();
  f.centerAlignContent();
  txt(f, data.empty ? "未能連線，請檢查同步設定" : (data.offline ? "離線，顯示 " : "更新於 ") + (at ? pad(at.getHours()) + ":" + pad(at.getMinutes()) : ""), 9.5, C.faint, false, 1);
  f.addSpacer();
  if (more > 0) txt(f, "未來 7 天另有 " + more + " 項", 10, C.muted, false, 1);
}
function base() {
  const w = new ListWidget();
  const g = new LinearGradient();
  g.colors = [new Color("#1A2C7A"), new Color("#060A1C")];
  g.locations = [0, 1];
  g.startPoint = new Point(1, 0);
  g.endPoint = new Point(0, 1);
  w.backgroundGradient = g;
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  return w;
}
function status() {
  if (todo.length) return "今日 " + todo.length + " 項待辦";
  if (upcoming.length) return "今日沒有待辦";
  return "未來 7 天沒有待辦";
}
function header(w, big) {
  const head = w.addStack();
  head.centerAlignContent();
  txt(head, String(now.getDate()), big, DAY_COLOR || C.ink, true);
  head.addSpacer(8);
  const hv = head.addStack();
  hv.layoutVertically();
  txt(hv, (now.getMonth() + 1) + "月　" + (HOL.length ? HOL[0].name : "星期" + WK[now.getDay()]), 11, DAY_COLOR || C.muted, false, 1);
  txt(hv, status(), 12.5, C.cyan, true, 1);
  head.addSpacer();
  if (overdue.length && fam !== "small") txt(head, "逾期 " + overdue.length, 11, C.red, true);
}

// 字體：圓角數字（舊版 Scriptable 沒有就用普通粗體）
const RF = (name, size) => (typeof Font[name] === "function" ? Font[name](size) : Font.boldSystemFont(size));
// 今日標記：剛好嵌入本週底色入面的玻璃感發光方塊（圓角與底色同心），深色圓角粗體數字；
// 大尺寸連當日圓點一齊放入方塊，圓點改為深色以保持和諧
function todayChip(cell, o, cols) {
  const r = Math.min(8, o.ch / 2) - 1;
  const W = o.dots ? Math.min(o.cw - 8, Math.round(o.ch * 1.55)) : o.cw - 2;
  const H = o.ch - 2;
  const chip = cell.addStack();
  chip.size = new Size(W, H);
  chip.cornerRadius = r;
  const g = new LinearGradient();
  g.colors = [new Color("#D6FCFF"), new Color("#62E7FF"), new Color("#26BBFF")];
  g.locations = [0, 0.5, 1];
  g.startPoint = new Point(0.5, 0);
  g.endPoint = new Point(0.5, 1);
  chip.backgroundGradient = g;
  chip.borderWidth = 0.75;
  chip.borderColor = new Color("#FFFFFF", 0.6);
  chip.centerAlignContent();
  const col = chip.addStack();
  col.layoutVertically();
  col.centerAlignContent();
  const t = col.addText(String(now.getDate()));
  t.font = RF("heavyRoundedSystemFont", o.num + 1);
  t.textColor = new Color("#03123A");
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  if (o.dots && cols.length) {
    col.addSpacer(1);
    const dr = col.addStack();
    dr.spacing = 2;
    cols.forEach(() => {
      const dot = dr.addStack();
      dot.size = new Size(4, 4);
      dot.cornerRadius = 2;
      dot.backgroundColor = new Color("#03123A", 0.55);
    });
  }
}

// 月曆。注意：細小格子內不可用 addSpacer()（彈性間距最少佔 8pt，會把數字擠走），改用置中及 padding。
function calendar(parent, o) {
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const start = addDays(first, -lead);
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const rows = Math.ceil((lead + days) / 7);
  const box = parent.addStack();
  box.layoutVertically();
  if (o.title) {
    txt(box, now.getFullYear() + "年" + (now.getMonth() + 1) + "月", o.head + 2.5, C.ink, true, 1);
    box.addSpacer(3);
  }
  const hr = box.addStack();
  ["一", "二", "三", "四", "五", "六", "日"].forEach((x, i) => {
    const c = hr.addStack();
    c.layoutVertically();
    c.size = new Size(o.cw, o.head + 6);
    c.centerAlignContent();
    const isCol = i === (now.getDay() + 6) % 7;
    const t = txt(c, x, o.head, isCol ? C.cyan : i === 5 ? C.sat : i === 6 ? C.sun : C.faint, isCol, 1);
    t.minimumScaleFactor = 0.7;
  });
  for (let r = 0; r < rows; r++) {
    const row = box.addStack();
    const thisWeek = T >= ymd(addDays(start, r * 7)) && T <= ymd(addDays(start, r * 7 + 6));
    if (thisWeek) { row.backgroundColor = C.week; row.cornerRadius = Math.min(8, o.ch / 2); }
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, r * 7 + i), ds = ymd(d);
      const cell = row.addStack();
      cell.size = new Size(o.cw, o.ch);
      cell.centerAlignContent();
      if (d.getMonth() !== now.getMonth()) continue;
      const isT = ds === T, ev = byDay[ds] || [], cps = cpDay[ds] || [];
      if (isT) {
        const cols = [];
        for (const e of ev) { const c = String(e.color || "#4F7BFF").toUpperCase(); if (!cols.includes(c)) cols.push(c); if (cols.length >= 3) break; }
        if (cps.length) { if (cols.length >= 3) cols.pop(); cols.push("#FF9E5E"); }
        todayChip(cell, o, cols);
        continue;
      }
      const inner = cell.addStack();
      inner.layoutVertically();
      inner.size = new Size(o.cw, 0);
      inner.centerAlignContent();
      const nb = inner.addStack();
      nb.layoutVertically();
      nb.size = new Size(o.d, o.d);
      nb.cornerRadius = o.d / 2;
      nb.centerAlignContent();
      nb.setPadding(Math.max(0, (o.d - o.num * 1.2) / 2), 0, 0, 0);
      let col = isT ? C.dark : dayColor(d, ds) || (ds < T ? C.faint : C.ink);
      if (!o.dots && !isT) {
        if (cps.length) col = C.orange;
        else if (ev.some(e => !e.done) && ds >= T && !dayColor(d, ds)) col = C.ink;
        else if (!dayColor(d, ds)) col = C.faint;
      }
      const t = nb.addText(String(d.getDate()));
      t.font = (!o.dots && (ev.length || cps.length)) ? RF("boldRoundedSystemFont", o.num) : RF("mediumRoundedSystemFont", o.num);
      t.textColor = col;
      t.lineLimit = 1;
      t.minimumScaleFactor = 0.7;
      if (o.dots) {
        const cols = [];
        for (const e of ev) {
          const c = String(e.color || "#4F7BFF").toUpperCase();
          if (!cols.includes(c)) cols.push(c);
          if (cols.length >= 3) break;
        }
        if (cps.length) { if (cols.length >= 3) cols.pop(); cols.push("#FF9E5E"); }
        inner.addSpacer(2);
        const dr = inner.addStack();
        dr.spacing = 2;
        if (!cols.length) { const ph = dr.addStack(); ph.size = new Size(4, 4); }
        cols.forEach(c => {
          const dot = dr.addStack();
          dot.size = new Size(4, 4);
          dot.cornerRadius = 2;
          dot.backgroundColor = new Color(c, ds < T ? 0.45 : 1);
        });
      }
    }
  }
  return { box, rows };
}

// 按可用高度（pt）分配行程同優惠券；inlineMore=true 時「另有 N 項」交由頁腳顯示。回傳未顯示的行程數目。
function agenda(p, hAvail, o, inlineMore) {
  const rowH = o.font * 1.25 + o.gap, moreH = (o.font - 2.5) * 1.25 + 1, sep = 2;
  const nU = upcoming.length, nC = cpSoon.length;
  const urgent = cpSoon.filter(c => dd(c.exp) <= 3).length;
  const need = (e, c) => (e + c) * rowH + (e && c ? sep : 0) + (!inlineMore && nU > e ? moreH : 0);
  let cpN = o.noCp ? 0 : nC ? Math.min(nC, Math.max(1, Math.min(2, urgent))) : 0;
  let evN = nU;
  while (evN > 0 && need(evN, cpN) > hAvail) evN--;
  if (evN === 0 && nU) { while (cpN > 0 && need(1, cpN) > hAvail) cpN--; if (need(1, cpN) <= hAvail) evN = 1; }
  while (cpN > 0 && need(evN, cpN) > hAvail) cpN--;
  while (!o.noCp && cpN < nC && need(evN, cpN + 1) <= hAvail) cpN++;
  upcoming.slice(0, evN).forEach(e => rowTo(p, e, o));
  if (!inlineMore && nU > evN) moreTo(p, nU - evN, o.font - 2.5);
  if (cpN && evN) p.addSpacer(sep);
  cpSoon.slice(0, cpN).forEach(c => cpRowTo(p, c, o));
  if (!o.noCp && !o.noHint && nC > cpN && cpN && hAvail - need(evN, cpN) >= moreH) txt(p, "另有 " + (nC - cpN) + " 張優惠券將於 7 天內到期", o.font - 2.5, C.faint, false, 1);
  return nU - evN;
}

// 概覽一行：清單進度、優惠券數目、本週健身次數
function statsRow(p, compact) {
  const s = p.addStack();
  s.centerAlignContent();
  const seg = (label, val, col) => {
    txt(s, label, compact ? 9.5 : 10, C.faint, false, 1);
    s.addSpacer(3);
    txt(s, val, compact ? 10.5 : 11, col, true, 1);
  };
  const parts = [];
  if (SHOW_LIST) parts.push(["清單", lsDone + "/" + lsAll, C.yellow]);
  if (SHOW_CP) parts.push([compact ? "券" : "優惠券", String(CP.length), C.orange]);
  if (SHOW_GYM) parts.push(["健身", gymWeek.length + "次", C.green]);
  parts.forEach((x, i) => { if (i) s.addSpacer(compact ? 7 : 10); seg(x[0], x[1], x[2]); });
  s.addSpacer();
}
// 分區標題：左邊色條＋名稱，右邊補充
function label(p, name, col, right) {
  const s = p.addStack();
  s.centerAlignContent();
  const b = s.addStack();
  b.size = new Size(3, 10);
  b.cornerRadius = 1.5;
  b.backgroundColor = col;
  s.addSpacer(5);
  txt(s, name, 10.5, col, true, 1);
  s.addSpacer();
  if (right) txt(s, right, 10, C.muted, false, 1);
}
function listBlock(p, W, n) {
  const x = openLists[0];
  label(p, x ? "清單　" + x.l.name : "清單", C.yellow, x ? (x.it.length - x.left.length) + "/" + x.it.length : "");
  p.addSpacer(3);
  if (!x) { txt(p, LISTS.length ? "全部完成" : "未有清單", 11, C.faint, false, 1); return; }
  const bar = p.addStack();
  bar.size = new Size(W, 4);
  bar.cornerRadius = 2;
  bar.backgroundColor = new Color("#FFFFFF", 0.1);
  const iw = Math.max(4, Math.round(W * (x.it.length - x.left.length) / x.it.length));
  const fill = bar.addStack();
  fill.size = new Size(W - iw < 8 ? W : iw, 4);
  fill.cornerRadius = 2;
  fill.backgroundColor = C.yellow;
  if (W - iw >= 8) bar.addSpacer();
  p.addSpacer(4);
  x.left.slice(0, n).forEach(it => {
    const r = p.addStack();
    r.centerAlignContent();
    txt(r, "○ " + (it.text || ""), 11, C.ink, false, 1);
    r.addSpacer();
    p.addSpacer(1);
  });
  const more = x.left.length - n + openLists.slice(1).reduce((a, y) => a + y.left.length, 0);
  return more;
}
function couponBlock(p, n) {
  label(p, "優惠券", C.orange, CP.length ? "共 " + CP.length + " 張" : "");
  p.addSpacer(3);
  if (!CP.length) { txt(p, "未有優惠券", 11, C.faint, false, 1); return; }
  CP.slice(0, n).forEach(c => {
    const r = p.addStack();
    r.centerAlignContent();
    const d = dd(c.exp);
    const ts = r.addStack();
    ts.size = new Size(28, 0);
    const t = txt(ts, d === 0 ? "今日" : d === 1 ? "明天" : d + "天", 10.5, d <= 3 ? C.orange : C.muted, true, 1);
    t.minimumScaleFactor = 0.8;
    ts.addSpacer();
    r.addSpacer(4);
    txt(r, (c.title || "優惠券") + (c.value ? " " + c.value : ""), 11.5, d <= 3 ? C.orange : C.ink, false, 1);
    r.addSpacer();
    p.addSpacer(1.5);
  });
}
function gymBlock(p, W, extra) {
  label(p, "健身", C.green, "本週 " + gymWeek.length + " 次");
  p.addSpacer(4);
  const r = p.addStack();
  const gap = 3, sq = Math.floor((W - gap * 6) / 7);
  r.spacing = gap;
  ["一", "二", "三", "四", "五", "六", "日"].forEach((w, i) => {
    const ds = weekDays[i], did = gymSet.has(ds), plan = !did && gymPlan.has(ds);
    const c = r.addStack();
    c.size = new Size(sq, 17);
    c.cornerRadius = 4;
    c.centerAlignContent();
    c.backgroundColor = did ? C.green : plan ? new Color("#3FE0A5", 0.22) : new Color("#FFFFFF", 0.06);
    if (ds === T) { c.borderWidth = 1.5; c.borderColor = C.cyan; }
    const t = txt(c, w, 9, did ? C.dark : ds < T ? C.faint : C.muted, did, 1);
    t.minimumScaleFactor = 0.7;
  });
  if (extra) {
    p.addSpacer(4);
    const last = gymPast[0], nx = [...gymPlan].sort()[0];
    const day = ds => { const d = dd(ds); return d === 0 ? "今日" : d === -1 ? "昨日" : d === 1 ? "明天" : (+ds.slice(5, 7)) + "月" + (+ds.slice(8)) + "日"; };
    const parts = [];
    if (last) parts.push("上次 " + day(last.date));
    if (nx) { const ne = live.filter(e => e.date === nx && String(e.color || "").toUpperCase() === "#3FE0A5" && !isWorkout(e)).sort(byTime)[0]; parts.push("下次 " + day(nx) + (ne && ne.start && !ne.allDay ? " " + ne.start : "")); }
    if (parts.length) txt(p, parts.join("　"), 10.5, C.muted, false, 1);
  }
}
const LIST_H = n => 10.5 * 1.25 + 3 + 4 + 4 + n * (11 * 1.25 + 1);
const CP_H = n => 10.5 * 1.25 + 3 + n * (11.5 * 1.25 + 1.5);
const GYM_H = 10.5 * 1.25 + 4 + 17, GYM_X = 4 + 10.5 * 1.25;

function accessory() {
  const lw = new ListWidget();
  txt(lw, status(), 13, Color.white(), true);
  const e = upcoming[0];
  if (e) txt(lw, whenOf(e) + " " + e.title, 12, Color.white(), false, 1);
  else if (cpSoon[0]) txt(lw, "優惠券：" + (cpSoon[0].title || cpSoon[0].value), 12, Color.white(), false, 1);
  lw.url = APP_URL;
  return lw;
}

function small() {
  const w = base();
  w.setPadding(14, 14, 12, 14);
  header(w, 30);
  w.addSpacer(8);
  const o = { bar: 12, col: 37, font: 11.5, gap: 3, short: true, noHint: true };
  agenda(w, SMALL - 26 - 36 - 8 - (HAS_STATS ? 15 : 0), o);
  w.addSpacer();
  if (HAS_STATS) statsRow(w, true);
  return w;
}

function medium() {
  const w = base();
  const P = 12;
  w.setPadding(P, 14, P, 14);
  const innerW = WIDE - 28, innerH = SMALL - P * 2;
  const h = w.addStack();
  h.layoutHorizontally();
  h.topAlignContent();
  const cw = Math.floor(Math.min(20, (innerW * 0.43) / 7));
  const ch = Math.floor(((innerH - 30) / 6) * 2) / 2;
  const cal = calendar(h, { cw, ch, d: Math.min(ch, cw - 2), num: 9.5, head: 8, dots: false, title: true });
  const calH = 10.5 * 1.2 + 3 + 14 + cal.rows * ch;
  h.addSpacer(12);
  const r = h.addStack();
  r.layoutVertically();
  txt(r, (now.getMonth() + 1) + "月" + now.getDate() + "日　" + (HOL.length ? HOL[0].name : "星期" + WK[now.getDay()]), 12.5, DAY_COLOR || C.ink, true, 1);
  txt(r, status() + (overdue.length ? "　逾期 " + overdue.length : ""), 10.5, C.cyan, false, 1);
  r.addSpacer(6);
  const o = { bar: 12, col: 37, font: 11.5, gap: 3.5, short: true };
  agenda(r, Math.min(innerH, calH) - 15 - 12.6 - 6 - 2 - (HAS_STATS || data.empty || data.offline ? 17 : 0), o);
  r.addSpacer();
  if (data.empty || data.offline) footer(r);
  else if (HAS_STATS) statsRow(r, false);
  return w;
}

function large() {
  const w = base();
  const PX = 15, PT = 14, PB = 12;
  w.setPadding(PT, PX, PB, PX);
  const innerW = WIDE - PX * 2, innerH = TALL - PT - PB;
  // 頂部：日期、待辦狀態、逾期及更新時間
  const head = w.addStack();
  head.centerAlignContent();
  txt(head, String(now.getDate()), 26, DAY_COLOR || C.ink, true);
  head.addSpacer(8);
  const hv = head.addStack();
  hv.layoutVertically();
  txt(hv, (now.getMonth() + 1) + "月　" + (HOL.length ? HOL[0].name : "星期" + WK[now.getDay()]), 11, DAY_COLOR || C.muted, false, 1);
  txt(hv, status(), 12.5, C.cyan, true, 1);
  head.addSpacer();
  const hr = head.addStack();
  hr.layoutVertically();
  const at = data.at ? new Date(data.at) : null;
  if (overdue.length) txt(hr, "逾期 " + overdue.length, 11, C.red, true, 1);
  txt(hr, data.empty ? "未能連線" : (data.offline ? "離線 " : "更新 ") + (at ? pad(at.getHours()) + ":" + pad(at.getMinutes()) : ""), 9, data.offline ? C.orange : C.faint, false, 1);
  w.addSpacer(6);
  // 月曆：高度按手機尺寸調整，下面最少留 132pt 畀各分區
  const cw = Math.floor((innerW - 2) / 7);
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const rows = Math.ceil((((first.getDay() + 6) % 7) + new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()) / 7);
  const ch = Math.max(19, Math.min(23, Math.floor((innerH - 32 - 6 - 15.5 - 8 - 132) / rows)));
  calendar(w, { cw, ch, d: ch - 6, num: ch >= 22 ? 11.5 : 10.5, head: 9.5, dots: true, title: false });
  w.addSpacer(8);
  const bottomH = innerH - 32 - 6 - 15.5 - rows * ch - 8 - 2;
  // 下半：左邊未來 7 天；右邊只放有資料的清單／優惠券／健身，全部都冇就用全闊
  const RW = HAS_STATS ? Math.floor(innerW * 0.45) : 0, LW = innerW - RW - (HAS_STATS ? 12 : 0);
  const b = w.addStack();
  b.topAlignContent();
  const l = b.addStack();
  l.layoutVertically();
  l.size = new Size(LW, 0);
  label(l, "未來 7 天", C.cyan, upcoming.length ? upcoming.length + " 項" : "");
  l.addSpacer(4);
  if (!upcoming.length) txt(l, "沒有待辦，好好休息", 11.5, C.faint, false, 1);
  agenda(l, bottomH - 10.5 * 1.25 - 4, { bar: 12, col: 52, font: 12, gap: 4, short: false, noCp: true });
  l.addSpacer();
  if (HAS_STATS) {
    b.addSpacer(12);
    const r = b.addStack();
    r.layoutVertically();
    r.size = new Size(RW, 0);
    const lsMax = SHOW_LIST ? Math.min(4, openLists[0].left.length) : 0, cpMax = SHOW_CP ? Math.min(4, CP.length) : 0;
    let li = Math.min(1, lsMax), cp = Math.min(1, cpMax), gx = false;
    const blocks = () => (SHOW_LIST ? 1 : 0) + (SHOW_CP ? 1 : 0) + (SHOW_GYM ? 1 : 0);
    const need = () => (SHOW_LIST ? LIST_H(li) : 0) + (SHOW_CP ? CP_H(cp) : 0) + (SHOW_GYM ? GYM_H + (gx ? GYM_X : 0) : 0) + (blocks() - 1) * 7;
    if (need() > bottomH) li = 0;
    // 有空位就逐項加多：清單、優惠券輪流，最後加健身上次／下次
    let grew = true;
    while (grew) {
      grew = false;
      if (li < lsMax) { li++; if (need() <= bottomH) grew = true; else li--; }
      if (cp < cpMax) { cp++; if (need() <= bottomH) grew = true; else cp--; }
    }
    if (SHOW_GYM) { gx = true; if (need() > bottomH) gx = false; }
    let first = true;
    const gap = () => { if (!first) r.addSpacer(7); first = false; };
    if (SHOW_LIST) { gap(); listBlock(r, RW, li); }
    if (SHOW_CP) { gap(); couponBlock(r, cp); }
    if (SHOW_GYM) { gap(); gymBlock(r, RW, gx); }
    r.addSpacer();
  }
  w.addSpacer();
  return w;
}

const widget = fam.startsWith("accessory") ? accessory() : fam === "small" ? small() : fam === "medium" ? medium() : large();
if (config.runsInWidget) Script.setWidget(widget);
else if (fam === "medium") await widget.presentMedium();
else if (fam === "small") await widget.presentSmall();
else await widget.presentLarge();
Script.complete();
