/* ---------- 資料安全網：本機快照（IndexedDB）、雲端每日快照、一鍵還原 ---------- */
const IDB_NAME=DEMO?'mycal-demo':'mycal';
let idbP=null;
function idb(){
  if(!window.indexedDB)return Promise.reject(new Error('此瀏覽器不支援 IndexedDB'));
  return idbP||(idbP=new Promise((res,rej)=>{
    const r=indexedDB.open(IDB_NAME,1);
    r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('snaps'))d.createObjectStore('snaps',{keyPath:'id'});if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv')};
    r.onsuccess=()=>res(r.result);r.onerror=()=>{idbP=null;rej(r.error)};
  }));
}
function idbReq(store,mode,fn){
  return idb().then(d=>new Promise((res,rej)=>{
    const tx=d.transaction(store,mode),q=fn(tx.objectStore(store));let v;
    if(q)q.onsuccess=()=>{v=q.result};
    tx.oncomplete=()=>res(v);tx.onerror=tx.onabort=()=>rej(tx.error);
  }));
}
const idbAll=s=>idbReq(s,'readonly',o=>o.getAll());
const idbGet=(s,k)=>idbReq(s,'readonly',o=>o.get(k));
const idbPut=(s,v,k)=>idbReq(s,'readwrite',o=>k===undefined?o.put(v):o.put(v,k));
const idbDel=(s,k)=>idbReq(s,'readwrite',o=>o.delete(k));

const SF_REASON={daily:'每日自動',manual:'手動備份'};
async function snapTake(reason,list,kind){
  try{
    const at=Date.now(),src=JSON.parse(JSON.stringify(list||events));
    const s={id:(kind==='daily'?'d-'+todayStr():'o-'+at),kind:kind||'op',at,reason,count:sfSummary(src).total,events:src};
    await idbPut('snaps',s);
    const all=await idbAll('snaps');for(const id of sfPrune(all.map(({id,kind,at})=>({id,kind,at}))))await idbDel('snaps',id);
    return s;
  }catch(e){return null}
}
async function snapDaily(){
  if(!sfSummary(events).total)return;
  const copy=JSON.parse(JSON.stringify(events)),day=todayStr();
  try{const x=await idbGet('snaps','d-'+day);if(x&&x.count)return}catch(e){return}
  await snapTake(SF_REASON.daily,copy,'daily');
}
/* 匯入、同步等操作的保護 */
function safetyAfterMerge(before,after,source){
  const n=countNewDeletes(before,after);
  if(n<SF_MASS_DELETE)return;
  snapTake(`${source}前（其後刪除了 ${n} 項）`,before);
  setTimeout(()=>toast(`${source}刪除了 ${n} 項。如非你本人操作，可到「設定 → 備份與還原」還原。`,6000),400);
}

/* ---------- 雲端（Google Drive 伺服器第 4 版或以上） ---------- */
const gdCan=v=>settings.syncMode==='gdrive'&&!!settings.gdUrl&&(settings.gdServer||0)>=v;
async function gdGet(params){
  const q=new URLSearchParams({key:settings.gdKey,...params});
  const r=await fetch(settings.gdUrl+'?'+q,{cache:'no-store'});
  if(!r.ok)throw new Error('Google Drive 回應 '+r.status);
  const j=await r.json();if(!j.ok)throw new Error(j.error==='unauthorized'?'同步密碼不正確':(j.error||'未知錯誤'));
  return j;
}
async function gdPost(body){
  const r=await fetch(settings.gdUrl,{method:'POST',body:JSON.stringify({key:settings.gdKey,...body}),cache:'no-store'});
  if(!r.ok)throw new Error('Google Drive 回應 '+r.status);
  const j=await r.json();if(!j.ok)throw new Error(j.error==='unauthorized'?'同步密碼不正確':(j.error||'未知錯誤'));
  return j;
}

