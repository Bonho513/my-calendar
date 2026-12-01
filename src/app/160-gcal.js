/* ---------- Google 日曆 ---------- */
let gcForce=false,gcErr='',gcErrShown='';
const gcCfg=()=>events.find(e=>e.id==='cfg-gcal'&&!e.deleted);
function gcErrMsg(m){return /permission|authoriz|授權|權限/i.test(m)?'Google 日曆尚未授權，請在 Apps Script 完成授權後再試':'Google 日曆同步失敗：'+m}
function gcSet(on){
  let c=events.find(e=>e.id==='cfg-gcal');if(!c){c={id:'cfg-gcal',cfg:'gcal'};events.push(c)}
  c.deleted=false;c.on=!!on;c.tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Macau';c.updatedAt=Date.now();persist();
}
function renderGcStatus(){
  const el=$('#gcStat');if(!el)return;const on=!!(gcCfg()&&gcCfg().on),old=(settings.gdServer||1)<3;
  el.textContent=!on?'':old?'需要先更新 Google Drive 伺服器程式碼至第 3 版。':gcErr?gcErrMsg(gcErr):'已開啟。每次同步都會更新 Google 日曆，Google 日曆的改動約 2 分鐘內會出現在 App。';
  el.style.color=on&&(old||gcErr)?'var(--danger)':'';
}
$('#sGcal').onchange=()=>{
  const on=$('#sGcal').checked;
  if(on&&!(settings.syncMode==='gdrive'&&settings.gdUrl)){toast('請先連接 Google Drive');$('#sGcal').checked=false;return}
  gcSet(on);gcForce=on;renderGcStatus();if(syncReady())sync(true).then(renderGcStatus);
};

