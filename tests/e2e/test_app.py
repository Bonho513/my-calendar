"""端對端測試：真正的 App（index.html）配合真正的同步伺服器程式（server/Code.gs，經 Node 執行）。"""
import datetime as dt
import json
import time

TODAY = dt.date.today()
D = lambda n=0: (TODAY + dt.timedelta(days=n)).isoformat()
NOW_MS = lambda: int(time.time() * 1000)


def ev(i, **kw):
    return {'id': f'e{i}', 'title': f'行程 {i}', 'date': D(i % 5), 'allDay': False, 'start': '10:00', 'end': '11:00', 'color': '#4F7BFF', 'done': False, 'updatedAt': 1000 + i, **kw}


def live(evs, cfg=None):
    return [e for e in evs if not e.get('deleted') and (e.get('cfg') == cfg)]


def test_boot_sync_and_server_v4(app, gas):
    gas([ev(1), ev(2)])
    a = app()
    a.page.wait_for_timeout(800)
    assert a.errors == []
    assert {e['id'] for e in live(a.events())} == {'e1', 'e2'}
    assert a.settings()['gdServer'] == 4
    snaps = a.snaps()
    assert [s['reason'] for s in snaps] == [] or all(s['id'].startswith(('d-', 'o-')) for s in snaps)
    a.settings_open()
    assert a.page.inner_html('#srvBox').strip() == '', '已是最新伺服器，不應顯示更新提示'
    assert '開啟通知' in a.page.inner_text('#pushBox') or '不支援' in a.page.inner_text('#pushBox')


def test_server_update_prompt_when_old(app, gas):
    a = app(settings={'gdServer': 3}, events=[ev(1)], offline_gas=True)
    a.settings_open()
    assert '同步伺服器有新版本' in a.page.inner_text('#srvBox')
    assert '第 4 版' in a.page.inner_text('#pushBox')
    a.page.click('#srvBox [data-srvupd]')
    assert a.page.is_visible('#ovSrv')
    assert a.errors == []


def test_mass_remote_delete_then_restore(app, gas):
    seed = [ev(i) for i in range(12)]
    g = gas(seed)
    a = app()
    assert len(live(a.events())) == 12
    a.page.wait_for_timeout(400)
    assert any(s['id'].startswith('d-') and s['count'] == 12 for s in a.snaps()), '應有每日自動備份'
    g.set_events([{**e, 'deleted': True, 'updatedAt': NOW_MS()} for e in seed])
    a.page.evaluate("document.getElementById('syncBtn').click()")  # 同步掣平時隱藏（開 App 及每 2 分鐘自動同步）
    a.page.wait_for_timeout(1500)
    assert len(live(a.events())) == 0
    assert '刪除了 12 項' in a.toast()
    snaps = a.snaps()
    guard = [s for s in snaps if s['reason'].startswith('同步前')]
    assert guard and guard[0]['count'] == 12
    a.settings_open()
    a.page.click('#bkOpen')
    a.page.wait_for_selector('.bk-row')
    a.page.click(f'.bk-row[data-bk="{guard[0]["id"]}"]')
    a.page.wait_for_selector('[data-bkgo]')
    assert '恢復' in a.page.inner_text('#bkBody') and '12' in a.page.inner_text('.bk-grp.add')
    a.page.click('[data-bkgo]')
    a.page.wait_for_timeout(2500)
    assert len(live(a.events())) == 12
    assert any(s['reason'] == '還原前' for s in a.snaps())
    server = g.state()['data']['events']
    assert len([e for e in server if not e.get('deleted') and not e.get('cfg')]) == 12, '還原應同步回雲端'
    assert a.errors == []


def test_cloud_snapshot_list(app, gas):
    gas([ev(1), ev(2), ev(3)])
    a = app()
    a.settings_open()
    a.page.click('#bkOpen')
    a.page.click('[data-bktab="cloud"]')
    a.page.wait_for_selector('#bkList .bk-row')
    rows = a.page.locator('#bkList .bk-row')
    assert rows.count() == 1
    rows.first.click()
    a.page.wait_for_selector('.bk-hero')
    assert '毋須還原' in a.page.inner_text('#bkBody')
    assert a.errors == []