/* ---------- 介面 ---------- */
let bkTab='local',bkSel=null,bkCloud=null,bkBusy=false;
const bkWhen=t=>{const d=new Date(t);return {d:`${d.getMonth()+1}月${d.getDate()}日 星期${WK[d.getDay()]}`,t:`${pad(d.getHours())}:${pad(d.getMinutes())}`}};
function bkRow(s){
  const w=bkWhen(s.at);
  return `<button class="bk-row" data-bk="${esc(s.id)}"><span class="bk-d"><b>${w.d}</b><span>${w.t}・${esc(s.reason||'')}</span></span><span class="bk-n">${s.count??''}<small>項</small></span></button>`;
}
async function bkList(){
  if(bkTab==='local'){
    const all=(await idbAll('snaps').catch(()=>[])).sort((a,b)=>b.at-a.at);
    return all;
  }
  if(!bkCloud){
    const j=await gdGet({act:'snaps'});
    bkCloud=(j.snaps||[]).map(x=>({id:'c:'+x.name,name:x.name,at:x.at,reason:'Google Drive 每日備份',count:x.count,cloud:true}));
  }
  return bkCloud;
}
async function bkGetSnap(id){
  if(id.startsWith('c:')){
    const meta=(bkCloud||[]).find(x=>x.id===id);
    const j=await gdGet({act:'snap',name:id.slice(2)});
    return {...meta,events:Array.isArray(j.events)?j.events:[]};
  }
  return idbGet('snaps',id);
}
async function renderBackup(){
  const b=$('#bkBody');
  if(bkSel){
    b.innerHTML='<div class="bk-wait"><span class="spin"></span>正在比較…</div>';
    let s;try{s=await bkGetSnap(bkSel)}catch(e){b.innerHTML=`<div class="vt-empty">未能讀取這份備份：${esc(netErr(e.message))}</div><div class="actions"><button class="btn ghost" data-bkback>返回</button></div>`;return}
    if(!s){bkSel=null;return renderBackup()}
    const p=planRestore(events,s.events,Date.now()),w=bkWhen(s.at),sum=sfSummary(s.events);
    const sample=(arr,cls,lab)=>arr.length?`<div class="bk-grp ${cls}"><h5>${lab}<em>${arr.length}</em></h5><ul>${arr.slice(0,6).map(e=>`<li><span>${esc(sfKind(e))}</span>${esc(sfTitle(e))}</li>`).join('')}${arr.length>6?`<li class="more">另外 ${arr.length-6} 項</li>`:''}</ul></div>`:'';
    b.innerHTML=`<button class="bk-back" data-bkback>‹ 所有備份</button>
      <div class="bk-hero"><b>${w.d}　${w.t}</b><span>${esc(s.reason||'')}・${esc(sum.text)}</span></div>
      ${p.count?`<p class="hint" style="margin:0 0 12px">與目前內容比較，還原後會：</p>${sample(p.added,'add','恢復')}${sample(p.removed,'del','移除')}${sample(p.changed,'chg','改回舊版')}
        <p class="hint">還原前會先自動備份目前內容，如有需要可以再還原返。備忘錄不受影響。</p>
        <div class="actions"><button class="btn ghost" data-bkdl>下載</button><button class="btn danger" data-bkgo>還原到此版本</button></div>`
      :`<div class="vt-empty">這份備份與目前內容相同，毋須還原。</div><div class="actions"><button class="btn ghost" data-bkdl>下載</button></div>`}`;
    return;
  }
  const cloudOk=gdCan(4);
  let h=`<p class="hint" style="margin:0 0 14px">App 每日首次開啟時自動備份，並會在還原、匯入、AI 大量刪除及同步大量刪除之前另存一份。${cloudOk?'Google Drive 亦會自動保存：最近 14 日每日一份，之前 12 週每週一份、12 個月每月一份。':''}</p>
    <div class="ntseg"><button data-bktab="local" class="${bkTab==='local'?'on':''}">這部裝置</button><button data-bktab="cloud" class="${bkTab==='cloud'?'on':''}">Google Drive</button></div><div id="bkList">`;
  if(bkTab==='cloud'&&!cloudOk){
    h+=settings.syncMode!=='gdrive'||!settings.gdUrl?`<div class="vt-empty">未連接 Google Drive 同步。</div>`
      :`<div class="vt-empty">雲端每日備份需要先更新同步伺服器至第 4 版。<br><button class="btn ghost" style="margin-top:12px" data-srvupd>查看更新步驟</button></div>`;
    b.innerHTML=h+'</div>';return;
  }
  b.innerHTML=h+'<div class="bk-wait"><span class="spin"></span>載入中…</div></div>';
  try{
    const list=await bkList();
    $('#bkList').innerHTML=list.length?list.map(bkRow).join(''):`<div class="vt-empty">${bkTab==='local'?'未有備份。':'雲端未有備份。首次同步後會自動建立。'}</div>`;
  }catch(e){$('#bkList').innerHTML=`<div class="vt-empty">未能載入：${esc(netErr(e.message))}</div>`}
  if(bkTab==='local')$('#bkList').insertAdjacentHTML('beforeend','<button class="btn ghost" style="width:100%;margin-top:12px" data-bknow>立即備份</button>');
}
function openBackup(){bkSel=null;bkCloud=null;renderBackup();openOv('#ovBackup')}
async function bkRestore(){
  if(bkBusy||!bkSel)return;
  if(!confirm('確定還原到這個版本？目前的內容會先另存備份。'))return;
  bkBusy=true;
  try{
    const s=await bkGetSnap(bkSel);if(!s)throw new Error('找不到備份');
    await snapTake('還原前',events);
    const p=planRestore(events,s.events,Date.now());
    events=p.events;persist();scheduleSync();render();
    bkSel=null;closeOv($('#ovBackup'));
    toast(`已還原（恢復 ${p.added.length}、移除 ${p.removed.length}、改回 ${p.changed.length}）`,4000);
  }catch(e){toast('未能還原：'+netErr(e.message),4000)}
  bkBusy=false;
}
async function bkDownload(){
  const s=await bkGetSnap(bkSel).catch(()=>null);if(!s)return;
  const d=new Date(s.at);download(`calendar-backup-${ymd(d)}-${pad(d.getHours())}${pad(d.getMinutes())}.json`,JSON.stringify({events:s.events},null,1),'application/json');
}
$('#bkOpen').onclick=openBackup;
$('#ovBackup').addEventListener('click',e=>{
  const t=e.target;
  const tb=t.closest('[data-bktab]');if(tb){bkTab=tb.dataset.bktab;renderBackup();return}
  const r=t.closest('[data-bk]');if(r){bkSel=r.dataset.bk;renderBackup();return}
  if(t.closest('[data-bkback]')){bkSel=null;renderBackup();return}
  if(t.closest('[data-bkgo]')){bkRestore();return}
  if(t.closest('[data-bkdl]')){bkDownload();return}
  if(t.closest('[data-bknow]')){snapTake(SF_REASON.manual,events).then(s=>{toast(s?'已備份':'未能備份');renderBackup()});return}
  if(t.closest('[data-srvupd]')){closeOv($('#ovBackup'));openServerUpdate();return}
});

