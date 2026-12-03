/* ---------- 備忘錄（主密碼加密） ----------
   第 2 版採用「信封加密」：內容以隨機資料金鑰（DEK，AES-256-GCM）加密；DEK 再分別以
   ① 主密碼（PBKDF2-SHA256 310,000 次）② 救援碼 ③ 本機 Face ID（WebAuthn PRF）包裹。
   更改主密碼只需重新包裹 DEK，內容毋須重新加密。主密碼、救援碼、DEK 及明文永不儲存或上傳。
   cfg-vault（cfg:'vaultkey'）存 v、salt、iter、kid、wk（主密碼包裹）、rc（救援碼包裹）、chk 及提示；
   每項內容一個 cfg:'vault' 紀錄（只有 iv＋ct）。Face ID 包裹只存本機 IndexedDB。AI 及小工具都唔會讀取。
   第 1 版（內容直接以主密碼金鑰加密）於下次解鎖時自動升級，原有內容毋須重新加密。 */
const VT_ITER=310000,VT_IDLE=180000,VT_CHK='my-calendar-vault-ok';
let vtRaw=null,vtView='',vtRcShow='',vtClipAt=0;const vtRawOf=new WeakMap();
let vtKey=null,vtKid='',vtItems=new Map(),vtIdle=0,vtHidden=0,vtQ='',vtCur=null,vtType='acct',vtChg=false,vtBusy=false;
const vtHead=()=>events.find(e=>e.id==='cfg-vault'&&e.cfg==='vaultkey'&&!e.deleted);
const vtRecs=()=>events.filter(e=>e.cfg==='vault'&&!e.deleted);
const vtOk=()=>!!(window.crypto&&crypto.subtle&&window.TextEncoder);
function b64(buf){const a=new Uint8Array(buf);let s='';for(let i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s)}
function unb64(s){const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}
const vtImport=async raw=>{const k=await crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);vtRawOf.set(k,raw);return k};
async function vtDerive(pw,salt,iter){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
  return vtImport(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,256)));
}
async function vtEnc(key,obj){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(obj)));return {iv:b64(iv),ct:b64(ct)}}
async function vtDec(key,r){const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(r.iv)},key,unb64(r.ct));return JSON.parse(new TextDecoder().decode(pt))}
const vtWrap=(kek,raw)=>vtEnc(kek,b64(raw));
const vtUnwrap=async(kek,w)=>vtImport(unb64(await vtDec(kek,w)));
const vtRand=n=>crypto.getRandomValues(new Uint8Array(n));
/* 以主密碼開啟：回傳資料金鑰（DEK），密碼錯誤則回傳 null */
async function vtOpen(h,pw){
  const kek=await vtDerive(pw,unb64(h.salt),h.iter||VT_ITER);
  try{
    const dek=h.v===2?await vtUnwrap(kek,h.wk):kek;
    return (await vtDec(dek,h.chk))===VT_CHK?dek:null;
  }catch(e){return null}
}
async function vtRewrap(h,pw,dek,hint){
  const salt=vtRand(16),kek=await vtDerive(pw,salt,VT_ITER);
  Object.assign(h,{v:2,salt:b64(salt),iter:VT_ITER,wk:await vtWrap(kek,vtRawOf.get(dek)),updatedAt:Date.now()});
  if(hint!==undefined)h.hint=hint;
}
function vtSetKey(dek,kid){vtKey=dek;vtKid=kid;vtRaw=vtRawOf.get(dek)||null}
/* 救援碼：24 個字元（120 位元），Crockford Base32，以 4 個字元一組顯示 */
const RC_AL='0123456789ABCDEFGHJKMNPQRSTVWXYZ',RC_ITER=100000;
const rcGen=()=>[...vtRand(24)].map(x=>RC_AL[x%32]).join('').match(/.{4}/g).join('-');
const rcNorm=s=>String(s||'').toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9A-Z]/g,'');
async function vtMakeRc(h,dek){
  const code=rcGen(),salt=vtRand(16),kek=await vtDerive(rcNorm(code),salt,RC_ITER);
  h.rc={salt:b64(salt),iter:RC_ITER,...(await vtWrap(kek,vtRawOf.get(dek)))};h.updatedAt=Date.now();
  return code;
}
async function vtOpenRc(h,code){
  if(!h.rc||rcNorm(code).length!==24)return null;
  try{const dek=await vtUnwrap(await vtDerive(rcNorm(code),unb64(h.rc.salt),h.rc.iter||RC_ITER),h.rc);return (await vtDec(dek,h.chk))===VT_CHK?dek:null}catch(e){return null}
}
/* Face ID／Touch ID：WebAuthn PRF 延伸功能產生的金鑰只存在裝置的安全晶片，App 只保存以它包裹的 DEK（本機） */
const vtBioCan=()=>!!(window.PublicKeyCredential&&navigator.credentials&&window.isSecureContext);
const vtBioGet=()=>idbGet('kv','vtbio').catch(()=>null);
async function vtBioKey(prf){
  const base=await crypto.subtle.importKey('raw',prf,'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(0),info:new TextEncoder().encode('my-calendar vault bio v1')},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function vtPrf(id,salt){
  const a=await navigator.credentials.get({publicKey:{challenge:vtRand(32),rpId:location.hostname,allowCredentials:[{type:'public-key',id}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:salt}}}}});
  const r=a&&a.getClientExtensionResults().prf;
  if(!r||!r.results||!r.results.first)throw new Error('這部裝置不支援以 Face ID 解鎖（需要 iOS 18 或以上）');
  return r.results.first;
}
async function vtBioEnable(){
  const h=vtHead();if(!vtKey||!h||!vtRaw)return;
  const salt=vtRand(32);
  const c=await navigator.credentials.create({publicKey:{rp:{name:'我的日曆',id:location.hostname},user:{id:vtRand(16),name:'備忘錄',displayName:'我的日曆備忘錄'},challenge:vtRand(32),
    pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'},timeout:60000,extensions:{prf:{eval:{first:salt}}}}});
  const ext=c.getClientExtensionResults().prf;
  if(!ext||ext.enabled===false)throw new Error('這部裝置不支援以 Face ID 解鎖（需要 iOS 18 或以上）');
  const out=ext.results&&ext.results.first?ext.results.first:await vtPrf(c.rawId,salt);
  const w=await vtWrap(await vtBioKey(out),vtRaw);
  await idbPut('kv',{id:b64(c.rawId),salt:b64(salt),kid:h.kid,...w},'vtbio');
}
async function vtBioUnlock(){
  const h=vtHead(),b=await vtBioGet();
  if(!h||!b||b.kid!==h.kid)throw new Error('請先用主密碼解鎖');
  const dek=await vtUnwrap(await vtBioKey(await vtPrf(unb64(b.id),unb64(b.salt))),b);
  if((await vtDec(dek,h.chk))!==VT_CHK)throw new Error('Face ID 資料已失效，請用主密碼解鎖');
  return dek;
}
function vtTouch(){clearTimeout(vtIdle);if(vtKey)vtIdle=setTimeout(()=>vtLock(true),VT_IDLE)}
function vtClearForm(){['#viTitle','#viUser','#viPw','#viUrl','#viNote'].forEach(s=>{const el=$(s);if(el)el.value=''});$('#viPw').type='password';$('#viShow').textContent='顯示'}
function vtLock(auto){
  const was=!!vtKey;if(vtRaw)vtRaw=null;vtView='';vtRcShow='';vtKey=null;vtKid='';vtItems=new Map();vtCur=null;vtChg=false;clearTimeout(vtIdle);vtClearForm();
  const vi=$('#ovVi');if(vi.classList.contains('show'))closeOv(vi);
  if($('#ovVault').classList.contains('show'))renderVault();
  if(view==='todo'){const y=window.scrollY;render();window.scrollTo(0,y)}
  if(auto&&was)toast('備忘錄已自動鎖上');
}
async function vtDecryptAll(){
  const m=new Map();
  for(const r of vtRecs()){
    if(r.kid!==vtKid||!r.ct){m.set(r.id,{r,d:null});continue}
    try{m.set(r.id,{r,d:await vtDec(vtKey,r)})}catch(e){m.set(r.id,{r,d:null})}
  }
  vtItems=m;
}
const ICON_FACE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 16a4 4 0 0 0 5 0"/></svg>';
const VT_COLS=['#4FE3FF','#A98BFF','#3FE0A5','#FFC94D','#FF6F9C','#FF9E5E','#8FB4FF'];
const vtCol=t=>{let h=0;for(const c of String(t||''))h=(h*31+c.codePointAt(0))>>>0;return VT_COLS[h%VT_COLS.length]};
function vtIcBox(){return `<div class="vt-ic">${ICON_LOCK}</div>`}
function vtRow(id,x){
  if(!x.d)return `<div class="vt-row bad" data-vtbad="${id}" role="button" tabindex="0"><span class="ic">${ICON_LOCK}</span><span class="tx"><b>無法解鎖的項目</b><span>以舊主密碼加密，點選可刪除</span></span></div>`;
  const d=x.d,isN=d.type==='note',sub=isN?(d.note||'').split('\n')[0]:(d.user||d.url||'');
  return `<div class="vt-row" data-vtitem="${id}" role="button" tabindex="0"><span class="ic" style="--c:${cv(vtCol(d.title))}">${isN?ICON_NOTE:esc([...(d.title||'？')][0].toUpperCase())}</span><span class="tx"><b>${esc(d.title||'未命名')}</b><span>${esc(sub)||'&nbsp;'}</span></span>${!isN&&d.pw?`<button class="vt-cp" data-vtcp="${id}">${ICON_COPY}複製密碼</button>`:''}</div>`;
}
function vtListHTML(){
  const q=vtQ.trim().toLowerCase();
  const all=[...vtItems.entries()].filter(([,x])=>!q||!x.d||[x.d.title,x.d.user,x.d.url,x.d.note].join(' ').toLowerCase().includes(q))
    .sort((a,b)=>(a[1].d?0:1)-(b[1].d?0:1)||String(a[1].d&&a[1].d.title||'').localeCompare(String(b[1].d&&b[1].d.title||''),'zh-Hant'));
  if(!vtItems.size)return `<div class="vt-empty">未有內容。可以加入帳戶密碼，或者用「安全備忘」記下會員號碼、Wi-Fi 密碼等資料。</div>`;
  if(!all.length)return `<div class="vt-empty">找不到相關內容。</div>`;
  return all.map(([id,x])=>vtRow(id,x)).join('');
}
function vtField(id,label,type,extra){return `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type||'password'}" ${extra||''}></div>`}
function renderVault(){
  const b=$('#vtBody'),h=vtHead();
  if(!vtOk()){b.innerHTML=`<div class="vt-lock">${vtIcBox()}<h4>此瀏覽器不支援加密</h4><p>請用 Safari 開啟網頁版或主畫面上的 App。</p></div>`;return}
  if(vtKey&&(!h||h.kid!==vtKid)){vtKey=null;vtKid='';vtRaw=null;vtItems=new Map();clearTimeout(vtIdle)}
  if(!h){
    b.innerHTML=`<div class="vt-lock">${vtIcBox()}<h4>建立主密碼</h4><p>備忘錄的內容會先在手機上加密，才儲存及同步到雲端。只有輸入主密碼才可以讀取。</p>
      ${vtField('vtNew','主密碼（最少 6 個字元）','password','autocomplete="new-password"')}
      ${vtField('vtNew2','再輸入一次','password','autocomplete="new-password"')}
      ${vtField('vtHint','提示（可留空，切勿填寫密碼本身）','text','autocomplete="off"')}
      <label class="vt-warn"><input type="checkbox" id="vtAgree"><span>我明白主密碼不會儲存在任何地方。建立後會產生一組「救援碼」，忘記主密碼時只可以用救援碼重設。</span></label>
      <div class="vt-err" id="vtErr"></div><button class="btn primary" style="width:100%" id="vtCreate">建立並解鎖</button></div>`;
    return;
  }
  if(!vtKey&&vtView==='rec'){
    b.innerHTML=`<div class="vt-lock">${vtIcBox()}<h4>用救援碼重設主密碼</h4><p>輸入建立備忘錄時保存的 24 位救援碼，然後設定新的主密碼。內容會保留。</p>
      ${vtField('vtRcIn','救援碼','text','autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"')}
      ${vtField('vtNew','新主密碼（最少 6 個字元）','password','autocomplete="new-password"')}
      ${vtField('vtNew2','再輸入一次','password','autocomplete="new-password"')}
      <div class="vt-err" id="vtErr"></div><div class="actions" style="width:100%"><button class="btn ghost" data-vtview="">取消</button><button class="btn primary" id="vtRecGo">重設並解鎖</button></div></div>`;
    return;
  }
  if(!vtKey){
    const n=vtRecs().length;
    b.innerHTML=`<div class="vt-lock">${vtIcBox()}<h4>已鎖上</h4><p>${n?`共 ${n} 項已加密的內容。`:'請輸入主密碼。'}${h.hint?`<br>提示：${esc(h.hint)}`:''}</p>
      <div id="vtBioSlot"></div>
      ${vtField('vtPw','主密碼','password','autocomplete="current-password" enterkeyhint="go"')}
      <div class="vt-err" id="vtErr"></div><button class="btn primary" style="width:100%" id="vtUnlock">解鎖</button>
      ${h.rc?'<button class="vt-link" data-vtview="rec">忘記主密碼？用救援碼重設</button>':''}</div>`;
    vtBioGet().then(x=>{const sl=$('#vtBioSlot');if(sl&&x&&x.kid===h.kid&&!vtKey)sl.innerHTML=`<button class="btn ghost vt-bio" style="width:100%;margin-bottom:14px" id="vtBioGo">${ICON_FACE}用 Face ID 解鎖</button>`});
    return;
  }
  if(vtRcShow){
    b.innerHTML=`<div class="vt-lock">${vtIcBox()}<h4>你的救援碼</h4><p>忘記主密碼時，只可以用這組救援碼重設。請抄寫在紙上，或儲存在 iPhone「密碼」App 的備註，切勿傳給他人。這組救援碼只會顯示一次。</p>
      <div class="vt-rc" id="vtRcCode">${esc(vtRcShow)}</div>
      <div class="actions" style="width:100%"><button class="btn ghost" data-vtrccp>複製</button><button class="btn primary" data-vtrcok>已妥善保存</button></div></div>`;
    return;
  }
  if(vtChg){
    b.innerHTML=`<div class="vt-lock">${vtIcBox()}<h4>更改主密碼</h4><p>內容毋須重新加密。其他裝置之後要用新主密碼解鎖，Face ID 及救援碼繼續有效。</p>
      ${vtField('vtOld','目前的主密碼','password','autocomplete="current-password"')}
      ${vtField('vtNew','新主密碼（最少 6 個字元）','password','autocomplete="new-password"')}
      ${vtField('vtNew2','再輸入一次','password','autocomplete="new-password"')}
      <div class="field"><label for="vtHint">提示（可留空）</label><input id="vtHint" autocomplete="off" value="${esc(h.hint||'')}"></div>
      <div class="vt-err" id="vtErr"></div><div class="actions" style="width:100%"><button class="btn ghost" data-vtchgx>取消</button><button class="btn primary" id="vtChgGo">確定更改</button></div></div>`;
    return;
  }
  if(vtView==='sec'){
    b.innerHTML=`<button class="bk-back" data-vtview="">‹ 備忘錄</button><div class="vt-sec">
      <div class="vt-opt"><div><b>Face ID 解鎖</b><span id="vtBioSt">只在這部裝置使用，主密碼仍然有效。</span></div><button class="btn ghost" id="vtBioBtn" ${vtBioCan()?'':'disabled'}>開啟</button></div>
      <div class="vt-opt"><div><b>救援碼</b><span>${h.rc?'已建立。如果遺失了，可以重新產生，舊的救援碼會即時失效。':'未建立。忘記主密碼時，只可以用救援碼重設。'}</span></div><button class="btn ${h.rc?'ghost':'primary'}" data-vtrcnew>${h.rc?'重新產生':'建立'}</button></div>
      <div class="vt-opt"><div><b>主密碼</b><span>更改後，其他裝置要用新主密碼解鎖。</span></div><button class="btn ghost" data-vtchg>更改</button></div>
      <div class="vt-opt"><div><b>加密備份</b><span>下載已加密的內容。需要主密碼或救援碼才可以讀取，可經「設定 → 匯入」還原。</span></div><button class="btn ghost" data-vtexp>下載</button></div>
    </div>`;
    vtBioGet().then(x=>{const on=x&&x.kid===h.kid,bt=$('#vtBioBtn'),st=$('#vtBioSt');if(!bt)return;bt.textContent=on?'關閉':'開啟';bt.dataset.on=on?1:'';if(on)st.textContent='已開啟。只在這部裝置使用，主密碼仍然有效。';else if(!vtBioCan())st.textContent='這個瀏覽器不支援。'});
    return;
  }
  b.innerHTML=`<div class="vt-bar"><span class="st"><i></i>已解鎖</span><span>閒置 3 分鐘會自動鎖上</span><button data-vtlock>鎖上</button></div>
    ${h.rc?'':'<button class="vt-nudge" data-vtrcnew><b>建立救援碼</b><span>忘記主密碼時，用救援碼可以重設，內容不會遺失。</span></button>'}
    <div class="vt-top"><input id="vtQ" type="search" placeholder="搜尋" autocomplete="off" value="${esc(vtQ)}"><button class="btn primary" data-vtnew="acct">＋ 密碼</button><button class="btn ghost" data-vtnew="note">＋ 備忘</button></div>
    <div class="vt-list" id="vtList">${vtListHTML()}</div>
    <div class="vt-foot"><button data-vtview="sec">安全設定</button></div>`;
}
function vtErr(m){const e=$('#vtErr');if(e)e.textContent=m||''}
function vtBtn(id,busy,label){const b=$(id);if(b){b.disabled=busy;b.textContent=label}}
async function vtCreate(){
  if(vtBusy)return;
  const p1=$('#vtNew').value,p2=$('#vtNew2').value,hint=$('#vtHint').value.trim();
  if(p1.length<6)return vtErr('主密碼最少 6 個字元');
  if(p1!==p2)return vtErr('兩次輸入的主密碼不相同');
  if(hint&&hint===p1)return vtErr('提示不可以與主密碼相同');
  if(!$('#vtAgree').checked)return vtErr('請先剔選確認');
  vtBusy=true;vtBtn('#vtCreate',true,'處理中…');
  try{
    if(syncReady()){try{await sync()}catch(e){}}
    if(vtHead()){vtBusy=false;renderVault();toast('雲端已有備忘錄，請輸入原有的主密碼');return}
    const dek=await vtImport(vtRand(32)),kid=uid().slice(-8);
    const h={id:'cfg-vault',cfg:'vaultkey',v:2,kid,chk:await vtEnc(dek,VT_CHK),hint};
    await vtRewrap(h,p1,dek);const code=await vtMakeRc(h,dek);
    events.push(h);persist();scheduleSync();
    vtSetKey(dek,kid);vtItems=new Map();vtRcShow=code;vtTouch();renderVault();lfRerender();toast('已建立備忘錄');
  }catch(e){vtErr('未能建立：'+(e.message||e))}
  vtBusy=false;vtBtn('#vtCreate',false,'建立並解鎖');
}
async function vtUnlock(){
  if(vtBusy)return;
  const h=vtHead(),pw=$('#vtPw').value;if(!h)return renderVault();
  if(!pw)return vtErr('請輸入主密碼');
  vtBusy=true;vtBtn('#vtUnlock',true,'解鎖中…');
  try{
    const dek=await vtOpen(h,pw);
    if(!dek){vtBusy=false;vtBtn('#vtUnlock',false,'解鎖');vtErr('主密碼不正確');$('#vtPw').select();return}
    if(h.v!==2){await vtRewrap(h,pw,dek);persist();scheduleSync()}
    vtSetKey(dek,h.kid);await vtDecryptAll();vtTouch();vtBusy=false;renderVault();
  }catch(e){vtBusy=false;vtBtn('#vtUnlock',false,'解鎖');vtErr('未能解鎖：'+(e.message||e))}
}
async function vtBioGo(){
  if(vtBusy)return;vtBusy=true;
  try{const h=vtHead(),dek=await vtBioUnlock();vtSetKey(dek,h.kid);await vtDecryptAll();vtTouch();renderVault()}
  catch(e){if(e&&e.name!=='NotAllowedError')vtErr(e.message||String(e))}
  vtBusy=false;
}
async function vtChange(){
  if(vtBusy)return;
  const h=vtHead(),old=$('#vtOld').value,p1=$('#vtNew').value,p2=$('#vtNew2').value,hint=$('#vtHint').value.trim();
  if(p1.length<6)return vtErr('新主密碼最少 6 個字元');
  if(p1!==p2)return vtErr('兩次輸入的新主密碼不相同');
  if(hint&&hint===p1)return vtErr('提示不可以與主密碼相同');
  vtBusy=true;vtBtn('#vtChgGo',true,'處理中…');
  try{
    const dek=await vtOpen(h,old);
    if(!dek){vtBusy=false;vtBtn('#vtChgGo',false,'確定更改');return vtErr('目前的主密碼不正確')}
    await vtRewrap(h,p1,dek,hint);persist();scheduleSync();
    vtSetKey(dek,h.kid);vtChg=false;vtView='';vtBusy=false;vtTouch();renderVault();toast('已更改主密碼');
  }catch(e){vtBusy=false;vtBtn('#vtChgGo',false,'確定更改');vtErr('未能更改：'+(e.message||e))}
}
async function vtRecover(){
  if(vtBusy)return;
  const h=vtHead(),code=$('#vtRcIn').value,p1=$('#vtNew').value,p2=$('#vtNew2').value;
  if(rcNorm(code).length!==24)return vtErr('救援碼應有 24 個字元');
  if(p1.length<6)return vtErr('新主密碼最少 6 個字元');
  if(p1!==p2)return vtErr('兩次輸入的新主密碼不相同');
  vtBusy=true;vtBtn('#vtRecGo',true,'處理中…');
  try{
    const dek=await vtOpenRc(h,code);
    if(!dek){vtBusy=false;vtBtn('#vtRecGo',false,'重設並解鎖');return vtErr('救援碼不正確')}
    await vtRewrap(h,p1,dek,'');persist();scheduleSync();
    vtSetKey(dek,h.kid);vtView='';await vtDecryptAll();vtBusy=false;vtTouch();renderVault();toast('已重設主密碼');
  }catch(e){vtBusy=false;vtBtn('#vtRecGo',false,'重設並解鎖');vtErr('未能重設：'+(e.message||e))}
}
async function vtRcNew(){
  const h=vtHead();if(!vtKey||!h)return;
  if(h.rc&&!confirm('重新產生救援碼？舊的救援碼會即時失效。'))return;
  try{vtRcShow=await vtMakeRc(h,vtKey);persist();scheduleSync();renderVault()}catch(e){toast('未能產生：'+(e.message||e))}
}
async function vtBioToggle(){
  const bt=$('#vtBioBtn');if(!bt)return;
  if(bt.dataset.on){await idbDel('kv','vtbio').catch(()=>{});toast('已關閉 Face ID 解鎖');renderVault();return}
  bt.disabled=true;
  try{await vtBioEnable();toast('已開啟 Face ID 解鎖')}
  catch(e){if(!e||e.name!=='NotAllowedError')toast(e.message||String(e),4500)}
  renderVault();
}
function vtExport(){
  const h=vtHead();if(!h)return;
  download(`vault-backup-${todayStr()}.json`,JSON.stringify({app:'my-calendar',kind:'vault',events:[h,...vtRecs()]},null,1),'application/json');
  toast('已下載加密備份');
}
function vtClipClear(){
  if(!vtClipAt||!navigator.clipboard)return;
  navigator.clipboard.writeText('').then(()=>{vtClipAt=0}).catch(()=>{});
}
/* iPhone 只容許在用戶操作時改寫剪貼簿：30 秒後的第一次觸碰會清除（10 分鐘後不再處理，以免清走其他內容） */
document.addEventListener('pointerdown',()=>{if(vtClipAt&&Date.now()-vtClipAt>30000){if(Date.now()-vtClipAt<600000)vtClipClear();else vtClipAt=0}},true);
function vtGen(n=16){const cs='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_';const a=crypto.getRandomValues(new Uint32Array(n));let s='';for(const x of a)s+=cs[x%cs.length];return s}
async function vtCopy(v){
  vtTouch();if(!v){toast('沒有內容可以複製');return}
  try{await navigator.clipboard.writeText(v);vtClipAt=Date.now();setTimeout(vtClipClear,30500);toast('已複製，30 秒後清除剪貼簿')}
  catch(e){const t=document.createElement('textarea');t.value=v;t.setAttribute('readonly','');t.style.cssText='position:fixed;opacity:0;top:0';document.body.appendChild(t);t.select();try{document.execCommand('copy');toast('已複製')}catch(_){toast('未能複製')}t.remove()}
}
function vtSetType(k){vtType=k;$('#ovVi').classList.toggle('note',k==='note');document.querySelectorAll('#viKind button').forEach(b=>b.classList.toggle('on',b.dataset.k===k));$('#viNoteL').textContent=k==='note'?'內容':'備註'}
function openVi(id,type){
  if(!vtKey)return;vtTouch();
  const x=id?vtItems.get(id):null,d=x&&x.d||{};vtCur=x?id:null;
  vtClearForm();vtSetType(d.type||type||'acct');
  $('#viHead').textContent=vtCur?(vtType==='note'?'安全備忘':'帳戶密碼'):(vtType==='note'?'新增安全備忘':'新增密碼');
  $('#viTitle').value=d.title||'';$('#viUser').value=d.user||'';$('#viPw').value=d.pw||'';$('#viUrl').value=d.url||'';$('#viNote').value=d.note||'';
  $('#viDel').style.display=vtCur?'':'none';
  openOv('#ovVi');
}
async function saveVi(){
  if(!vtKey){toast('備忘錄已鎖上');return}
  const title=$('#viTitle').value.trim();if(!title){toast('請輸入名稱');$('#viTitle').focus();return}
  const d={type:vtType,title,note:$('#viNote').value,updated:Date.now()};
  if(vtType==='acct'){d.user=$('#viUser').value.trim();d.pw=$('#viPw').value;d.url=$('#viUrl').value.trim()}
  const now=Date.now(),enc=await vtEnc(vtKey,d);let r=vtCur&&events.find(e=>e.id===vtCur);
  if(!r){r={id:'vt-'+uid().slice(-10),cfg:'vault'};events.push(r)}
  Object.assign(r,enc,{kid:vtKid,updatedAt:now});delete r.deleted;
  vtItems.set(r.id,{r,d});persist();scheduleSync();vtClearForm();closeOv($('#ovVi'));vtTouch();renderVault();lfRerender();toast('已加密儲存');
}
function vtDelete(id){
  const r=events.find(e=>e.id===id);if(!r)return;
  for(const k of Object.keys(r))if(!['id','cfg'].includes(k))delete r[k];r.deleted=true;r.updatedAt=Date.now();
  vtItems.delete(id);persist();scheduleSync();
}
function openVault(){vtChg=false;renderVault();openOv('#ovVault')}
$('#viSave').onclick=()=>{saveVi().catch(e=>toast('未能儲存：'+(e.message||e)))};
$('#viDel').onclick=()=>{if(!vtCur||!confirm('刪除這個項目？刪除後無法復原。'))return;vtDelete(vtCur);vtClearForm();closeOv($('#ovVi'));renderVault();lfRerender();toast('已刪除')};
$('#viShow').onclick=()=>{const p=$('#viPw'),s=p.type==='password';p.type=s?'text':'password';$('#viShow').textContent=s?'隱藏':'顯示';vtTouch()};
$('#viGen').onclick=()=>{const p=$('#viPw');if(p.value&&!confirm('以新產生的密碼取代目前的密碼？'))return;p.value=vtGen();p.type='text';$('#viShow').textContent='隱藏';vtTouch();toast('已產生 16 位隨機密碼')};
$('#viKind').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b)vtSetType(b.dataset.k)});
$('#ovVi').addEventListener('click',e=>{if(e.target===$('#ovVi')||e.target.closest('[data-close]'))setTimeout(vtClearForm,250)});
['#ovVault','#ovVi'].forEach(s=>{$(s).addEventListener('input',vtTouch);$(s).addEventListener('pointerdown',vtTouch)});
$('#vtBody').addEventListener('input',e=>{if(e.target.id==='vtQ'){vtQ=e.target.value;$('#vtList').innerHTML=vtListHTML()}});
$('#vtBody').addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing)return;
  if(e.target.id==='vtPw'){e.preventDefault();vtUnlock()}
  else if(e.target.id==='vtNew2'&&$('#vtCreate')){e.preventDefault();vtCreate()}
  else if(e.target.id==='vtNew2'&&$('#vtRecGo')){e.preventDefault();vtRecover()}
});
document.addEventListener('visibilitychange',()=>{
  if(!vtKey)return;
  if(document.visibilityState==='hidden')vtHidden=Date.now();
  else if(vtHidden&&Date.now()-vtHidden>30000)vtLock(true);
});

