import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { loadServer } from '../helpers/gas.mjs';

const b64u = (b) => Buffer.from(b).toString('base64url');
const fromB64u = (s) => Buffer.from(s, 'base64url');

// RFC 8291 解密（以 Node 內建加密庫獨立實作，用來驗證伺服器的加密結果）
function decrypt(body, ecdh, auth) {
  const salt = body.subarray(0, 16), idlen = body[20], keyid = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const uaPub = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(keyid);
  const prkKey = crypto.createHmac('sha256', auth).update(secret).digest();
  const ikm = crypto.createHmac('sha256', prkKey).update(Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, keyid, Buffer.from([1])])).digest();
  const prk = crypto.createHmac('sha256', salt).update(ikm).digest();
  const cek = crypto.createHmac('sha256', prk).update(Buffer.from('Content-Encoding: aes128gcm\0\x01', 'binary')).digest().subarray(0, 16);
  const nonce = crypto.createHmac('sha256', prk).update(Buffer.from('Content-Encoding: nonce\0\x01', 'binary')).digest().subarray(0, 12);
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.equal(pt[pt.length - 1], 2, '最後一個位元組應為 0x02 分隔符');
  assert.equal(body.readUInt32BE(16), 4096);
  return pt.subarray(0, pt.length - 1).toString('utf8');
}

function fakeSub() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { ecdh, auth, sub: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) } } };
}

test('AES-128-GCM 與 Node 結果一致', () => {
  const { api } = loadServer();
  for (const len of [0, 5, 16, 33, 200]) {
    const key = crypto.randomBytes(16), iv = crypto.randomBytes(12), pt = crypto.randomBytes(len);
    const c = crypto.createCipheriv('aes-128-gcm', key, iv);
    const want = Buffer.concat([c.update(pt), c.final(), c.getAuthTag()]);
    const got = Buffer.from(api.aesGcm_([...key], [...iv], [...pt]));
    assert.deepEqual(got, want, `長度 ${len}`);
  }
});

test('ES256 簽署可由標準函式庫驗證', () => {
  const { api } = loadServer();
  for (let i = 0; i < 3; i++) {
    const kp = api.genKey_();
    const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(Buffer.from(kp.pub.slice(1, 33))), y: b64u(Buffer.from(kp.pub.slice(33))) }, format: 'jwk' });
    const msg = Buffer.from('hello ' + i);
    const sig = Buffer.from(api.es256_([...msg], kp.d));
    assert.equal(sig.length, 64);
    assert.ok(crypto.verify('sha256', msg, { key: pub, dsaEncoding: 'ieee-p1363' }, sig));
  }
});

test('VAPID JWT 格式正確並可驗證', () => {
  const { api } = loadServer();
  const v = api.vapid_();
  const raw = fromB64u(v.pub);
  assert.equal(raw.length, 65);
  const jwt = api.vapidJwt_('https://web.push.apple.com', v);
  const [h, p, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(fromB64u(h)), { typ: 'JWT', alg: 'ES256' });
  const claims = JSON.parse(fromB64u(p));
  assert.equal(claims.aud, 'https://web.push.apple.com');
  assert.ok(claims.exp > Date.now() / 1000 && claims.exp < Date.now() / 1000 + 86400);
  const pub = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33)) }, format: 'jwk' });
  assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + p), { key: pub, dsaEncoding: 'ieee-p1363' }, fromB64u(s)));
  assert.equal(api.vapid_().pub, v.pub, '金鑰應保存並重用');
});

test('RFC 8291 加密內容可由瀏覽器端解密', () => {
  const { api } = loadServer();
  const { ecdh, auth, sub } = fakeSub();
  const text = JSON.stringify({ title: '明日：理工考試', body: '全日，記得預備 ✓' });
  const body = Buffer.from(api.encrypt_({ p256dh: sub.keys.p256dh, auth: sub.keys.auth }, text).map((x) => x & 255));
  assert.equal(decrypt(body, ecdh, auth), text);
});

