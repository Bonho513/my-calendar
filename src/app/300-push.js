/* ---------- 推送通知（Service Worker＋Web Push） ----------
   iPhone 須 iOS 16.4 或以上，並由「主畫面」開啟的 App 才可以開啟。
   通知由 Google Drive 同步伺服器（第 4 版）每 5 分鐘檢查一次後發出，內容經加密，只有這部裝置可以讀取。 */
const PUSH_DEF={ev:true,dl:true,cp:true,brief:false,review:true};
const PUSH_ITEMS=[['ev','行程開始前','按「iPhone 提醒事項 → 提早提醒」的時間'],['dl','截止及考試','前一晚 8 時；全日事項當日早上 8 時'],['cp','優惠券到期','到期前 3 日及當日早上 9 時'],['brief','早晨摘要','每日早上 7:30 列出今日行程'],['review','每週回顧','星期日晚上 8 時']];
const IS_IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isStandalone=()=>(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const userTz=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Macau'}catch(e){return 'Asia/Macau'}};
const b64uBytes=s=>{s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a};
let swReg=null,pushBusy=false,pushPrefT=0;
async function swRegister(){
  if(DEMO||!('serviceWorker' in navigator))return null;
  if(!(location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname)))return null;
  try{swReg=await navigator.serviceWorker.register('sw.js');return swReg}catch(e){return null}
}
const pushPrefsOut=()=>({...PUSH_DEF,...(settings.pushPrefs||{}),lead:+settings.remLead||0});
function renderPushBox(){
  const b=$('#pushBox');if(!b)return;
  let msg='',act='';
  if(!pushSupported())msg=IS_IOS&&!isStandalone()?'請先在 Safari 點選「分享 → 加入主畫面」，再從主畫面開啟 App，便可以開啟通知（需要 iOS 16.4 或以上）。':'這個瀏覽器不支援推送通知。';
  else if(settings.syncMode!=='gdrive'||!settings.gdUrl)msg='通知經 Google Drive 同步伺服器發出，請先完成下方的「跨裝置同步」設定。';
  else if(!gdCan(4)){msg='需要先更新同步伺服器至第 4 版。';act='<button class="btn ghost" style="width:100%;margin-top:10px" data-srvupd>查看更新步驟</button>'}
  if(msg){b.innerHTML=`<p class="hint" style="margin:0">${msg}</p>${act}`;return}
  const perm=Notification.permission,on=!!settings.pushId&&perm==='granted',p=pushPrefsOut();
  if(!on){
    b.innerHTML=`<p class="hint" style="margin:0 0 12px">行程開始前、截止及考試前一晚、優惠券到期時，即使未開啟 App 都會收到提醒。</p>
      <button class="btn primary" id="pushOn" style="width:100%" ${perm==='denied'?'disabled':''}>開啟通知</button>
      ${perm==='denied'?'<p class="hint">你之前拒絕了通知權限。請到 iPhone「設定 → 通知」找到這個 App 並開啟「允許通知」。</p>':''}`;
    return;
  }
  b.innerHTML=`<div class="pushst"><i></i>這部裝置已開啟通知</div>
    ${PUSH_ITEMS.map(([k,n,d])=>`<div class="field"><label class="toggle"><span>${n}<small>${d}</small></span><input type="checkbox" data-pp="${k}" ${p[k]?'checked':''}></label></div>`).join('')}
    <div class="actions"><button class="btn ghost" id="pushTest">傳送測試通知</button><button class="btn ghost" id="pushOff">關閉通知</button></div>`;
}
async function pushEnable(){
  if(pushBusy)return;pushBusy=true;
  const btn=$('#pushOn');if(btn){btn.disabled=true;btn.innerHTML='<span class="spin"></span>設定中'}
  try{
    const perm=await Notification.requestPermission();
    if(perm!=='granted')throw new Error(perm==='denied'?'未獲通知權限':'未有允許通知');
    const reg=swReg||await swRegister();if(!reg)throw new Error('未能啟動背景服務');
    await navigator.serviceWorker.ready;
    const {pub}=await gdGet({act:'vapid'}),key=b64uBytes(pub);
    let sub=await reg.pushManager.getSubscription();
    if(sub){const k=sub.options&&sub.options.applicationServerKey&&new Uint8Array(sub.options.applicationServerKey);if(!k||k.length!==key.length||k.some((x,i)=>x!==key[i])){await sub.unsubscribe();sub=null}}
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    const j=await gdPost({act:'sub',sub:sub.toJSON(),prefs:pushPrefsOut(),tz:userTz(),ua:IS_IOS?'iPhone':(navigator.platform||'瀏覽器')});
    settings.pushId=j.id;saveSettings();
    if(j.trigger===false)toast('已開啟，但伺服器未能建立排程：請在 Apps Script 執行一次「setup」',6000);
    else{toast('已開啟通知，正在傳送測試通知…',3000);gdPost({act:'pushtest',id:j.id}).catch(()=>{})}
  }catch(e){toast('未能開啟通知：'+netErr(e.message||String(e)),5000)}
  pushBusy=false;renderPushBox();
}
async function pushDisable(){
  if(pushBusy)return;pushBusy=true;
  try{const reg=swReg||await navigator.serviceWorker.getRegistration();const sub=reg&&await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe()}catch(e){}
  try{if(settings.pushId)await gdPost({act:'unsub',id:settings.pushId})}catch(e){}
  settings.pushId='';saveSettings();pushBusy=false;renderPushBox();toast('已關閉這部裝置的通知');
}
async function pushTest(){
  const b=$('#pushTest');if(b){b.disabled=true;b.textContent='傳送中…'}
  try{const j=await gdPost({act:'pushtest',id:settings.pushId});toast(j.ok?'已傳送，數秒內應會收到':'傳送失敗（'+(j.error||j.code)+'）',4000)}
  catch(e){toast(/no_subscription/.test(e.message)?'伺服器找不到這部裝置，請關閉後再開啟通知':'傳送失敗：'+netErr(e.message),4500);if(/no_subscription/.test(e.message)){settings.pushId='';saveSettings();renderPushBox()}}
  if(b){b.disabled=false;b.textContent='傳送測試通知'}
}
$('#pushBox').addEventListener('click',e=>{
  if(e.target.closest('#pushOn'))pushEnable();
  else if(e.target.closest('#pushOff'))pushDisable();
  else if(e.target.closest('#pushTest'))pushTest();
});
$('#pushBox').addEventListener('change',e=>{
  const k=e.target.dataset&&e.target.dataset.pp;if(!k)return;
  settings.pushPrefs={...(settings.pushPrefs||{}),[k]:e.target.checked};saveSettings();
  clearTimeout(pushPrefT);pushPrefT=setTimeout(()=>gdPost({act:'subprefs',id:settings.pushId,prefs:pushPrefsOut(),tz:userTz()}).catch(e=>toast('未能更新通知設定：'+netErr(e.message),4000)),600);
});
/* 「提早提醒」改變時同步到伺服器 */
$('#sRemLead').addEventListener('change',()=>{if(settings.pushId&&gdCan(4)){settings.remLead=+$('#sRemLead').value||0;saveSettings();gdPost({act:'subprefs',id:settings.pushId,prefs:pushPrefsOut(),tz:userTz()}).catch(()=>{})}});

/* ---------- 由通知開啟：#d=日期 → 該日；#review → 每週回顧 ---------- */
function openFromLink(h){
  h=String(h||'');
  const d=h.match(/^#d=(\d{4}-\d{2}-\d{2})$/);
  if(d){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}selected=d[1];cursor=parseYmd(d[1]);setView('day');return true}
  if(h==='#review'){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}setTimeout(()=>openReview(),300);return true}
  return false;
}
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.type==='open'){const u=new URL(e.data.url,location.href);openFromLink(u.hash)}});