/* ---------- AI 大量刪除確認 ---------- */
function aiDelBlock(m,i){
  if(!m.hold||!m.hold.length)return '';
  if(m.holdDone)return `<div class="aiconfirm done">${m.holdDone==='ok'?`已刪除 ${m.hold.length} 個行程（刪除前已備份）`:'已保留，沒有刪除任何行程'}</div>`;
  const items=m.hold.map(id=>events.find(e=>e.id===id)).filter(Boolean);
  return `<div class="aiconfirm"><b>要刪除以下 ${items.length} 個行程嗎？</b><ul>${items.map(e=>`<li><span>${esc(e.date||'')}</span>${esc(e.title||'')}</li>`).join('')}</ul>
    <div class="actions"><button class="btn ghost" data-delno="${i}">保留</button><button class="btn danger" data-delok="${i}">確認刪除</button></div></div>`;
}
document.addEventListener('click',async e=>{
  const ok=e.target.closest('[data-delok]'),no=e.target.closest('[data-delno]');if(!ok&&!no)return;
  const i=+(ok||no).dataset[ok?'delok':'delno'],m=chat[i];if(!m||!m.hold||m.holdDone)return;
  if(ok){
    await snapTake('AI 刪除前',events);
    const r=applyActions(m.hold.map(id=>({type:'delete',id})));
    m.results=[...(m.results||[]),...r];m.holdDone='ok';toast(`已刪除 ${r.length} 個行程`);
  }else m.holdDone='no';
  saveChat();renderChat();
});