test('訂閱、測試通知及取消訂閱', () => {
  const S = loadServer();
  const { ecdh, auth, sub } = fakeSub();
  assert.equal(S.post({ key: 'bad', act: 'sub', sub }).error, 'unauthorized');
  const r = S.post({ key: 'k1', act: 'sub', sub, tz: 'Asia/Macau', prefs: { brief: true } });
  assert.ok(r.ok && r.id);
  assert.equal(r.prefs.brief, true);
  assert.equal(r.prefs.ev, true);
  assert.equal(S.triggers.length, 1, '應自動建立排程');
  const t = S.post({ key: 'k1', act: 'pushtest', id: r.id });
  assert.ok(t.ok);
  const f = S.fetches.at(-1);
  assert.equal(f.url, sub.endpoint);
  assert.match(f.opt.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
  assert.equal(f.opt.headers['Content-Encoding'], 'aes128gcm');
  const msg = JSON.parse(decrypt(Buffer.from(f.opt.payload.map((x) => x & 255)), ecdh, auth));
  assert.equal(msg.title, '通知已開啟');
  assert.equal(S.post({ key: 'k1', act: 'subprefs', id: r.id, prefs: { cp: false } }).prefs.cp, false);
  assert.ok(S.post({ key: 'k1', act: 'unsub', id: r.id }).ok);
  assert.equal(S.post({ key: 'k1', act: 'pushtest', id: r.id }).error, 'no_subscription');
});

test('推送網址失效（410）會自動移除訂閱', () => {
  const S = loadServer({ fetch: () => 410 });
  const { sub } = fakeSub();
  const r = S.post({ key: 'k1', act: 'sub', sub });
  assert.equal(S.post({ key: 'k1', act: 'pushtest', id: r.id }).ok, false);
  assert.equal(JSON.parse(S.props.push).subs.length, 0);
});

// 2026-12-01（星期二）澳門時間
const T = (hm, day = '2026-12-01') => new Date(`${day}T${hm}:00+08:00`).getTime();
const EVS = [
  { id: 'a', title: '開會', date: '2026-12-01', start: '10:00', location: '會議室', updatedAt: 1 },
  { id: 'b', title: '理工考試', date: '2026-12-02', allDay: true, updatedAt: 1 },
  { id: 'c', title: '交報告', date: '2026-12-01', allDay: true, color: '#FFC94D', updatedAt: 1 },
  { id: 'd', title: '已完成', date: '2026-12-01', start: '10:00', done: true, updatedAt: 1 },
  { id: 'e', title: '已刪除', date: '2026-12-01', start: '10:00', deleted: true, updatedAt: 1 },
  { id: 'n1', cfg: 'note', kind: 'coupon', title: '超市', value: '滿 100 減 20', exp: '2026-12-04', updatedAt: 1 },
  { id: 'n2', cfg: 'note', kind: 'coupon', title: '已用', exp: '2026-12-01', used: true, updatedAt: 1 },
  { id: 'n3', cfg: 'note', kind: 'coupon', title: '咖啡', exp: '2026-12-01', updatedAt: 1 },
];
const SUB = { id: 's1', tz: 'Asia/Macau', prefs: { brief: true } };
const tags = (n) => [...n.map((x) => x.tag.split('-')[0] + ':' + x.title)].sort();

test('通知排程：行程提早提醒', () => {
  const { api } = loadServer();
  assert.deepEqual(tags(api.pushPlan_(EVS, SUB, T('09:45'))), ['ev:開會']);
  assert.match(api.pushPlan_(EVS, SUB, T('09:45'))[0].body, /15 分鐘後開始（10:00）・會議室/);
  assert.equal(api.pushPlan_(EVS, SUB, T('09:40')).filter((n) => n.tag.startsWith('ev')).length, 0, '未到時間');
  assert.equal(api.pushPlan_(EVS, SUB, T('10:10')).filter((n) => n.tag.startsWith('ev')).length, 0, '已開始太久不再提醒');
  assert.equal(api.pushPlan_(EVS, { ...SUB, prefs: { ev: false } }, T('09:45')).length, 0);
});

test('通知排程：截止、考試、優惠券、早晨摘要', () => {
  const { api } = loadServer();
  assert.deepEqual(tags(api.pushPlan_(EVS, SUB, T('20:02'))), ['dl1:明日：理工考試']);
  assert.deepEqual(tags(api.pushPlan_(EVS, SUB, T('08:03'))), ['dl0:今日：交報告']);
  assert.deepEqual(tags(api.pushPlan_(EVS, SUB, T('09:01'))), ['cp0:優惠券今日到期', 'cp3:優惠券3 日後到期']);
  assert.deepEqual(tags(api.pushPlan_(EVS, SUB, T('07:31'))), ['brief:今日 2 個行程']);
  assert.equal(api.pushPlan_(EVS, SUB, T('09:01')).find((n) => n.tag.startsWith('cp3')).body, '超市・滿 100 減 20');
});

test('通知排程：只在星期日晚上發出每週回顧', () => {
  const { api } = loadServer();
  const r = (d) => [...api.pushPlan_([], SUB, T('20:01', d)).map((n) => n.title)];
  assert.deepEqual(r('2026-12-06'), ['本週回顧']);
  assert.deepEqual(r('2026-12-05'), []);
});

test('排程執行：同一通知只發一次', () => {
  const data = JSON.stringify({ events: EVS });
  const S = loadServer({ files: { 'my-calendar-data.json': data } });
  const { sub } = fakeSub();
  S.post({ key: 'k1', act: 'sub', sub, prefs: { brief: false } });
  const n0 = S.fetches.length;
  const realNow = Date.now;
  try {
    S.ctx.Date.now = () => T('09:45');
    S.api.pushTick();
    assert.equal(S.fetches.length - n0, 1);
    S.api.pushTick();
    assert.equal(S.fetches.length - n0, 1, '不應重複發送');
  } finally {
    S.ctx.Date.now = realNow;
  }
});

test('同步：合併及每日快照（保留 14 日）', () => {
  const S = loadServer({ files: { 'my-calendar-data.json': JSON.stringify({ events: [{ id: 'x', title: '舊', updatedAt: 1 }] }) } });
  const r = S.post({ key: 'k1', events: [{ id: 'y', title: '新', updatedAt: 2 }] });
  assert.equal(r.server, 5);
  assert.deepEqual([...r.events.map((e) => e.id)].sort(), ['x', 'y']);
  const snaps = S.get({ key: 'k1', act: 'snaps' }).snaps;
  assert.equal(snaps.length, 1);
  assert.equal(snaps[0].count, 1);
  const one = S.get({ key: 'k1', act: 'snap', name: snaps[0].name });
  assert.deepEqual(one.events.map((e) => e.id), ['x'], '快照應為寫入前的內容');
  S.post({ key: 'k1', events: [] });
  assert.equal(S.get({ key: 'k1', act: 'snaps' }).snaps.length, 1, '同一日只保存一次');
  assert.equal(S.get({ key: 'k1', act: 'snap', name: '../x' }).error, 'bad_name');
  const fo = S.folders['my-calendar-backups'];
  for (let i = 1; i <= 20; i++) fo.createFile(`my-calendar-2026-10-${String(i).padStart(2, '0')}.json`, '{"events":[]}');
  S.props.snapDay = '';
  S.post({ key: 'k1', events: [] });
  const left = S.get({ key: 'k1', act: 'snaps' }).snaps.map((s) => s.name);
  assert.ok(left.length < 21 && left.length >= 14, '舊備份會按規則刪除');
});

test('備份保留：14 份每日＋12 週每週＋12 個月每月', () => {
  const { api } = loadServer();
  const names = [];
  for (let t = Date.UTC(2025, 0, 1); t <= Date.UTC(2026, 11, 1); t += 864e5) names.push(`my-calendar-${new Date(t).toISOString().slice(0, 10)}.json`);
  const keep = Object.keys(api.snapKeep_(names)).map((n) => n.slice(12, 22)).sort();
  assert.ok(keep.length <= 38 && keep.length >= 30, `保留 ${keep.length} 份`);
  for (let i = 0; i < 14; i++) assert.ok(keep.includes(new Date(Date.UTC(2026, 11, 1) - i * 864e5).toISOString().slice(0, 10)), '最近 14 日全部保留');
  assert.ok(keep.includes('2026-10-31') && keep.includes('2026-01-31'), '每月最後一份');
  assert.ok(!keep.includes('2025-12-31') && !keep.includes('2025-06-15'), '超過 12 個月的刪除');
  assert.ok(keep.includes('2026-09-20') && !keep.includes('2026-09-19'), '每週最後一份（星期日）');
});

test('Siri 加事項：未設定 AI 時加入今日全日待辦', () => {
  const s = loadServer({ files: { 'my-calendar-data.json': JSON.stringify({ events: [] }) } });
  const say = s.api.doGet({ parameter: { key: 'k1', act: 'siri', text: '買牛奶' } }).s;
  assert.match(say, /已加入今日待辦：買牛奶/);
  const ev = JSON.parse(s.root[0].content).events[0];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Macau' }).format(new Date());
  assert.equal(ev.title, '買牛奶'); assert.equal(ev.date, today); assert.equal(ev.allDay, true); assert.equal(ev.via, 'siri');
  assert.equal(s.api.doGet({ parameter: { key: 'bad', act: 'siri', text: 'x' } }).s, '同步密碼不正確');
});

test('Siri 加事項：AI 理解日期、時間及重複', () => {
  let reply = { title: '開會', date: '2026-12-05', start: '15:00', end: '16:00', allDay: false, location: '會議室', category: '工作', repeat: null };
  const s = loadServer({ files: { 'my-calendar-data.json': JSON.stringify({ events: [] }) },
    fetch: (url, opt) => /chat\/completions/.test(url) ? { code: 200, body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }) } : 201 });
  assert.equal(s.post({ key: 'k1', act: 'aikey', ai: { k: 'sk-x', b: 'https://api.deepseek.com', m: 'deepseek-chat' }, tz: 'Asia/Macau' }).on, true);
  const say = s.api.doGet({ parameter: { key: 'k1', act: 'siri', text: '星期六下晝三點開會' } }).s;
  assert.equal(say, '已加入：12月5日（星期六） 15:00 至 16:00，開會，地點 會議室。');
  const call = s.fetches.find((f) => /chat\/completions/.test(f.url));
  assert.equal(call.opt.headers.Authorization, 'Bearer sk-x');
  let evs = JSON.parse(s.root[0].content).events;
  assert.equal(evs[0].color, '#4F7BFF'); assert.equal(evs[0].start, '15:00');
  reply = { title: '高一戊', date: '2026-12-07', start: '08:00', end: '08:45', allDay: false, category: '學習', repeat: { freq: 'weekly', days: ['一', '三'], until: null, class: true } };
  const say2 = s.api.doGet({ parameter: { key: 'k1', act: 'siri', text: '逢星期一三八點高一戊上堂' } }).s;
  assert.match(say2, /已加入重複事項：逢星期一、三 08:00 至 08:45，高一戊/);
  evs = JSON.parse(s.root[0].content).events;
  const sr = evs.find((e) => e.cfg === 'sr');
  assert.deepEqual([...sr.days], [1, 3]); assert.equal(sr.tt, 1); assert.equal(sr.skipHol, true); assert.equal(sr.from, '2026-12-07');
  assert.equal(s.post({ key: 'k1', act: 'aikey', ai: null }).on, false);
  assert.equal(s.props.ai, undefined);
});
