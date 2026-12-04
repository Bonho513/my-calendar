/* ---------- sync (GitHub Gist) ---------- */
let syncing=false,syncError='',syncTimer=null,syncAgain=false;
const syncReady=()=>settings.syncMode==='gdrive'?!!(settings.gdUrl&&settings.gdKey):settings.syncMode==='gist'?!!settings.ghToken:false;
function scheduleSync(){if(settings.autoSync&&syncReady()){clearTimeout(syncTimer);syncTimer=setTimeout(()=>sync(),1200)}}
async function gh(path,opt={}){
  const r=await fetch('https://api.github.com'+path,{...opt,cache:'no-store',headers:{Authorization:'Bearer '+settings.ghToken,Accept:'application/vnd.github+json',...(opt.body?{'Content-Type':'application/json'}:{})}});
  if(!r.ok)throw new Error(r.status===401?'GitHub Token 不正確':r.status===404?'找不到這個 Gist，請檢查 ID 和 Token 權限':'GitHub 回應 '+r.status);
  return r.json();
}
const evSig=l=>l.map(e=>e.id+':'+(e.updatedAt||0)).sort().join('|');
function merge(a,b){
  const m=new Map();
  for(const e of [...a,...b]){const o=m.get(e.id);if(!o){m.set(e.id,e);continue}
    let w=(e.updatedAt||0)>(o.updatedAt||0)?e:o;const l=w===e?o:e;
    if(!w.deleted&&(l.wkAt||0)>(w.wkAt||0))w={...w,wk:l.wk,wkAt:l.wkAt,updatedAt:Math.max(w.updatedAt||0,l.updatedAt||0)+1};
    if(!('gcId' in w)&&('gcId' in l)){w={...w};for(const k of ['gcId','gcKey','gcAt','gcPushed','gcRec','src'])if(k in l)w[k]=l[k]}
    m.set(e.id,w)}
  const cutoff=Date.now()-90*864e5;
  return [...m.values()].filter(e=>!(e.deleted&&(e.updatedAt||0)<cutoff));
}
$('#syncBtn').onclick=()=>{if(!syncReady()){fillSettings();openOv('#ovSet');toast('請先設定跨裝置同步');return}sync(true)};
async function syncDrive(){
  const force=gcForce;gcForce=false;
  const r=await fetch(settings.gdUrl,{method:'POST',body:JSON.stringify({key:settings.gdKey,events,calForce:force}),cache:'no-store'});
  if(!r.ok)throw new Error('Google Drive 回應 '+r.status);
  let j;try{j=await r.json()}catch(e){throw new Error('未能讀取回應，請確認部署時「具有存取權的使用者」設為「所有人」')}
  if(!j.ok)throw new Error(j.error==='unauthorized'?'同步密碼不正確':'同步失敗：'+(j.error||'未知錯誤'));
  settings.gdServer=j.server||1;gcErr=j.calErr||'';if(j.more)syncAgain=true;
  return Array.isArray(j.events)?j.events:[];
}
async function sync(manual){
  if(!syncReady())return;
  if(manual)gcForce=true;
  if(syncing){syncAgain=true;return}
  syncing=true;syncError='';renderSyncStatus();
  try{
    if(settings.syncMode==='gdrive'){
      const remote=await syncDrive();const merged=merge(events,remote);
      for(const e of merged)if(!e.cfg&&!e.color&&e.title)e.color=colorFor('',e.title+' '+(e.notes||''));
      const dd=geoDedupe(merged);const changedLocal=dd||JSON.stringify(merged)!==JSON.stringify(events);
      safetyAfterMerge(events,merged,'同步');events=merged;persist();siriNotice();settings.lastSync=Date.now();saveSettings();if(dd||evSig(merged)!==evSig(remote))syncAgain=true;snapDaily();
      if(changedLocal&&view!=='ai'){const y=window.scrollY;render();window.scrollTo(0,y)}
      if(manual)toast('已與 Google Drive 同步');
      if(gcErr&&(gcErr!==gcErrShown||manual)&&gcCfg()&&gcCfg().on){gcErrShown=gcErr;toast(gcErrMsg(gcErr),5000)}else if(!gcErr)gcErrShown='';
      renderGcStatus();
      return;
    }
    let remote=[];
    if(settings.gistId){
      const g=await gh('/gists/'+settings.gistId);const f=g.files&&g.files['calendar.json'];
      if(f){let c=f.content;if(f.truncated)c=await (await fetch(f.raw_url,{cache:'no-store'})).text();
        try{remote=JSON.parse(c).events||[]}catch(e){remote=[]}}
    }
    const merged=merge(events,remote);
    const changedLocal=JSON.stringify(merged)!==JSON.stringify(events);
    safetyAfterMerge(events,merged,'同步');events=merged;persist();
    const content=JSON.stringify({app:'my-calendar',version:2,updated:Date.now(),events:merged});
    if(settings.gistId){
      if(JSON.stringify(merge(remote,[]))!==JSON.stringify(merged)||!remote.length)
        await gh('/gists/'+settings.gistId,{method:'PATCH',body:JSON.stringify({files:{'calendar.json':{content}}})});
    }else{
      const g=await gh('/gists',{method:'POST',body:JSON.stringify({description:'我的日曆 同步資料',public:false,files:{'calendar.json':{content}}})});
      settings.gistId=g.id;if($('#ovSet').classList.contains('show'))$('#sGist').value=g.id;
      if(manual)toast('已建立 Gist。其他裝置貼上同一個 Gist ID 即可同步',3500);
    }
    settings.lastSync=Date.now();saveSettings();snapDaily();
    if(changedLocal&&view!=='ai'){const y=window.scrollY;render();window.scrollTo(0,y)}
    if(manual&&settings.gistId)toast('已同步');
  }catch(e){syncError=netErr(e.message);if(manual)toast(syncError,3500)}
  finally{syncing=false;renderSyncStatus();if(syncAgain){syncAgain=false;sync()}}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(selected<todayStr()&&view!=='month')selected=todayStr();if(view!=='ai'){const y=window.scrollY;render();window.scrollTo(0,y)}maybeBrief();checkUpdate();if(syncReady())sync();geoAutoCheck()}});

