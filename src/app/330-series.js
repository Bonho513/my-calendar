/* ---------- 重複事項及上課時間表 ----------
   系列記錄：{id:'sr-…', cfg:'sr', title, allDay, start, end, location, notes, color,
             freq:'d'|'wd'|'w'|'m', iv:1|2, days:[0-6], from, until, skipHol, tt, ex:[日期], rv, updatedAt}
   每一次：一般事項 {id:'sv-<系列>-<yyyymmdd>', sr, srv, …}，由 srReconcile() 按規則產生（今日起 SR_AHEAD 日）。
   - 產生的事項 updatedAt = 系列 rv，各裝置產生的版本完全相同，使用者改動（較新）一定勝出。
   - 「原樣」= 未完成、未單獨修改（srx）；只有原樣的會跟系列更新或刪除。
   - 單次刪除記入 ex，墓碑過期後亦不會重新產生；因假期暫停的墓碑有 srh，假期取消後會恢復。
   - 上課（tt）不計入完成進度及逾期，今日頁顯示「下一節」。 */
const SR_AHEAD=56;
let srViewTo='';
const srAll=()=>events.filter(e=>e.cfg==='sr'&&!e.deleted);
const srById=id=>events.find(e=>e.id===id&&e.cfg==='sr');
const srOf=e=>e&&e.sr?srById(e.sr):null;
const srOccId=(s,ds)=>'sv-'+s.id.slice(3)+'-'+ds.replace(/-/g,'');
const srPristine=e=>!e.done&&!e.srx;
const isTask=e=>!e.tt;
const SR_FIELDS=['title','allDay','start','end','location','notes','color','tt'];
const srFields=s=>{const o={};for(const k of SR_FIELDS)o[k]=k==='tt'?(s.tt?1:0):s[k]??(k==='allDay'?false:'');if(!o.tt)delete o.tt;return o};
const srMonday=d=>addDays(d,-((d.getDay()+6)%7));
function srMatch(s,ds,ignoreHol){
  if(!s.from||ds<s.from||(s.until&&ds>s.until))return false;
  if((s.ex||[]).includes(ds))return false;
  const d=parseYmd(ds),f=parseYmd(s.from),dow=d.getDay();
  let ok;
  if(s.freq==='d')ok=true;
  else if(s.freq==='wd')ok=dow>=1&&dow<=5;
  else if(s.freq==='m')ok=d.getDate()===f.getDate();
  else{
    const days=s.days&&s.days.length?s.days:[f.getDay()];ok=days.includes(dow);
    const iv=Math.max(1,+s.iv||1);
    if(ok&&iv>1)ok=Math.round((srMonday(d)-srMonday(f))/864e5/7)%iv===0;
  }
  if(ok&&!ignoreHol&&s.skipHol&&holOn(ds).length)ok=false;
  return ok;
}
/* 按系列整理 from..to 之間的每一次；回傳是否有改動 */
function srSync(s,from,to,map){
  map=map||new Map(events.map(e=>[e.id,e]));
  const f=s.from>from?s.from:from,end=s.until&&s.until<to?s.until:to,fields=srFields(s),now=Date.now();
  let ch=false;
  for(let d=parseYmd(f),ds=ymd(d);ds<=to;d=addDays(d,1),ds=ymd(d)){
    const id=srOccId(s,ds),ex=map.get(id),want=!s.deleted&&ds<=end&&srMatch(s,ds);
    if(want){
      if(!ex){const e={id,sr:s.id,srv:s.rv,date:ds,...fields,done:false,updatedAt:s.rv};events.push(e);map.set(id,e);ch=true}
      else if(ex.deleted&&(ex.srh||(ex.updatedAt||0)<s.rv)){Object.assign(ex,fields,{deleted:false,done:false,srv:s.rv,updatedAt:now});delete ex.srh;delete ex.srx;ch=true}
      else if(!ex.deleted&&srPristine(ex)&&ex.srv!==s.rv){Object.assign(ex,fields,{srv:s.rv,updatedAt:Math.max(s.rv,(ex.updatedAt||0)+1)});if(!fields.tt)delete ex.tt;ch=true}
    }else if(ex&&!ex.deleted&&srPristine(ex)){
      ex.deleted=true;ex.updatedAt=now;if(!s.deleted&&ds<=end&&srMatch(s,ds,true))ex.srh=1;ch=true;
    }
  }
  return ch;
}
/* 系列已刪除：清走今日起仍是原樣的每一次 */
function srClear(sid,from){
  let ch=false;const now=Date.now();
  for(const e of events)if(e.sr===sid&&!e.deleted&&e.date>=from&&srPristine(e)){e.deleted=true;e.updatedAt=now;ch=true}
  return ch;
}
let srKey='';
function srReconcile(){
  const t=todayStr(),hc=holCfg(),all=events.filter(e=>e.cfg==='sr');
  const to=[ymd(addDays(new Date(),SR_AHEAD)),srViewTo].sort().pop();
  const key=t+'|'+to+'|'+(hc?(hc.updatedAt||0)+':'+JSON.stringify(hc.list||[]).length:0)+'|'+all.map(s=>s.id+(s.deleted?'x':'')+s.rv+':'+(s.ex||[]).length).join(',');
  if(key===srKey)return false;
  srKey=key;
  const map=new Map(events.map(e=>[e.id,e]));let ch=false;
  for(const s of all)ch=(s.deleted?srClear(s.id,t):srSync(s,t,to,map))||ch;
  return ch;
}
/* 月曆或週曆看得較遠時，先產生到該日 */
function srEnsure(to){if(to>srViewTo&&events.some(e=>e.cfg==='sr'&&!e.deleted))srViewTo=to}

