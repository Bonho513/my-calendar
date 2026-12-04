// 以 Node 模擬 Google Apps Script 環境，載入 server/Code.gs 作單元測試。
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

const s8 = (b) => Array.from(b, (x) => (x > 127 ? x - 256 : x));
const u8 = (a) => Buffer.from(Array.from(a, (x) => x & 255));
const toBuf = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : u8(v));

function parts(date, tz) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const o = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return o;
}
const WD = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function makeUtilities() {
  return {
    DigestAlgorithm: { SHA_256: 'sha256', MD5: 'md5' },
    formatDate(d, tz, fmt) {
      const p = parts(d, tz);
      return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace(/^u$/, String(WD[p.weekday]));
    },
    parseDate(str, tz) {
      const [ds, hm] = str.split(' ');
      const [y, mo, d] = ds.split('-').map(Number), [h, mi] = hm.split(':').map(Number);
      let t = Date.UTC(y, mo - 1, d, h, mi);
      for (let i = 0; i < 3; i++) {
        const p = parts(new Date(t), tz);
        const as = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
        t += Date.UTC(y, mo - 1, d, h, mi) - as;
      }
      return new Date(t);
    },
    computeDigest: (alg, v) => s8(crypto.createHash(alg).update(toBuf(v)).digest()),
    computeHmacSha256Signature: (v, k) => s8(crypto.createHmac('sha256', toBuf(k)).update(toBuf(v)).digest()),
    base64EncodeWebSafe: (b) => u8(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64Decode: (s) => s8(Buffer.from(s, 'base64')),
    newBlob: (s) => ({ getBytes: () => s8(Buffer.from(String(s), 'utf8')) }),
    getUuid: () => crypto.randomUUID(),
  };
}

export function loadServer({ files = {}, fetch } = {}) {
  const props = {};
  const fetches = [];
  const triggers = [];
  const mkFile = (name, content, created = Date.now()) => {
    const f = { name, content, created, updated: Date.now(), desc: '', trashed: false,
      getName: () => f.name, getBlob: () => ({ getDataAsString: () => f.content }), setContent: (c) => { f.content = c; f.updated = Date.now(); },
      getLastUpdated: () => new Date(f.updated), getDateCreated: () => new Date(f.created), setDescription: (d) => { f.desc = d; }, getDescription: () => f.desc,
      setTrashed: (t) => { f.trashed = t; }, getId: () => 'id-' + f.name };
    return f;
  };
  const root = Object.entries(files).map(([n, c]) => mkFile(n, c));
  const folders = {};
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
  const mkFolder = (name) => {
    const fo = { name, files: [], isTrashed: () => false, getId: () => 'folder-' + name,
      getFilesByName: (n) => iter(fo.files.filter((x) => x.name === n && !x.trashed)),
      getFiles: () => iter(fo.files.filter((x) => !x.trashed)),
      createFile: (n, c) => { const f = mkFile(n, c); fo.files.push(f); return f; } };
    folders[name] = fo;
    return fo;
  };
  const ctx = {
    console, BigInt, Math, Date, JSON,
    Utilities: makeUtilities(),
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getScriptTimeZone: () => 'Asia/Macau' },
    ContentService: { MimeType: { JSON: 'json', TEXT: 'text' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) },
    DriveApp: {
      getFilesByName: (n) => iter(root.filter((f) => f.name === n)),
      createFile: (n, c) => { const f = mkFile(n, c); root.push(f); return f; },
      getFolderById: (id) => { const f = Object.values(folders).find((x) => x.getId() === id); if (!f) throw new Error('nf'); return f; },
      getFoldersByName: (n) => iter(folders[n] ? [folders[n]] : []),
      createFolder: (n) => mkFolder(n),
    },
    UrlFetchApp: {
      fetch: (url, opt) => { fetches.push({ url, opt }); const res = fetch ? fetch(url, opt) : 201; const code = typeof res === 'object' ? res.code : res; return { getResponseCode: () => code, getContentText: () => (res && res.body) || '' }; },
      getRequest: () => ({}),
    },
    ScriptApp: {
      getProjectTriggers: () => triggers,
      newTrigger: (fn) => ({ timeBased: () => ({ everyMinutes: (m) => ({ create: () => { triggers.push({ getHandlerFunction: () => fn, m }); } }) }) }),
    },
    CalendarApp: { getDefaultCalendar: () => ({ getName: () => 'cal' }) },
  };
  vm.createContext(ctx);
  const code = readFileSync(new URL('../../server/Code.gs', import.meta.url), 'utf8').replace('"__KEY__"', '"k1"');
  const api = vm.runInContext(code + '\n;({doGet,doPost,pushPlan_,pushTick,pushApi_,encrypt_,vapid_,vapidJwt_,es256_,aesGcm_,snapshot_,snapList_,snapGet_,snapKeep_,genKey_,ecMul_,EC_G,unb64u_,b64u_})', ctx);
  const call = (kind, x) => JSON.parse((kind === 'get' ? api.doGet({ parameter: x }) : api.doPost({ postData: { contents: JSON.stringify(x) } })).s);
  return { api, ctx, props, fetches, triggers, folders, root, get: (p) => call('get', p), post: (b) => call('post', b) };
}
