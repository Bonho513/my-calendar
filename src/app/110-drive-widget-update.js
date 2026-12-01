/* ---------- Google Drive、小工具及版本更新 ---------- */
function genKey(){const a=new Uint8Array(12);crypto.getRandomValues(a);return Array.from(a,b=>'abcdefghijkmnpqrstuvwxyz23456789'[b%32]).join('')}
if(!settings.gdKey){settings.gdKey=genKey();saveSettings()}
const APP_HOME=/github\.io$/.test(location.hostname)?location.origin+location.pathname:'https://bonho513.github.io/my-calendar/';
const tplText=id=>document.getElementById(id).textContent.replace(/^\n/,'');
const serverCode=()=>tplText('tplServer').replace('"__KEY__"',JSON.stringify(settings.gdKey));
const widgetCode=()=>tplText('tplWidget').replace('"__URL__"',JSON.stringify(settings.gdUrl)).replace('"__KEY__"',JSON.stringify(settings.gdKey)).replace('"__APP__"',JSON.stringify(APP_HOME+'#sw='+swLite()));
function showSyncGroup(){const m=$('#sMode').value;document.querySelectorAll('.syncgrp').forEach(g=>g.classList.toggle('show',g.dataset.mode===m))}
$('#sMode').onchange=showSyncGroup;
function showCode(t,label){$('#codeTitle').textContent=label;$('#codeBox').value=t;openOv('#ovCode')}
async function copyText(t,label){try{await navigator.clipboard.writeText(t);toast('已複製'+label)}catch(e){showCode(t,label)}}
$('#codeSel').onclick=()=>{const b=$('#codeBox');b.focus();b.select();b.setSelectionRange(0,b.value.length)};
$('#gdHelp').onclick=()=>{readSettings();openOv('#ovGd')};
$('#gdCopy').onclick=()=>{readSettings();copyText(serverCode(),'伺服器程式碼')};
$('#gdConnect').onclick=async()=>{
  readSettings();
  if(!settings.gdUrl){toast('請先填入 Apps Script 網址');$('#sGdUrl').focus();return}
  if(!/^https:\/\/script\.google(usercontent)?\.com\//.test(settings.gdUrl)){toast('網址格式不正確，應以 https://script.google.com/ 開頭',3500);return}
  settings.syncMode='gdrive';$('#sMode').value='gdrive';showSyncGroup();saveSettings();
  const b=$('#gdConnect');b.disabled=true;b.innerHTML='<span class="spin"></span>連接中';
  await sync(true);
  b.disabled=false;b.textContent='連接 Google Drive';
};
const copyWidget=()=>{readSettings();if(settings.syncMode!=='gdrive'||!settings.gdUrl){toast('請先完成 Google Drive 同步設定',3000);return}copyText(widgetCode(),'小工具程式碼')};
$('#wgCopy').onclick=copyWidget;$('#wgCopy2').onclick=copyWidget;
$('#wgHelp').onclick=()=>openOv('#ovWg');
setInterval(()=>{if(document.visibilityState==='visible'&&settings.autoSync&&syncReady()&&!document.querySelector('.overlay.show'))sync()},120000);
async function checkUpdate(){
  if(DEMO||location.protocol!=='https:'||!/github\.io$/.test(location.hostname))return;
  if(document.querySelector('.overlay.show')||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||''))return;
  try{
    const r=await fetch(location.pathname+'?check='+Date.now(),{cache:'no-store'});if(!r.ok)return;
    const m=(await r.text()).match(new RegExp("const APP_"+"VERSION='([^']+)'"));if(!m||m[1]===APP_VERSION)return;
    const last=store.get('cal.updTry',{});if(last.v===m[1]&&Date.now()-last.t<10*60*1000)return;
    store.set('cal.updTry',{v:m[1],t:Date.now()});store.set('cal.updated',m[1]);
    location.replace(location.pathname+'?v='+encodeURIComponent(m[1]));
  }catch(e){}
}
setInterval(checkUpdate,30*60*1000);
if(store.get('cal.updated','')===APP_VERSION){store.set('cal.updated','');setTimeout(()=>toast('已更新至最新版本'),1200)}