/* ---------- 建立、修改、刪除 ---------- */
function srCreate(fields,rule){
  const now=Date.now(),s={id:'sr-'+uid(),cfg:'sr',...srFields(fields),freq:rule.freq||'w',iv:rule.iv||1,days:rule.days||[],from:rule.from||todayStr(),until:rule.until||'',skipHol:!!rule.skipHol,ex:rule.ex||[],rv:now,updatedAt:now};
  if(fields.tt)s.tt=1;else delete s.tt;
  events.push(s);srKey='';
  srSync(s,todayStr(),ymd(addDays(new Date(),SR_AHEAD)));
  return s;
}
function srUpdate(s,changes,from){
  const now=Date.now();Object.assign(s,changes,{rv:now,updatedAt:now});if(!s.tt)delete s.tt;srKey='';
  srSync(s,from||todayStr(),ymd(addDays(new Date(),SR_AHEAD)));
}
/* 改「這次及之後」：之前的保持原樣（日期在今日之後就分拆成新系列） */
function srEditFrom(s,ds,changes){
  if(ds<=s.from||ds<=todayStr()){srUpdate(s,changes,todayStr());return s}
  const now=Date.now(),old=s.until;
  s.until=ymd(addDays(parseYmd(ds),-1));s.rv=now;s.updatedAt=now;srKey='';
  srSync(s,ds,ymd(addDays(new Date(),SR_AHEAD)));
  const rule={freq:s.freq,iv:s.iv,days:s.days,from:ds,until:old,skipHol:s.skipHol,...('freq' in changes?{freq:changes.freq}:{}),...('iv' in changes?{iv:changes.iv}:{}),...('days' in changes?{days:changes.days}:{}),...('until' in changes?{until:changes.until}:{}),...('skipHol' in changes?{skipHol:changes.skipHol}:{})};
  return srCreate({...srFields(s),...changes},{...rule,ex:(s.ex||[]).filter(x=>x>=ds)});
}
function srDeleteOne(e){
  const s=srOf(e),now=Date.now();
  if(s){s.ex=[...new Set([...(s.ex||[]),e.date])].sort();s.updatedAt=now;srKey=''}
  e.deleted=true;e.updatedAt=now;
}
function srDeleteFrom(s,ds){
  const now=Date.now();
  if(ds<=s.from)s.deleted=true;else s.until=ymd(addDays(parseYmd(ds),-1));
  s.rv=now;s.updatedAt=now;srKey='';
  srClear(s.id,ds);
}
/* 規則文字，例如「逢星期一、三」「每兩週星期五」「每月 5 號」 */
function srRuleText(s){
  if(!s)return '';
  const dn=d=>'日一二三四五六'[d],days=(s.days&&s.days.length?s.days:[parseYmd(s.from).getDay()]).slice().sort((a,b)=>((a+6)%7)-((b+6)%7));
  const base=s.freq==='d'?'每日':s.freq==='wd'?'逢星期一至五':s.freq==='m'?`每月 ${parseYmd(s.from).getDate()} 號`:`${(+s.iv||1)>1?'每兩週':'逢'}星期${days.map(dn).join('、')}`;
  return base+(s.until?`，至 ${mdShort(s.until)}`:'')+(s.skipHol?'，假期暫停':'');
}

