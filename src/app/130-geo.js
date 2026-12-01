/* ---------- 地點打卡 ---------- */
const GEO_MIN=10,GEO_DEF=60;
let geoBusy=false;
const hmNow=(d=new Date())=>pad(d.getHours())+':'+pad(d.getMinutes());
function distM(a,b,c,d){const r=x=>x*Math.PI/180,h=Math.sin(r(c-a)/2)**2+Math.cos(r(a))*Math.cos(r(c))*Math.sin(r(d-b)/2)**2;return 12742e3*Math.asin(Math.min(1,Math.sqrt(h)))}
const fmtDist=m=>m<1000?Math.max(10,Math.round(m/10)*10)+' 米':(m/1000).toFixed(m<10000?1:0)+' 公里';
function getPos(fresh){return new Promise((res,rej)=>{
  if(!navigator.geolocation)return rej(new Error('此裝置不支援定位'));
  navigator.geolocation.getCurrentPosition(p=>res(p.coords),e=>rej(new Error(e.code===1?'未允許使用位置。請於 iPhone「設定 → 私隱與保安 → 定位服務 → Safari 網站」選擇「使用 App 期間」':e.code===3?'定位逾時，請稍後再試':'未能取得目前位置')),
    {enableHighAccuracy:true,timeout:15000,maximumAge:fresh?0:20000});
})}
async function geoPermitted(){if(settings.geoOk)return true;try{return (await navigator.permissions.query({name:'geolocation'})).state==='granted'}catch(e){return false}}
const isWorkout=e=>!e.deleted&&catIdx(e.color)===3&&!!(e.geo||e.wkLive||e.done||(e.wk&&e.wk.length));
function geoActive(){const t=todayStr(),y=ymd(addDays(new Date(),-1));return live().filter(e=>(e.geo||e.wkLive)&&!e.geoOut&&(e.date===t||e.date===y)).sort((a,b)=>(b.date+b.start).localeCompare(a.date+a.start))}
const geoElapsed=e=>Math.max(0,(e.date===todayStr()?nowMin():toMin(e.end||e.start))-toMin(e.start));
const geoFixEnd=e=>{if(toMin(e.end)<=toMin(e.start))e.end=fromMin(Math.min(toMin(e.start)+1,1439))};
function geoStart(p,auto){
  const d=new Date(),s=hmNow(d);
  const ev={id:`geo-${todayStr()}-${p.id}-${s.replace(':','')}`,title:p.act||'健身',date:todayStr(),allDay:false,start:s,end:s,location:p.name,
    notes:auto?'到達地點時自動記錄':'',color:colorFor('',p.act||'健身'),done:false,geo:p.id,geoSeen:+d,updatedAt:+d};
  geoFixEnd(ev);events.push(ev);return ev;
}
function geoClose(e,how){
  const now=Date.now(),startMs=parseYmd(e.date).getTime()+toMin(e.start)*60000;
  e.geoOut=true;e.updatedAt=now;
  if(how==='left'&&now-startMs<GEO_MIN*60000){e.deleted=true;return 'short'}
  let endMs;
  if(how==='manual'||now-(e.geoSeen||startMs)<=20*60000)endMs=now;
  else{endMs=Math.min(now,Math.max(e.geoSeen||startMs,startMs+GEO_DEF*60000));if(!/估計/.test(e.notes||''))e.notes=[e.notes,'結束時間為估計，可自行修改'].filter(Boolean).join('　')}
  const ed=new Date(endMs);e.end=ymd(ed)!==e.date?'23:59':hmNow(ed);geoFixEnd(e);e.done=true;return 'ok';
}
function geoEnd(id){
  const e=events.find(x=>x.id===id&&!x.deleted);if(!e)return;
  geoClose(e,'manual');persist();scheduleSync();const y=window.scrollY;render();window.scrollTo(0,y);
  const n=wkSets(e);toast(`已結束${e.title}，共 ${durTxt(toMin(e.end)-toMin(e.start))}${n?`，完成 ${n} 組`:''}`,3500);
}
async function geoCheck(manual){
  const pl=settings.places||[];
  if(!pl.length){if(manual){fillSettings();openOv('#ovSet');openPlace(null)}return}
  if(DEMO){if(manual)toast('預覽版不會讀取位置，請在 iPhone 上的日曆 App 使用',3500);return}
  if(geoBusy)return;geoBusy=true;
  const btn=document.querySelector('[data-gycheck]');if(btn){btn.disabled=true;btn.textContent='偵測中…'}
  try{
    const c=await getPos(manual);
    if(!settings.geoOk){settings.geoOk=true;saveSettings()}
    let best=null;for(const p of pl){const d=distM(c.latitude,c.longitude,p.lat,p.lng);if(!best||d<best.d)best={p,d}}
    const inside=!!best&&best.d<=best.p.r+Math.min(c.accuracy||0,100);
    const now=Date.now(),t=todayStr();let msg='',changed=false;
    for(const e of geoActive().filter(x=>x.geo)){
      if(inside&&e.geo===best.p.id&&e.date===t){e.end=hmNow();geoFixEnd(e);e.geoSeen=now;e.updatedAt=now;changed=true;if(manual)msg=`${e.title}進行中，已記錄至 ${e.end}`}
      else{const r=geoClose(e,'left');changed=true;msg=r==='short'?`停留少於 ${GEO_MIN} 分鐘，未有記錄${e.title}`:`已結束${e.title}，共 ${durTxt(toMin(e.end)-toMin(e.start))}`}
    }
    if(inside&&!geoActive().some(e=>e.geo===best.p.id)){
      const recent=live().some(e=>e.geo===best.p.id&&e.geoOut&&e.date===t&&nowMin()-toMin(e.end)<45);
      if(manual||!recent){geoStart(best.p,!manual);changed=true;msg=`已到達${best.p.name}，開始記錄${best.p.act||'健身'}`}
    }
    if(!msg&&manual){msg=`目前不在已設定的地點（距離${best.p.name}約 ${fmtDist(best.d)}）`;geoMissAt=Date.now()}
    if(changed){persist();scheduleSync()}
    if(msg)toast(msg,3500);
  }catch(err){if(manual){toast(err.message,5000);geoMissAt=Date.now()}}
  finally{geoBusy=false;if(view==='todo'&&!document.querySelector('.overlay.show')){const y=window.scrollY;render();window.scrollTo(0,y)}maybeWkPrompt()}
}
async function geoAutoCheck(){
  if(DEMO||settings.geoAuto===false||!(settings.places||[]).length||document.visibilityState!=='visible')return;
  if(!(await geoPermitted()))return;
  for(let i=0;i<40&&syncing;i++)await new Promise(r=>setTimeout(r,250));
  geoCheck(false);
}
function geoDedupe(list){
  const g={},now=Date.now();let ch=false;
  for(const e of list){if(e.deleted||!e.geo)continue;(g[e.geo+'|'+e.date]=g[e.geo+'|'+e.date]||[]).push(e)}
  for(const k in g){
    const a=g[k].sort((x,y)=>x.start.localeCompare(y.start)||x.id.localeCompare(y.id));
    for(let i=1;i<a.length;i++){
      const p=a[i-1],q=a[i];
      if(toMin(q.start)-toMin(p.end||p.start)>10)continue;
      const keep=p.id<q.id?p:q,drop=keep===p?q:p;
      Object.assign(keep,{start:p.start,end:fromMin(Math.max(toMin(p.end||p.start),toMin(q.end||q.start))),geoOut:!!(p.geoOut||q.geoOut),
        done:!!(p.done||q.done||p.geoOut||q.geoOut),geoSeen:Math.max(p.geoSeen||0,q.geoSeen||0),updatedAt:now});
      drop.deleted=true;drop.updatedAt=now;a[i]=keep;ch=true;
    }
  }
  return ch;
}
setInterval(()=>{if(document.visibilityState==='visible')geoAutoCheck()},5*60*1000);
setInterval(()=>{document.querySelectorAll('[data-gyel]').forEach(el=>{const e=events.find(x=>x.id===el.dataset.gyel);if(e)el.textContent=durTxt(geoElapsed(e))})},30000);

