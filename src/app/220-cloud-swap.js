/* ---------- 雲端設定同步及換機碼 ---------- */
const prefsPick=s=>({gymName:String(s.gymName||'耀晉健身房'),places:Array.isArray(s.places)?s.places:[],brief:s.brief!==false,eve:s.eve!==false,geoAuto:false,remName:s.remName||'加入提醒',remLead:Number.isFinite(+s.remLead)?+s.remLead:15,baseUrl:s.baseUrl||'',model:s.model||''});
const prefsDefault=p=>!p.places.length&&p.brief&&p.eve;
function prefsReconcile(){
  const r=events.find(e=>e.id==='cfg-prefs'&&!e.deleted),cur=prefsPick(settings),cj=JSON.stringify(cur);
  if(r&&(r.updatedAt||0)>(settings.prefsAt||0)){
    const p=prefsPick(r),pj=JSON.stringify(p);settings.prefsAt=r.updatedAt;settings.prefsLast=pj;
    if(pj!==cj){Object.assign(settings,p);if(typeof renderPlaces==='function')renderPlaces()}
    saveSettings();return 0;
  }
  const changed=settings.prefsLast?cj!==settings.prefsLast:(!r&&!prefsDefault(cur));
  if(!changed)return 0;
  const now=Date.now();
  if(r)Object.assign(r,cur,{updatedAt:now});else events.push({id:'cfg-prefs',cfg:'prefs',...cur,updatedAt:now});
  settings.prefsAt=now;settings.prefsLast=cj;saveSettings();return 1;
}
function cloudCard(){
  if(DEMO||syncReady())return '';
  const n=live().length;
  return `<section class="glass cloudcard"><div class="cc-t"><div class="cc-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .7-7.94A6 6 0 0 0 6.1 9.2 4.5 4.5 0 0 0 7 18z"/><path d="M12 11v5M9.8 13.2 12 11l2.2 2.2"/></svg></div><div><b>${n?'紀錄只儲存在這部手機':'已在其他手機使用？'}</b><span>${n?'換機或清除 Safari 資料便會遺失。開啟 Google Drive 同步，紀錄就會儲存在雲端。':'輸入換機碼，即可從 Google Drive 還原所有紀錄及設定。'}</span></div></div><div class="cc-a"><button class="${n?'pri':''}" data-cloudset>設定雲端同步</button><button class="${n?'':'pri'}" data-swopen>輸入換機碼</button></div></section>`;
}
const b64u=s=>btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64u=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return atob(s)};
function swMake(){const o={u:settings.gdUrl,k:settings.gdKey};if(settings.apiKey)o.a=settings.apiKey;if(settings.baseUrl)o.b=settings.baseUrl;if(settings.model)o.m=settings.model;return 'MYCAL1-'+b64u(JSON.stringify(o))}
function swParse(t){
  const m=String(t||'').replace(/\s+/g,'').match(/MYCAL1-([A-Za-z0-9_\-]+)/);if(!m)return null;
  try{const o=JSON.parse(unb64u(m[1]));return o&&/^https:\/\/script\.google\.com\//.test(o.u||'')&&o.k?o:null}catch(e){return null}
}
$('#swCopy').onclick=()=>{readSettings();if(settings.syncMode!=='gdrive'||!syncReady()){toast('請先設定並連接 Google Drive 同步',3000);return}copyText(swMake(),'換機碼')};
$('#swGo').onclick=()=>{
  const o=swParse($('#swIn').value);if(!o){toast('換機碼不正確，請確認已完整貼上',3200);$('#swIn').focus();return}
  settings.syncMode='gdrive';settings.gdUrl=o.u;settings.gdKey=o.k;if(o.a)settings.apiKey=o.a;if(o.b)settings.baseUrl=o.b;if(o.m)settings.model=o.m;
  settings.lastSync=0;saveSettings();$('#swIn').value='';closeOv($('#ovSwap'));if($('#ovSet').classList.contains('show'))fillSettings();
  toast('已連接雲端，正在下載紀錄…',3000);render();sync(true);
};
function swLite(){return 'MYCAL1-'+b64u(JSON.stringify({u:settings.gdUrl,k:settings.gdKey}))}
/* 由小工具開啟：網址帶 #sw=換機碼 → 自動連接雲端，隨即從網址列移除 */
(function(){
  const h=location.hash||'';if(DEMO||!/^#sw=MYCAL1-/.test(h))return;
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
  const o=swParse(h.slice(4));if(!o)return;
  if(settings.syncMode==='gdrive'&&settings.gdUrl)return;
  settings.syncMode='gdrive';settings.gdUrl=o.u;settings.gdKey=o.k;settings.lastSync=0;saveSettings();
  setTimeout(()=>{toast('已連接雲端，正在下載紀錄…',3000);sync(true)},400);
})();
document.addEventListener('click',e=>{
  if(e.target.closest('[data-swopen]')){const ov=e.target.closest('.overlay');if(ov&&ov.id!=='ovSet')closeOv(ov);$('#swIn').value='';openOv('#ovSwap');setTimeout(()=>$('#swIn').focus(),300);return}
  if(e.target.closest('[data-cloudset]')){fillSettings();$('#sMode').value='gdrive';showSyncGroup();openOv('#ovSet');setTimeout(()=>{const g=document.querySelector('.syncgrp[data-mode="gdrive"]');if(g)g.scrollIntoView({block:'center',behavior:'smooth'})},350)}
});