/* ---------- 編輯器：重複設定 ---------- */
const SR_DAYS=[1,2,3,4,5,6,0];
$('#fDays').innerHTML=SR_DAYS.map(d=>`<button type="button" data-wd="${d}">${'日一二三四五六'[d]}</button>`).join('');
$('#fDays').onclick=e=>{const b=e.target.closest('[data-wd]');if(b)b.classList.toggle('on')};
function srEdPaint(){
  const v=$('#fRep').value;$('#repMore').hidden=!v;$('#fDays').hidden=!(v==='w'||v==='w2');
}
$('#fRep').onchange=()=>{
  if(($('#fRep').value==='w'||$('#fRep').value==='w2')&&!document.querySelector('#fDays .on')){const d=parseYmd($('#fDate').value||todayStr()).getDay();const b=document.querySelector(`#fDays [data-wd="${d}"]`);if(b)b.classList.add('on')}
  srEdPaint();
};
function srEdFill(ev){
  const s=srOf(ev);
  const v=!s?'':s.freq==='w'&&(+s.iv||1)>1?'w2':s.freq;
  $('#fRep').value=v;$('#fUntil').value=s?s.until||'':'';$('#fSkipHol').checked=s?!!s.skipHol:false;
  const days=s?(s.days&&s.days.length?s.days:[parseYmd(s.from).getDay()]):[];
  document.querySelectorAll('#fDays [data-wd]').forEach(b=>b.classList.toggle('on',days.includes(+b.dataset.wd)));
  $('#repInfo').textContent=s?srRuleText(s):'';$('#repInfo').hidden=!s;
  srEdPaint();
}
function srEdRule(date){
  const v=$('#fRep').value;if(!v)return null;
  let days=[...document.querySelectorAll('#fDays .on')].map(b=>+b.dataset.wd);
  if((v==='w'||v==='w2')&&!days.length)days=[parseYmd(date).getDay()];
  return{freq:v==='w2'?'w':v,iv:v==='w2'?2:1,days:v==='w'||v==='w2'?days:[],until:$('#fUntil').value||'',skipHol:$('#fSkipHol').checked};
}
/* 「只此一次」或「這次及之後」 */
function srAsk(kind){
  return new Promise(res=>{
    $('#srAskT').textContent=kind==='del'?'刪除重複事項':'修改重複事項';
    $('#srOne').textContent=kind==='del'?'只刪除這一次':'只改這一次';
    $('#srAfter').textContent=kind==='del'?'刪除這次及之後':'改這次及之後';
    const ov=$('#ovSrAsk'),done=v=>{ov.onclick=null;closeOv(ov);res(v)};
    ov.onclick=e=>{const b=e.target.closest('[data-sra]');if(b)done(b.dataset.sra||null);else if(e.target===ov||e.target.closest('[data-close]'))done(null)};
    openOv('#ovSrAsk');
  });
}

/* ---------- 今日頁：下一節 ---------- */
function ttNowNext(){
  const nm=nowMin();let cur=null,next=null;
  for(const e of eventsOn(todayStr())){if(!e.tt||e.allDay||!e.start)continue;const[s,en]=spanOf(e);if(s<=nm&&nm<en){if(!cur)cur=e}else if(s>nm&&!next)next=e}
  return{cur,next};
}
function ttLine(){
  const{cur,next}=ttNowNext(),loc=e=>e.location?`　${esc(e.location)}`:'';
  if(cur)return `<span class="nx tt now">上緊　<b>${esc(cur.title)}</b>${loc(cur)}　尚餘 ${durTxt(spanOf(cur)[1]-nowMin())}${next?`；下一節 ${next.start}`:''}</span>`;
  if(next)return `<span class="nx tt">下一節　<b>${esc(next.title)}</b>　${next.start}${loc(next)}（${durTxt(toMin(next.start)-nowMin())}後）</span>`;
  return '';
}

