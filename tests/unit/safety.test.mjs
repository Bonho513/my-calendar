import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from '../helpers/app.mjs';

const S = loadApp(['260-safety.js'], ['planRestore', 'countNewDeletes', 'aiSplitDeletes', 'sfPrune', 'sfSummary']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const byId = (l) => Object.fromEntries(plain(l).map((e) => [e.id, e]));

test('還原：恢復、移除、改回，並以新時間戳記寫回', () => {
  const snap = [
    { id: 'a', title: '開會', date: '2026-12-01', updatedAt: 5 },
    { id: 'b', title: '舊標題', date: '2026-12-02', updatedAt: 5 },
    { id: 'c', title: '已刪除後想救回', date: '2026-12-03', updatedAt: 5, gcId: 'g1', gcKey: 'g1' },
    { id: 'z', title: '雲端已清走的舊項目', date: '2026-10-01', updatedAt: 5 },
  ];
  const cur = [
    { id: 'a', title: '開會', date: '2026-12-01', updatedAt: 9, gcId: 'ga', gcPushed: 9 },
    { id: 'b', title: '新標題', date: '2026-12-02', updatedAt: 9, gcId: 'gb', gcKey: 'gb' },
    { id: 'c', title: '已刪除後想救回', date: '2026-12-03', deleted: true, updatedAt: 9 },
    { id: 'd', title: '快照之後新增', date: '2026-12-04', updatedAt: 9 },
    { id: 'v', cfg: 'vault', ct: 'xxx', updatedAt: 9 },
    { id: 'cfg-vault', cfg: 'vaultkey', kid: 'k2', updatedAt: 9 },
  ];
  const p = S.planRestore(cur, snap, 100);
  const m = byId(p.events);
  assert.equal(p.count, 4);
  assert.deepEqual([...p.added.map((e) => e.id)].sort(), ['c', 'z']);
  assert.deepEqual([...p.removed.map((e) => e.id)], ['d']);
  assert.deepEqual([...p.changed.map((e) => e.id)], ['b']);
  assert.equal(m.a.updatedAt, 9, '相同內容不應改動');
  assert.equal(m.b.title, '舊標題');
  assert.equal(m.b.updatedAt, 100);
  assert.equal(m.b.gcId, 'gb', '保留現時的 Google 日曆連結，避免重複');
  assert.equal(m.c.deleted, undefined);
  assert.equal(m.c.gcId, undefined, '救回的項目要重新建立 Google 日曆行程');
  assert.equal(m.d.deleted, true);
  assert.equal(m.d.updatedAt, 100);
  assert.equal(m.v.updatedAt, 9, '備忘錄不受影響');
  assert.equal(m['cfg-vault'].kid, 'k2');
  assert.equal(cur[1].title, '新標題', '不應改動傳入的陣列');
});

test('還原到相同內容：沒有任何改動', () => {
  const cur = [{ id: 'a', title: 'x', updatedAt: 3 }];
  const p = S.planRestore(cur, [{ id: 'a', title: 'x', updatedAt: 1 }], 100);
  assert.equal(p.count, 0);
  assert.deepEqual(plain(p.events), cur);
});

test('偵測大量刪除', () => {
  const before = Array.from({ length: 12 }, (_, i) => ({ id: 'e' + i, title: 't' }));
  const after = before.map((e, i) => (i < 11 ? { ...e, deleted: true } : e));
  assert.equal(S.countNewDeletes(before, after), 11);
  assert.equal(S.countNewDeletes(after, after), 0, '原本已刪除的不計');
});

test('AI 刪除三項或以上要先確認', () => {
  const list = [1, 2, 3, 4].map((i) => ({ id: 'e' + i, title: 't' + i }));
  const two = S.aiSplitDeletes([{ type: 'delete', id: 'e1' }, { type: 'delete', id: 'e2' }, { type: 'add', event: {} }], list);
  assert.equal(two.now.length, 3);
  assert.equal(two.hold.length, 0);
  const three = S.aiSplitDeletes([{ type: 'delete', id: 'e1' }, { type: 'delete', id: 'e2' }, { type: 'delete', id: 'e3' }, { type: 'add', event: {} }], list);
  assert.deepEqual(plain(three.now), [{ type: 'add', event: {} }]);
  assert.deepEqual(plain(three.hold), ['e1', 'e2', 'e3']);
  assert.equal(S.aiSplitDeletes([{ type: 'delete', id: 'x' }, { type: 'delete', id: 'y' }, { type: 'delete', id: 'z' }], list).hold.length, 0, '不存在的項目不計');
});

test('快照保留：每日 14 份、操作前 10 份', () => {
  const snaps = [
    ...Array.from({ length: 20 }, (_, i) => ({ id: 'd' + i, kind: 'daily', at: i })),
    ...Array.from({ length: 15 }, (_, i) => ({ id: 'o' + i, kind: 'op', at: i })),
  ];
  const drop = plain(S.sfPrune(snaps));
  assert.equal(drop.length, 6 + 5);
  assert.ok(drop.includes('d0') && !drop.includes('d19') && drop.includes('o0') && !drop.includes('o14'));
});

test('摘要不計已刪除、備忘錄及設定', () => {
  const s = S.sfSummary([{ id: 1 }, { id: 2, cfg: 'li' }, { id: 3, deleted: true }, { id: 4, cfg: 'vault' }, { id: 5, cfg: 'holidays' }]);
  assert.equal(s.total, 2);
  assert.match(s.text, /行程 1/);
});

test('還原不會刪除快照沒有的設定，亦不改動 Google 日曆連接', () => {
  const cur = [{ id: 'cfg-holidays', cfg: 'holidays', list: [1], updatedAt: 9 }, { id: 'cfg-gcal', cfg: 'gcal', on: true, updatedAt: 9 }];
  const p = S.planRestore(cur, [{ id: 'cfg-gcal', cfg: 'gcal', on: false, updatedAt: 1 }], 100);
  assert.equal(p.count, 0);
});