def test_ai_bulk_delete_needs_confirmation(app, gas):
    seed = [ev(i, date=D(0)) for i in range(1, 5)]
    gas(seed)
    acts = {'reply': '已刪除今日行程。', 'actions': [{'type': 'delete', 'id': f'e{i}'} for i in range(1, 4)]}
    a = app(ai=acts)
    a.page.click('.dock [data-v="ai"]')
    a.page.fill('#chatIn', '刪除今日頭三個行程')
    a.page.click('#sendBtn')
    a.page.wait_for_selector('.aiconfirm')
    assert len(live(a.events())) == 4, '確認前不應刪除'
    assert a.page.locator('.aiconfirm li').count() == 3
    a.page.click('[data-delok]')
    a.page.wait_for_timeout(500)
    assert {e['id'] for e in live(a.events())} == {'e4'}
    assert any(s['reason'] == 'AI 刪除前' and s['count'] == 4 for s in a.snaps())
    assert '已刪除 3 個行程' in a.page.inner_text('.aiconfirm')
    assert a.errors == []


def test_ai_bulk_delete_keep(app, gas):
    seed = [ev(i, date=D(0)) for i in range(1, 5)]
    gas(seed)
    a = app(ai={'reply': '好', 'actions': [{'type': 'delete', 'id': f'e{i}'} for i in range(1, 5)]})
    a.page.click('.dock [data-v="ai"]')
    a.page.fill('#chatIn', '全部刪除')
    a.page.click('#sendBtn')
    a.page.wait_for_selector('[data-delno]')
    a.page.click('[data-delno]')
    assert len(live(a.events())) == 4
    assert '已保留' in a.page.inner_text('.aiconfirm')


def _open_vault(a):
    a.page.click('.dock [data-v="todo"]')
    a.page.click('[data-vtopen]')
    a.page.wait_for_selector('#vtBody .vt-lock, #vtBody .vt-bar')


def _vault_head(a):
    return next(e for e in a.events() if e.get('cfg') == 'vaultkey')