/* ---------- 上課時間表 ---------- */
const ttAll=()=>srAll().filter(s=>s.tt).sort((a,b)=>(((a.days[0]??0)+6)%7-((b.days[0]??0)+6)%7)||String(a.start).localeCompare(String(b.start)));
let ttEditing=null;
function ttSummary(){
  const n=ttAll().length;if(!n)return '每週固定課堂';
  const ws=ymd(srMonday(new Date())),we=ymd(addDays(srMonday(new Date()),6));
  const k=live().filter(e=>e.tt&&e.date>=ws&&e.date<=we).length;
  return `本週 ${k} 節`;
}
function renderTT(){
  const all=ttAll(),first=all[0];
  $('#ttFrom').value=first?first.from:todayStr();$('#ttUntil').value=first?first.until||'':'';
  let h='';
  for(const d of SR_DAYS){
    const ss=all.filter(s=>(s.days||[])[0]===d);if(!ss.length)continue;
    h+=`<div class="tt-day"><b>星期${'日一二三四五六'[d]}</b>${ss.map(s=>`<button class="tt-slot" data-ttedit="${s.id}"><span class="tm">${s.start}<small>${s.end||''}</small></span><span class="b"><span class="ti">${esc(s.title)}</span>${s.location?`<span class="meta">${esc(s.location)}</span>`:''}</span></button>`).join('')}</div>`;
  }
  $('#ttList').innerHTML=h||`<div class="sempty">未有課堂。按「新增一節」，輸入星期、時間及班別。</div>`;
  $('#ttForm').hidden=true;$('#ttAdd').hidden=false;
}
function openTT(){renderTT();openOv('#ovTT')}
function ttFormOpen(s,preset){
  ttEditing=s||null;const p=s||preset||{};
  const days=s?s.days:(preset&&preset.days)||[];
  $('#ttDays').innerHTML=SR_DAYS.map(d=>`<button type="button" data-wd="${d}" class="${days.includes(d)?'on':''}">${'日一二三四五六'[d]}</button>`).join('');
  $('#ttStart').value=p.start||'';$('#ttEnd').value=p.end||'';$('#ttTitle').value=p.title||'';$('#ttLoc').value=p.location||'';
  $('#ttDel').hidden=!s;$('#ttForm').hidden=false;$('#ttAdd').hidden=true;
  $('#ttFormT').textContent=s?'修改課堂':'新增課堂';
  setTimeout(()=>$('#ttForm').scrollIntoView({block:'nearest',behavior:'smooth'}),60);
}
$('#ttDays').onclick=e=>{const b=e.target.closest('[data-wd]');if(!b)return;if(ttEditing){$('#ttDays .on')?.classList.remove('on')}b.classList.toggle('on')};
function ttSave(){
  const title=$('#ttTitle').value.trim(),start=$('#ttStart').value,end=$('#ttEnd').value,days=[...document.querySelectorAll('#ttDays .on')].map(b=>+b.dataset.wd);
  if(!title){toast('請輸入班別或科目');$('#ttTitle').focus();return}
  if(!days.length){toast('請選擇星期');return}
  if(!start){toast('請輸入開始時間');return}
  const from=$('#ttFrom').value||todayStr(),until=$('#ttUntil').value||'';
  const fields={title,allDay:false,start,end:end||fromMin(Math.min(toMin(start)+45,1439)),location:$('#ttLoc').value.trim(),notes:'',color:COLORS[0],tt:1};
  if(ttEditing)srUpdate(ttEditing,{...fields,days:[days[0]]});
  else for(const d of days)srCreate(fields,{freq:'w',iv:1,days:[d],from,until,skipHol:true});
  persist();scheduleSync();
  const last=fields.end;renderTT();render();
  toast(ttEditing?'已修改':`已加入 ${days.length} 節`);
  if(!ttEditing)ttFormOpen(null,{days,start:last});
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-ttopen]')){openTT();return}
  const ed=e.target.closest('[data-ttedit]');if(ed){const s=srById(ed.dataset.ttedit);if(s)ttFormOpen(s);return}
});
$('#ttAdd').onclick=()=>ttFormOpen(null,{days:[]});
$('#ttCancel').onclick=()=>{$('#ttForm').hidden=true;$('#ttAdd').hidden=false};
$('#ttSave').onclick=ttSave;
$('#ttDel').onclick=()=>{if(!ttEditing)return;srDeleteFrom(ttEditing,todayStr());persist();scheduleSync();renderTT();render();toast('已刪除這一節（今日起）')};
$('#ttTerm').onclick=()=>{
  const from=$('#ttFrom').value||todayStr(),until=$('#ttUntil').value||'';
  if(until&&until<from){toast('學期結束日早過開始日');return}
  const all=ttAll();for(const s of all)if(s.from!==from||(s.until||'')!==until)srUpdate(s,{from,until},from<todayStr()?todayStr():from);
  persist();scheduleSync();render();toast(all.length?'已更新學期日期':'已儲存');
};
