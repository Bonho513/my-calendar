// 載入 src/app 內的純邏輯檔案（無 DOM），回傳指定名稱的函式。
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadApp(files, names, globals = {}) {
  const ctx = vm.createContext({ console, Date, JSON, Math, Map, Set, ...globals });
  const code = files.map((f) => readFileSync(new URL('../../src/app/' + f, import.meta.url), 'utf8')).join('\n');
  return vm.runInContext(code + `\n;({${names.join(',')}})`, ctx);
}