def test_vault_v2_recovery_change_and_faceid(app, gas):
    gas([])
    a = app()
    cdp = a.ctx.new_cdp_session(a.page)
    cdp.send('WebAuthn.enable')
    cdp.send('WebAuthn.addVirtualAuthenticator', {'options': {'protocol': 'ctap2', 'transport': 'internal', 'hasResidentKey': True,
              'hasUserVerification': True, 'isUserVerified': True, 'hasPrf': True, 'automaticPresenceSimulation': True}})
    _open_vault(a)
    a.page.fill('#vtNew', 'pass-one')
    a.page.fill('#vtNew2', 'pass-one')
    a.page.check('#vtAgree')
    a.page.click('#vtCreate')
    a.page.wait_for_selector('#vtRcCode')
    code = a.page.inner_text('#vtRcCode').strip()
    assert len(code.replace('-', '')) == 24
    a.page.click('[data-vtrcok]')
    a.page.click('[data-vtnew="acct"]')
    a.page.fill('#viTitle', '網上銀行')
    a.page.fill('#viUser', 'me')
    a.page.fill('#viPw', 'S3cret!')
    a.page.click('#viSave')
    a.page.wait_for_timeout(300)
    h = _vault_head(a)
    assert h['v'] == 2 and h['wk'] and h['rc'] and 'S3cret' not in json.dumps(a.events())
    # 更改主密碼：內容毋須重新加密
    item_before = next(e for e in a.events() if e.get('cfg') == 'vault')
    a.page.click('[data-vtview="sec"]')
    a.page.click('[data-vtchg]')
    a.page.fill('#vtOld', 'pass-one')
    a.page.fill('#vtNew', 'pass-two')
    a.page.fill('#vtNew2', 'pass-two')
    a.page.click('#vtChgGo')
    a.page.wait_for_selector('.vt-bar')
    item_after = next(e for e in a.events() if e.get('cfg') == 'vault')
    assert item_after['ct'] == item_before['ct']
    # 鎖上後用救援碼重設
    a.page.click('[data-vtlock]')
    a.page.click('[data-vtview="rec"]')
    a.page.fill('#vtRcIn', code.lower().replace('-', ' '))
    a.page.fill('#vtNew', 'pass-three')
    a.page.fill('#vtNew2', 'pass-three')
    a.page.click('#vtRecGo')
    a.page.wait_for_selector('.vt-bar')
    assert '網上銀行' in a.page.inner_text('#vtList')
    # 錯誤救援碼
    a.page.click('[data-vtlock]')
    a.page.click('[data-vtview="rec"]')
    a.page.fill('#vtRcIn', 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA')
    a.page.fill('#vtNew', 'pass-four')
    a.page.fill('#vtNew2', 'pass-four')
    a.page.click('#vtRecGo')
    a.page.wait_for_timeout(1500)
    assert '救援碼不正確' in a.page.inner_text('#vtErr')
    a.page.click('[data-vtview=""]')
    a.page.fill('#vtPw', 'pass-three')
    a.page.click('#vtUnlock')
    a.page.wait_for_selector('.vt-bar')
    # Face ID（虛擬驗證器＋PRF）
    a.page.click('[data-vtview="sec"]')
    a.page.click('#vtBioBtn')
    a.page.wait_for_timeout(1500)
    assert '已開啟 Face ID' in a.toast(), a.toast()
    a.page.click('[data-vtview=""]')
    a.page.click('[data-vtlock]')
    a.page.wait_for_selector('#vtBioGo')
    a.page.click('#vtBioGo')
    a.page.wait_for_selector('.vt-bar')
    assert '網上銀行' in a.page.inner_text('#vtList')
    bio = a.page.evaluate('''()=>new Promise(r=>{const q=indexedDB.open("mycal",1);q.onsuccess=()=>{const t=q.result.transaction("kv").objectStore("kv").get("vtbio");t.onsuccess=()=>r(t.result)}})''')
    assert bio and bio['ct'] and 'S3cret' not in json.dumps(bio)
    assert not any('vtbio' in json.dumps(e) for e in a.events()), 'Face ID 資料只存本機'
    assert a.errors == []


V1_SEED = '''async (pw)=>{
  const enc=new TextEncoder(),b64=a=>btoa(String.fromCharCode(...new Uint8Array(a)));
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const base=await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt']);
  const E=async o=>{const iv=crypto.getRandomValues(new Uint8Array(12));return {iv:b64(iv),ct:b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(o))))}};
  return [{id:'cfg-vault',cfg:'vaultkey',v:1,salt:b64(salt),iter:310000,kid:'oldkid01',chk:await E('my-calendar-vault-ok'),hint:'',updatedAt:5},
          {id:'vt-old',cfg:'vault',kid:'oldkid01',...(await E({type:'acct',title:'舊項目',pw:'x'})),updatedAt:5}];
}'''


def test_vault_v1_upgrades_on_unlock(app, gas, browser, web):
    gas([])
    a = app()
    seed = a.page.evaluate(V1_SEED, 'old-pass')
    a.page.evaluate('e=>localStorage.setItem("cal.events",JSON.stringify(e))', seed)
    a.page.reload()
    a.page.wait_for_timeout(800)
    _open_vault(a)
    a.page.fill('#vtPw', 'old-pass')
    a.page.click('#vtUnlock')
    a.page.wait_for_selector('.vt-bar')
    assert '舊項目' in a.page.inner_text('#vtList')
    h = _vault_head(a)
    assert h['v'] == 2 and h['kid'] == 'oldkid01' and h['wk']
    a.page.click('[data-vtlock]')
    a.page.fill('#vtPw', 'old-pass')
    a.page.click('#vtUnlock')
    a.page.wait_for_selector('.vt-bar')
    assert '舊項目' in a.page.inner_text('#vtList')
    assert a.errors == []


def _monday():
    return TODAY - dt.timedelta(days=TODAY.weekday())


def test_weekly_review_ai_and_step_scheduling(app, gas):
    mon = _monday()
    day = lambda n: (mon + dt.timedelta(days=n)).isoformat()
    old = NOW_MS() - 20 * 864e5
    seed = [
        ev(1, date=day(0), done=True, start='09:00', end='11:00'),
        ev(2, date=day(1), color='#3FE0A5', done=True),
        ev(3, date=day(9), title='理工考試', color='#FFC94D'),
        {'id': 'gl-1', 'cfg': 'goal', 'title': '考取專業證書', 'area': 1, 'hz': 'y1', 'due': '', 'why': '',
         'steps': [{'id': 's1', 't': '報名考試', 'done': False, 'doneAt': 0}, {'id': 's2', 't': '溫習第一章', 'done': False, 'doneAt': 0}],
         'status': 'active', 'created': old, 'order': 1, 'updatedAt': 1},
    ]
    gas(seed)
    review = {'summary': '這星期完成了兩個行程。', 'wins': ['完成開會'], 'stuck': ['證書未開始'],
              'next': [{'title': '報名考試', 'goalId': 'gl-1', 'stepId': 's1', 'date': day(8)}]}
    a = app(ai=review)
    a.page.click('.dock [data-v="todo"]')
    a.page.click('[data-lfopen]')
    a.page.click('#lfBody [data-rvopen]')
    a.page.wait_for_selector('.rv-tiles')
    if not a.page.is_visible('.rv-nav em'):
        a.page.click('.rv-nav [data-rvweek] >> nth=1')
    txt = a.page.inner_text('#rvBody')
    assert '2' in a.page.inner_text('.rv-t >> nth=0')
    assert '日未有進展' in txt and '考取專業證書' in txt
    a.page.click('[data-rvai]')
    a.page.wait_for_selector('.rv-ai h5')
    assert '這星期完成了兩個行程' in a.page.inner_text('.rv-ai')
    sent = json.dumps(a.ai_calls[-1], ensure_ascii=False)
    assert '考取專業證書' in sent
    a.page.click('[data-rvnext="0"]')
    a.page.wait_for_timeout(300)
    evs = a.events()
    linked = [e for e in evs if e.get('gl') == 'gl-1']
    assert len(linked) == 1 and linked[0]['date'] == day(8) and linked[0]['gs'] == 's1'
    goal = next(e for e in evs if e['id'] == 'gl-1')
    assert goal['steps'][0]['ev'] == linked[0]['id']
    rec = next(e for e in evs if e.get('cfg') == 'review')
    assert rec['week'] == mon.isoformat() and rec['ai']['next'][0]['ev'] == linked[0]['id']
    # 行程標記完成 → 步驟完成
    a.page.click('#ovReview [data-close]')
    a.page.evaluate('id=>{}', linked[0]['id'])
    a.page.click('#addBtn')
    a.page.click('#ovEdit [data-close]')
    a.page.click('[data-lfopen]')
    a.page.click('[data-lfgoal="gl-1"]')
    a.page.wait_for_selector('[data-glsch]')
    assert '月' in a.page.inner_text('.lf-sch.on')
    a.page.click('.lf-sch.on')
    a.page.wait_for_selector('#ovEdit.show')
    a.page.check('#fDone')
    a.page.click('#saveBtn')
    a.page.wait_for_timeout(300)
    goal = next(e for e in a.events() if e['id'] == 'gl-1')
    assert goal['steps'][0]['done'] is True
    # 新步驟一鍵排期
    a.page.click('[data-lfopen]')
    a.page.click('[data-lfgoal="gl-1"]')
    a.page.click('.lf-sch:not(.on)')
    a.page.wait_for_selector('#ovEdit.show')
    assert a.page.input_value('#fTitle') == '溫習第一章'
    assert a.errors == []


def test_demo_build_boots(browser, web):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    p = ctx.new_page()
    errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.goto(web + '/dist/demo.html')
    p.wait_for_timeout(1500)
    p.evaluate("document.querySelectorAll('.overlay.show').forEach(o=>o.classList.remove('show'))")
    for v in ['todo', 'cal', 'month', 'stats']:
        p.click(f'.dock [data-v="{v}"]')
        p.wait_for_timeout(200)
    p.click('.dock [data-v="todo"]')
    p.click('[data-lfopen]')
    p.click('#lfBody [data-rvopen]')
    p.wait_for_selector('.rv-tiles')
    ctx.close()
    assert errs == []


def test_gym_manual_checkin_without_location(app, gas):
    gas([])
    a = app(settings={'places': [{'id': 'gym', 'name': '舊地點', 'act': '健身', 'r': 150, 'lat': 22.19, 'lng': 113.54}], 'geoAuto': True})
    calls = a.page.evaluate('''()=>{window.__geo=0;const g=navigator.geolocation;if(g){g.getCurrentPosition=()=>{window.__geo++};g.watchPosition=()=>{window.__geo++}}return 1}''')
    a.page.click('.dock [data-v="todo"]')
    card = a.page.inner_text('.gycard')
    assert '耀晉健身房' in card and '開始健身' in card and '打卡' not in card
    a.page.click('[data-wkstart]')
    a.page.wait_for_timeout(300)
    ev = [e for e in a.events() if e.get('wkLive') and not e.get('deleted')]
    assert len(ev) == 1 and ev[0]['location'] == '耀晉健身房' and ev[0]['title'] == '健身'
    a.page.evaluate("document.querySelectorAll('.overlay.show').forEach(o=>o.classList.remove('show'))")
    a.page.click(f'[data-gyend="{ev[0]["id"]}"]')
    a.page.wait_for_timeout(300)
    assert next(e for e in a.events() if e['id'] == ev[0]['id'])['done'] is True
    a.settings_open()
    assert a.page.input_value('#sGymName') == '耀晉健身房'
    a.page.fill('#sGymName', '公司健身室')
    a.page.dispatch_event('#sGymName', 'change')
    assert a.settings()['gymName'] == '公司健身室' and a.settings()['geoAuto'] is False
    assert a.page.evaluate('window.__geo') == 0, '不應讀取位置'
    assert a.errors == []


def test_clean_ui_today_order_and_theme(app, gas):
    """簡潔版：今日頁先顯示今日事項，再顯示清單、明日及「更多」；外觀可切換並記住。"""
    t = dt.date.today().isoformat()
    gas([{'id': 'e1', 'title': '開會', 'date': t, 'allDay': True, 'start': '', 'end': '', 'color': '#4F7BFF', 'done': False, 'updatedAt': NOW_MS()}])
    a = app()
    a.page.click('.dock [data-v="todo"]')
    heads = a.page.eval_on_selector_all('.tdpage .grp .gh b', 'els=>els.map(e=>e.firstChild.textContent.trim())')
    assert heads[0] == '今日' and heads[-1] == '更多', heads
    assert '開會' in a.page.inner_text('.tdpage .grp >> nth=0')
    assert a.page.evaluate("(()=>{const g=document.querySelector('.tdpage .gycard'),t=document.querySelector('.tdpage .grp');return !!(t.compareDocumentPosition(g)&Node.DOCUMENT_POSITION_FOLLOWING)})()"), '健身卡應在今日事項之後'
    assert a.page.is_visible('[data-lfopen]') and a.page.is_visible('[data-vtopen]')
    assert not a.page.is_visible('#syncBtn'), '同步正常時不顯示同步掣'
    assert a.page.evaluate("getComputedStyle(document.querySelector('.td')).touchAction") == 'manipulation', '雙擊不應放大，兩指仍可縮放'
    assert 'user-scalable=no' not in a.page.get_attribute('meta[name=viewport]', 'content')
    assert a.page.evaluate('document.documentElement.dataset.theme') == 'dark'
    a.settings_open()
    a.page.click('[data-theme-set="light"]')
    assert a.page.evaluate('document.documentElement.dataset.look') == 'light'
    assert a.page.evaluate("getComputedStyle(document.body).backgroundColor") == 'rgb(242, 243, 245)'
    assert a.settings()['theme'] == 'light'
    a.page.reload()
    a.page.wait_for_timeout(800)
    assert a.page.evaluate('document.documentElement.dataset.theme') == 'light'
    assert a.errors == []
