"""端對端測試共用設定：啟動靜態網站、以 Node 執行真正的 server/Code.gs，並把 Apps Script 網址轉駁到本機。"""
import json, os, socket, subprocess, sys, time, urllib.request
from pathlib import Path
import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
WEB, GAS = 8766, 8790
GD_URL = 'https://script.google.com/macros/s/TEST/exec'


def _wait(port):
    for _ in range(100):
        try:
            socket.create_connection(('127.0.0.1', port), 0.2).close()
            return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f'port {port} not ready')


@pytest.fixture(scope='session', autouse=True)
def built():
    subprocess.run(['node', 'scripts/build.mjs'], cwd=ROOT, check=True, capture_output=True)


@pytest.fixture(scope='session')
def web(built):
    p = subprocess.Popen([sys.executable, '-m', 'http.server', str(WEB), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    _wait(WEB)
    yield f'http://localhost:{WEB}'
    p.terminate()


class Gas:
    """每個測試一個全新的同步伺服器。"""
    def __init__(self, events=None):
        self.port = GAS
        data = ROOT / 'dist' / 'gas-init.json'
        data.parent.mkdir(exist_ok=True)
        data.write_text(json.dumps({'events': events or []}), encoding='utf-8')
        self.p = subprocess.Popen(['node', 'tests/helpers/gas-server.mjs', str(self.port), str(data)], cwd=ROOT, stdout=subprocess.DEVNULL)
        _wait(self.port)

    def state(self):
        return json.loads(urllib.request.urlopen(f'http://127.0.0.1:{self.port}/__state').read())

    def set_events(self, events):
        req = urllib.request.Request(f'http://127.0.0.1:{self.port}/__set', data=json.dumps({'events': events}).encode(), method='POST')
        urllib.request.urlopen(req).read()

    def stop(self):
        self.p.terminate()
        self.p.wait()


@pytest.fixture
def gas():
    holder = {}

    def start(events=None):
        holder['g'] = Gas(events)
        return holder['g']
    yield start
    if 'g' in holder:
        holder['g'].stop()


@pytest.fixture(scope='session')
def browser():
    with sync_playwright() as pw:
        exe = os.environ.get('CHROME_PATH') or ('/usr/bin/google-chrome' if Path('/usr/bin/google-chrome').exists() else None)
        b = pw.chromium.launch(executable_path=exe) if exe else pw.chromium.launch()
        yield b
        b.close()


class App:
    def __init__(self, browser, web, settings=None, events=None, ai=None, offline_gas=False):
        self.ctx = browser.new_context(viewport={'width': 390, 'height': 844}, timezone_id='Asia/Macau', locale='zh-HK')
        self.errors, self.ai_calls = [], []
        self.ai = ai

        def gas_route(route):
            if offline_gas:
                return route.abort()
            u = route.request.url.replace(GD_URL, f'http://127.0.0.1:{GAS}/exec')
            r = route.fetch(url=u)
            route.fulfill(response=r, headers={**r.headers, 'access-control-allow-origin': '*'})

        def ai_route(route):
            body = json.loads(route.request.post_data or '{}')
            self.ai_calls.append(body)
            content = self.ai(body) if callable(self.ai) else json.dumps(self.ai or {'reply': '好', 'actions': []}, ensure_ascii=False)
            route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                          body=json.dumps({'choices': [{'message': {'content': content}}]}))
        self.ctx.route('https://script.google.com/**', gas_route)
        self.ctx.route('https://api.deepseek.com/**', ai_route)
        self.ctx.route('https://fonts.googleapis.com/**', lambda r: r.abort())
        self.ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        self.page = self.ctx.new_page()
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.on('dialog', lambda d: d.accept())
        self.page.goto(web + '/manifest.webmanifest')
        s = {'syncMode': 'gdrive', 'gdUrl': GD_URL, 'gdKey': 'k1', 'apiKey': 'sk-test', 'brief': False, 'eve': False, 'geoAuto': False, 'autoSync': True}
        s.update(settings or {})
        self.page.evaluate('([s,e])=>{localStorage.clear();localStorage.setItem("cal.settings",JSON.stringify(s));if(e)localStorage.setItem("cal.events",JSON.stringify(e))}', [s, events])
        self.page.goto(web + '/index.html')
        self.page.wait_for_timeout(1200)

    def events(self):
        return self.page.evaluate('JSON.parse(localStorage.getItem("cal.events")||"[]")')

    def settings(self):
        return self.page.evaluate('JSON.parse(localStorage.getItem("cal.settings")||"{}")')

    def snaps(self):
        return self.page.evaluate('''()=>new Promise(r=>{const q=indexedDB.open("mycal",1);q.onsuccess=()=>{const t=q.result.transaction("snaps").objectStore("snaps").getAll();t.onsuccess=()=>r(t.result.map(s=>({id:s.id,reason:s.reason,count:s.count,n:s.events.length})))}})''')

    def toast(self):
        return self.page.inner_text('#toast')

    def settings_open(self):
        self.page.click('#openSettings')
        self.page.wait_for_timeout(300)

    def close(self):
        self.ctx.close()


@pytest.fixture
def app(browser, web):
    made = []

    def make(**kw):
        a = App(browser, web, **kw)
        made.append(a)
        return a
    yield make
    for a in made:
        a.close()
