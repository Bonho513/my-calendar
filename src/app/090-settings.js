/* ---------- settings ---------- */
function fillSettings(){
  $('#sBase').value=settings.baseUrl;$('#sModel').value=settings.model;$('#sKey').value=settings.apiKey;
  $('#sGh').value=settings.ghToken;$('#sGist').value=settings.gistId;$('#sAuto').checked=settings.autoSync;
  $('#sMode').value=settings.syncMode;$('#sGdUrl').value=settings.gdUrl||'';$('#sGdKey').value=settings.gdKey||'';showSyncGroup();
  $('#sGeoAuto').checked=settings.geoAuto!==false;renderPlaces();renderHolList();$('#sGcal').checked=!!(gcCfg()&&gcCfg().on);renderGcStatus();
  $('#sBrief').checked=settings.brief!==false;$('#sEve').checked=settings.eve!==false;
  $('#sRemName').value=settings.remName||'';$('#sRemLead').value=String(settings.remLead??15);
  const p=[...$('#sPreset').options].find(o=>o.value===settings.baseUrl+'|'+settings.model);$('#sPreset').value=p?p.value:'';
  settingsExtras();
}
function readSettings(){
  settings.baseUrl=$('#sBase').value.trim()||'https://api.deepseek.com';settings.model=$('#sModel').value.trim()||'deepseek-chat';
  settings.apiKey=$('#sKey').value.trim();settings.ghToken=$('#sGh').value.trim();
  const g=$('#sGist').value.trim().replace(/^.*\//,'');
  if(g!==settings.gistId){settings.gistId=g;settings.lastSync=0}
  settings.autoSync=$('#sAuto').checked;
  settings.syncMode=$('#sMode').value;settings.gdUrl=$('#sGdUrl').value.trim();settings.gdKey=$('#sGdKey').value.trim()||settings.gdKey;
  const km=settings.gdUrl.match(/[?&]key=([^&#\s]+)/);if(km){settings.gdKey=decodeURIComponent(km[1]);settings.gdUrl=settings.gdUrl.replace(/[?&]key=[^&#\s]*/,'').replace(/\?$/,'');$('#sGdUrl').value=settings.gdUrl;$('#sGdKey').value=settings.gdKey}
  settings.brief=$('#sBrief').checked;settings.eve=$('#sEve').checked;settings.geoAuto=$('#sGeoAuto').checked;
  settings.remName=$('#sRemName').value.trim()||'加入提醒';settings.remLead=+$('#sRemLead').value||0;saveSettings();
}
$('#openSettings').onclick=()=>{fillSettings();openOv('#ovSet')};
$('#sPreset').onchange=e=>{if(!e.target.value)return;const[b,m]=e.target.value.split('|');$('#sBase').value=b;$('#sModel').value=m};
$('#saveSet').onclick=()=>{readSettings();closeOv($('#ovSet'));render();toast('設定已儲存');if(syncReady())sync()};
$('#testAi').onclick=async()=>{readSettings();const b=$('#testAi');b.disabled=true;b.innerHTML='<span class="spin"></span>測試中';
  try{if(!settings.apiKey)throw new Error('請先填入 API Key');await callAPI([{role:'system',content:'只輸出 JSON'},{role:'user',content:'回覆 {"ok":true}'}]);toast('連線成功')}
  catch(e){toast(netErr(e.message),4000)}
  finally{b.disabled=false;b.textContent='測試連線'}};
$('#syncNow').onclick=()=>{readSettings();fillSettings();sync(true)};