document.addEventListener('click',e=>{
  const t=e.target;
  if(t.closest('[data-lfopen]')){openLife();return}
  if(t.closest('[data-vtopen]')){openVault();return}
  const lt=t.closest('[data-lftab]');if(lt){lfTab=lt.dataset.lftab;renderLife();return}
  if(t.closest('[data-lfnew]')){openGoal();return}
  const ex=t.closest('[data-lfex]');if(ex){openGoal(null,ex.dataset.lfex);return}
  const lg=t.closest('[data-lfgoal]');if(lg){openGoal(lg.dataset.lfgoal);return}
  if(t.closest('[data-lfachnew]')){openAch();return}
  const la=t.closest('[data-lfach]');if(la){openAch(la.dataset.lfach);return}
  const ga=t.closest('[data-glarea]');if(ga){lfArea=+ga.dataset.glarea;lfAreaBtns('#glArea',lfArea);return}
  const aa=t.closest('[data-acarea]');if(aa){acArea=+aa.dataset.acarea;lfAreaBtns('#acArea',acArea);return}
  const gh=t.closest('[data-glhz]');if(gh){lfHz=gh.dataset.glhz;document.querySelectorAll('#glHz button').forEach(b=>b.classList.toggle('on',b.dataset.glhz===lfHz));return}
  const gs=t.closest('[data-glstep]');if(gs){const x=lfSteps[+gs.dataset.glstep];if(x){x.done=gs.checked;x.doneAt=x.done?Date.now():0;glRenderSteps()}return}
  const gd=t.closest('[data-gldel]');if(gd){lfSteps.splice(+gd.dataset.gldel,1);glRenderSteps();return}
  if(t.closest('#vtCreate')){vtCreate();return}
  if(t.closest('#vtRecGo')){vtRecover();return}
  if(t.closest('#vtBioGo')){vtBioGo();return}
  if(t.closest('#vtBioBtn')){vtBioToggle();return}
  const vv=t.closest('[data-vtview]');if(vv){vtView=vv.dataset.vtview;vtChg=false;renderVault();return}
  if(t.closest('[data-vtrcnew]')){vtRcNew();return}
  if(t.closest('[data-vtrcok]')){vtRcShow='';renderVault();return}
  if(t.closest('[data-vtrccp]')){vtCopy(vtRcShow);return}
  if(t.closest('[data-vtexp]')){vtExport();return}
  if(t.closest('#vtUnlock')){vtUnlock();return}
  if(t.closest('#vtChgGo')){vtChange();return}
  if(t.closest('[data-vtlock]')){vtLock(false);return}
  if(t.closest('[data-vtchg]')){vtChg=true;renderVault();return}
  if(t.closest('[data-vtchgx]')){vtChg=false;vtView='sec';renderVault();return}
  const vn=t.closest('[data-vtnew]');if(vn){openVi(null,vn.dataset.vtnew);return}
  const vc=t.closest('[data-vtcp]');if(vc){const x=vtItems.get(vc.dataset.vtcp);vtCopy(x&&x.d&&x.d.pw);return}
  const vb=t.closest('[data-vtbad]');if(vb){if(confirm('這個項目以舊主密碼加密，無法讀取。要刪除嗎？')){vtDelete(vb.dataset.vtbad);renderVault();lfRerender()}return}
  const vi=t.closest('[data-vtitem]');if(vi){openVi(vi.dataset.vtitem);return}
  const vp=t.closest('[data-vicp]');if(vp){vtCopy($('#'+vp.dataset.vicp).value);return}
});

