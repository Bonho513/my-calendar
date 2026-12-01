// 以 Node 執行真正的 server/Code.gs，模擬 Apps Script 網頁應用程式（端對端測試用）。
// 用法：node tests/helpers/gas-server.mjs <port> [初始資料 JSON 檔]
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { loadServer } from './gas.mjs';

const port = Number(process.argv[2] || 8790);
const init = process.argv[3] ? readFileSync(process.argv[3], 'utf8') : JSON.stringify({ events: [] });
const S = loadServer({ files: { 'my-calendar-data.json': init } });
const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json; charset=utf-8' };

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__state') {
    res.writeHead(200, cors);
    res.end(JSON.stringify({ data: JSON.parse(S.root[0].content), props: S.props, fetches: S.fetches.length, triggers: S.triggers.length }));
    return;
  }
  if (u.pathname === '/__set' && req.method === 'POST') {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => { S.root[0].content = b; res.writeHead(200, cors); res.end('{"ok":true}'); });
    return;
  }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  if (req.method === 'GET') {
    const out = S.api.doGet({ parameter: Object.fromEntries(u.searchParams) });
    res.writeHead(200, cors);
    res.end(out.s);
    return;
  }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const out = S.api.doPost({ postData: { contents: body } });
    res.writeHead(200, cors);
    res.end(out.s);
  });
}).listen(port, () => console.log('gas-server on ' + port));
