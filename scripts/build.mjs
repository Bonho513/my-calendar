#!/usr/bin/env node
// 組合原始檔 → 單一檔案 App（index.html），並產生示範版（dist/demo.html）。
// 用法：node scripts/build.mjs          產生 index.html 及 dist/demo.html
//       node scripts/build.mjs --check  只檢查 index.html 是否與原始檔一致（CI 用）
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const parts = (dir) =>
  readdirSync(join(ROOT, dir))
    .filter((f) => /^\d{3}-[\w-]+\.(css|html|js)$/.test(f))
    .sort()
    .map((f) => read(join(dir, f)))
    .join('');

export function build({ demo = false } = {}) {
  const pkg = JSON.parse(read('package.json'));
  const fill = (s, map) => s.replace(/@@(\w+)@@/g, (m, k) => (k in map ? map[k] : m));
  let app = fill(parts('src/app'), { VERSION: pkg.appVersion });
  for (const t of ['</script', '<!--']) if (app.includes(t)) throw new Error(`src/app 不可包含 ${t}`);
  const server = read('server/Code.gs');
  const widget = read('widget/calendar-widget.js');
  for (const [n, s] of [['server/Code.gs', server], ['widget/calendar-widget.js', widget]])
    if (/<\/script/i.test(s)) throw new Error(`${n} 不可包含 </script`);
  if (demo) {
    app = app.replace('const DEMO=false;', 'const DEMO=true;');
    app = app.replace(/store\.(get|set)\('cal\./g, "store.$1('cal.v12.");
  }
  const html = fill(read('src/index.html'), {
    STYLES: parts('src/styles'),
    MARKUP: parts('src/markup'),
    SERVER: server,
    WIDGET: widget,
    APP: app,
  });
  if (/@@\w+@@/.test(html)) throw new Error('仍有未填入的 @@佔位符@@');
  return html;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const html = build();
  if (process.argv.includes('--check')) {
    const cur = existsSync(join(ROOT, 'index.html')) ? read('index.html') : '';
    if (cur !== html) {
      console.error('index.html 與原始檔不一致：請執行 npm run build 後再提交。');
      process.exit(1);
    }
    console.log('index.html 與原始檔一致');
  } else {
    writeFileSync(join(ROOT, 'index.html'), html);
    mkdirSync(join(ROOT, 'dist'), { recursive: true });
    writeFileSync(join(ROOT, 'dist/demo.html'), build({ demo: true }));
    console.log(`已建立 index.html（${html.length.toLocaleString()} 字元）及 dist/demo.html`);
  }
}