function weekWorkouts(s){const a=ymd(s),b=ymd(addDays(s,6));return live().filter(e=>isWorkout(e)&&e.date>=a&&e.date<=b)}
function gymCard(){
  const pl=settings.places||[],act=geoActive()[0],t=todayStr();
  if(act){const n=wkSets(act);
    return `<section class="glass gycard live"><div class="gy-top"><div class="gy-pin">${ICON_PIN}</div><div class="gy-b"><b>${esc(act.title)}中</b><span>已進行 <em data-gyel="${act.id}">${durTxt(geoElapsed(act))}</em>　${act.start} 開始${act.location?'　'+esc(act.location):''}</span></div>${FITB}</div>
      <div class="gy-sum">${n?`${esc(wkSummary(act))}　共 <em>${n}</em> 組`:'尚未記錄動作。點選「健身紀錄」，逐組記下重量及次數。'}</div>
      <div class="gy-acts"><button class="gy-go pri" data-wkopen="${act.id}">${DUMB}健身紀錄</button><button class="gy-go" data-gyend="${act.id}">結束健身</button></div></section>`}
  const fin=live().filter(e=>e.date===t&&catIdx(e.color)===3&&((e.geo||e.wkLive)?e.geoOut:wkSets(e)>0)).sort((a,b)=>b.start.localeCompare(a.start))[0];
  if(fin){const n=wkSets(fin),mins=toMin(fin.end||fin.start)-toMin(fin.start);
    return `<section class="glass gycard"><div class="gy-top"><div class="gy-pin">${DUMB}</div><div class="gy-b"><b>今日${esc(fin.title)}已完成</b><span>${mins>0?durTxt(mins):''}${n?`　共 <em>${n}</em> 組`:''}${fin.location?'　'+esc(fin.location):''}</span></div>${FITB}<button class="gy-go" data-wkopen="${fin.id}">查看紀錄</button></div>${n?`<div class="gy-sum">${esc(wkSummary(fin))}</div>`:''}</section>`}
  if(!pl.length){if(!live().some(isWorkout))return '';const k=weekWorkouts(startOfWeek(new Date())).length;
    return `<section class="glass gycard"><div class="gy-top"><div class="gy-pin">${DUMB}</div><div class="gy-b"><b>健身日曆</b><span>本週已運動 <em>${k}</em> 次</span></div><button class="gy-go" data-fitcal>打開</button></div></section>`}
  const n=weekWorkouts(startOfWeek(new Date())).length,miss=Date.now()-geoMissAt<180000;
  return `<section class="glass gycard"><div class="gy-top"><div class="gy-pin">${ICON_PIN}</div><div class="gy-b"><b>地點打卡</b><span>${esc(pl.map(p=>p.name).join('、'))}　本週已運動 <em>${n}</em> 次</span></div>${FITB}${miss?'<button class="gy-go" data-wkstart>仍然開始</button>':''}<button class="gy-go" data-gycheck ${geoBusy?'disabled':''}>${geoBusy?'偵測中…':'打卡'}</button></div></section>`;
}
function habitCard(s){
  const W=[];for(let i=7;i>=0;i--){const ws=addDays(s,-7*i),l=weekWorkouts(ws);W.push({ws,n:l.length,h:l.reduce((x,e)=>x+hoursOf(e),0)})}
  if(!(settings.places||[]).length&&!W.some(w=>w.n))return '';
  const cur=W[7],max=Math.max(3,...W.map(w=>w.n));
  let st=0;for(let i=7;i>=0;i--){if(W[i].n)st++;else if(i===7)continue;else break}
  return `<section class="glass"><div class="ptitle">運動習慣<span>最近 8 週<button class="ptbtn" data-fitcal>健身日曆</button></span></div><div class="habit">
    <div class="hk"><div><b>${cur.n}</b><span>本週次數</span></div><div><b>${fmtH(cur.h)}</b><span>本週時數</span></div><div><b>${st}</b><span>連續週數</span></div></div>
    <div class="hbars">${W.map((w,i)=>`<i class="${w.n?'on':''} ${i===7?'cur':''}" style="height:${Math.max(6,w.n/max*100)}%" title="${w.n} 次"></i>`).join('')}</div>
    <div class="hlbl">${W.map(w=>`<span>${w.ws.getMonth()+1}/${w.ws.getDate()}</span>`).join('')}</div></div></section>`;
}

