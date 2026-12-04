/* ---------- 同步伺服器版本及更新提示 ---------- */
const SERVER_LATEST=5;
function renderSrvBox(){
  const b=$('#srvBox');if(!b)return;
  const v=settings.gdServer||0;
  if(settings.syncMode!=='gdrive'||!settings.gdUrl||!v||v>=SERVER_LATEST){b.innerHTML='';return}
  b.innerHTML=`<div class="srvnote"><b>同步伺服器有新版本</b><span>第 ${SERVER_LATEST} 版加入 Siri 加事項${v<4?'、Google Drive 每日備份及推送通知':''}（你現時用第 ${v} 版）。約需 3 分鐘，須在電腦完成。</span><button class="btn ghost" data-srvupd>查看更新步驟</button></div>`;
}
function openServerUpdate(){
  const v=settings.gdServer||0;
  $('#srvBody').innerHTML=v>=SERVER_LATEST?`<p class="srvok">已是最新版本（第 ${v} 版）。</p>`:`<p class="hint" style="margin:0 0 6px">現時第 ${v||'？'} 版，最新第 ${SERVER_LATEST} 版。建議在電腦完成。</p>`;
  openOv('#ovSrv');
}
$('#srvCopy').onclick=()=>{readSettings();copyText(serverCode(),'伺服器程式碼')};
document.addEventListener('click',e=>{if(e.target.closest('[data-srvupd]')&&!e.target.closest('#ovBackup'))openServerUpdate()});
function settingsExtras(){renderSrvBox();renderPushBox();renderSiriBox();$('#sGymName').value=gymName()}
$('#sGymName').addEventListener('change',()=>{settings.gymName=$('#sGymName').value.trim()||GYM_DEFAULT;$('#sGymName').value=settings.gymName;saveSettings();if(prefsReconcile()){persist();scheduleSync()}if(view==='todo'){const y=window.scrollY;render();window.scrollTo(0,y)}});
