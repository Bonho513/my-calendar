/* ---------- Siri 加事項（同步伺服器第 5 版） ----------
   捷徑呼叫 ?act=siri&key=同步密碼&text=句子，伺服器即時寫入雲端並回覆一句（Siri 讀出）。
   「AI 理解日期」：把 AI 設定（金鑰、網址、模型）存到使用者自己的 Apps Script 指令碼屬性；
   沒有啟用時，伺服器把句子加入今日全日待辦。App 同步後，以 via:'siri' 提示新加入的項目。 */
const SIRI_MIN=5;
function siriUrl(){return settings.gdUrl+'?act=siri&key='+encodeURIComponent(settings.gdKey)+'&text='}
function renderSiriBox(){
  const b=$('#siriBox');if(!b)return;
  if(DEMO){b.innerHTML=`<p class="hint" style="margin:0">示範版不可使用。正式版設定後，可以講「嘿 Siri，加日曆」直接加入事項。</p>`;return}
  if(settings.syncMode!=='gdrive'||!settings.gdUrl){b.innerHTML=`<p class="hint" style="margin:0">需要先設定 Google Drive 同步。</p>`;return}
  const v=settings.gdServer||0;
  if(v<SIRI_MIN){b.innerHTML=`<p class="hint" style="margin:0 0 10px">需要把同步伺服器更新到第 ${SIRI_MIN} 版（現時第 ${v||'？'} 版）。</p><button class="btn ghost" data-srvupd style="width:100%">查看更新步驟</button>`;return}
  const on=!!settings.siriAI,canAI=!!settings.apiKey;
  b.innerHTML=`<p class="hint" style="margin:0 0 10px">講「嘿 Siri，加日曆」即可加入事項，不用打開 App。</p>
    <div class="field"><label class="toggle">用 AI 理解日期及時間<input type="checkbox" id="sSiriAI" ${on?'checked':''} ${!canAI&&!on?'disabled':''}></label>
    <p class="hint" style="margin:6px 0 0">${canAI||on?'開啟後，AI 金鑰會存到你自己的 Apps Script 專案（只有你的 Google 帳戶看到），用來理解 Siri 的句子。':'先在上面「AI 助手」填寫 API Key。未開啟時，Siri 會把句子加入今日待辦。'}</p></div>
    <button class="btn ghost" data-siriopen style="width:100%">設定捷徑</button>`;
  const t=$('#sSiriAI');if(t)t.onchange=()=>siriSetAI(t.checked);
}
async function siriSetAI(on){
  const t=$('#sSiriAI');if(t)t.disabled=true;
  try{
    readSettings();
    const r=await gdPost({act:'aikey',ai:on?{k:settings.apiKey,b:settings.baseUrl,m:settings.model}:null,tz:Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Macau'});
    settings.siriAI=!!r.on;saveSettings();toast(r.on?'已啟用：Siri 會用 AI 理解日期':'已停用，伺服器已刪除 AI 金鑰');
  }catch(e){toast('未能更新：'+e.message,3500);if(t)t.checked=!on}
  renderSiriBox();
}
function openSiri(){
  $('#siriAiSt').textContent=settings.siriAI?'AI 理解日期：已開啟':'AI 理解日期：未開啟（句子會加入今日待辦）';
  $('#siriAiSt').classList.toggle('ok',!!settings.siriAI);
  openOv('#ovSiri');
}
$('#siriCopy').onclick=()=>{if(!settings.gdUrl){toast('請先設定 Google Drive 同步');return}copyText(siriUrl(),'捷徑網址')};
document.addEventListener('click',e=>{if(e.target.closest('[data-siriopen]'))openSiri()});
/* 同步後提示 Siri 新加入的項目（只記在本機） */
function siriNotice(){
  const seen=new Set(store.get('cal.siriSeen',[]));
  const fresh=events.filter(e=>e.via==='siri'&&!e.deleted&&!seen.has(e.id));
  if(!fresh.length)return;
  for(const e of fresh)seen.add(e.id);
  store.set('cal.siriSeen',[...seen].slice(-200));
  const e=fresh[0];
  setTimeout(()=>toast(fresh.length>1?`Siri 已加入 ${fresh.length} 項`:`Siri 已加入：${e.title}${e.date?'（'+mdShort(e.date)+'）':''}`,3200),500);
}