/* 地點設定 */
function renderPlaces(){
  const pl=settings.places||[];
  $('#placeList').innerHTML=pl.length?pl.map(p=>`<button class="plc" data-plc="${p.id}">${ICON_PIN}<div class="pb"><b>${esc(p.name)}</b><span>記錄為「${esc(p.act)}」　範圍 ${p.r} 米</span></div><span class="pe">編輯</span></button>`).join(''):'<p class="hint" style="margin:0 0 12px">尚未設定地點。</p>';
}
$('#placeList').onclick=e=>{const b=e.target.closest('[data-plc]');if(b)openPlace(settings.places.find(p=>p.id===b.dataset.plc))};
let plEditing=null,plDelArmed=false;
function openPlace(p){
  plEditing=p||null;$('#plTitle').textContent=p?'編輯地點':'新增地點';
  $('#plName').value=p?p.name:'健身室';$('#plAct').value=p?p.act:'健身';$('#plR').value=String(p?p.r:150);
  $('#plPos').value=p?`${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`:'';
  $('#plInfo').textContent='身處該地點時點選「使用目前位置」。亦可在 Google 地圖長按該地點，複製座標後貼上。';
  $('#plDel').style.display=p?'':'none';$('#plDel').textContent='刪除';plDelArmed=false;openOv('#ovPlace');
}
$('#placeAdd').onclick=()=>openPlace(null);
$('#plHere').onclick=async()=>{
  if(DEMO){$('#plInfo').textContent='預覽版不會讀取位置。';return}
  const b=$('#plHere');b.disabled=true;b.innerHTML='<span class="spin"></span>正在取得位置';
  try{const c=await getPos(true);$('#plPos').value=`${c.latitude.toFixed(6)}, ${c.longitude.toFixed(6)}`;
    $('#plInfo').textContent=`已取得目前位置，誤差約 ${Math.round(c.accuracy)} 米。`;settings.geoOk=true;saveSettings()}
  catch(err){$('#plInfo').textContent=err.message}
  finally{b.disabled=false;b.textContent='使用目前位置'}
};
const parsePos=v=>{const m=String(v).match(/(-?\d{1,3}(?:\.\d+)?)\s*[,，\s]\s*(-?\d{1,3}(?:\.\d+)?)/);if(!m)return null;const lat=+m[1],lng=+m[2];return Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null};
$('#plSave').onclick=()=>{
  const name=$('#plName').value.trim(),act=$('#plAct').value.trim()||'健身',pos=parsePos($('#plPos').value),r=+$('#plR').value||150;
  if(!name){toast('請填寫地點名稱');$('#plName').focus();return}
  if(!pos){toast('請點選「使用目前位置」或貼上座標',3000);return}
  if(plEditing)Object.assign(plEditing,{name,act,r,...pos});else settings.places.push({id:'p'+uid().slice(-6),name,act,r,...pos});
  saveSettings();renderPlaces();closeOv($('#ovPlace'));toast('已儲存地點');if(view==='todo'&&!$('#ovSet').classList.contains('show'))render();
};
$('#plDel').onclick=()=>{
  if(!plEditing)return;
  if(!plDelArmed){plDelArmed=true;$('#plDel').textContent='再按一次確認';setTimeout(()=>{plDelArmed=false;$('#plDel').textContent='刪除'},2500);return}
  settings.places=settings.places.filter(p=>p!==plEditing);saveSettings();renderPlaces();closeOv($('#ovPlace'));toast('已刪除地點');
};
const geoUrl=(p,a)=>`${settings.gdUrl}?key=${encodeURIComponent(settings.gdKey)}&act=${a}&pid=${encodeURIComponent(p.id)}&place=${encodeURIComponent(p.name)}&title=${encodeURIComponent(p.act||'健身')}&color=${encodeURIComponent(colorFor('',p.act||'健身'))}&tz=${encodeURIComponent((Intl.DateTimeFormat().resolvedOptions().timeZone)||'Asia/Macau')}`;
$('#geoHelp').onclick=()=>{
  readSettings();const pl=settings.places||[];let h='';
  if(settings.syncMode!=='gdrive'||!settings.gdUrl)h='<p class="hint" style="margin:6px 0 4px;color:var(--danger)">請先完成 Google Drive 同步設定。</p>';
  else if(!pl.length)h='<p class="hint" style="margin:6px 0 4px;color:var(--danger)">請先新增地點。</p>';
  else{
    if((settings.gdServer||1)<2)h+='<p class="hint" style="margin:6px 0 4px;color:var(--danger)">你的 Google Drive 伺服器程式碼版本較舊，未能接收打卡記錄。請先於「Google Drive 設定教學」複製新版伺服器程式碼，貼到 Apps Script 後重新部署。</p>';
    h+=pl.map(p=>`<div class="geourl"><b>${esc(p.name)}</b><div class="actions" style="margin:0"><button class="btn ghost" data-gu="${p.id}|in">複製「到達」網址</button><button class="btn ghost" data-gu="${p.id}|out">複製「離開」網址</button></div></div>`).join('');
  }
  $('#geoUrls').innerHTML=h;openOv('#ovGeo');
};
$('#geoUrls').onclick=e=>{const b=e.target.closest('[data-gu]');if(!b)return;const[id,a]=b.dataset.gu.split('|');const p=settings.places.find(x=>x.id===id);if(p)copyText(geoUrl(p,a),a==='in'?'「到達」網址':'「離開」網址')};

