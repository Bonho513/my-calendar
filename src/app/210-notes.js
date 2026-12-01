/* ---------- 記事及優惠券 ---------- */
const NT_COPY='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
const NT_PIN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1 6 4 3v2H6v-2l4-3z"/><path d="M12 15v6"/></svg>';
let ntEditing=null,ntKind='coupon',ntDelArmed=false,ntFilt='all';
const ntAll=()=>events.filter(e=>e.cfg==='note'&&!e.deleted);
const ntById=id=>events.find(e=>e.id===id&&e.cfg==='note'&&!e.deleted);
const ntByExp=(a,b)=>(a.exp||'9999').localeCompare(b.exp||'9999');
function ntDays(n){return n.exp?Math.round((parseYmd(n.exp)-parseYmd(todayStr()))/864e5):null}
function ntBadge(n){
  if(n.used)return '<em class="ntb used">已使用</em>';const d=ntDays(n);if(d===null)return '';
  if(d<0)return '<em class="ntb late">已過期</em>';if(d===0)return '<em class="ntb hot">今日到期</em>';if(d===1)return '<em class="ntb hot">明天到期</em>';
  return `<em class="ntb ${d<=3?'hot':d<=7?'warm':''}">尚餘 ${d} 天</em>`;
}
const ntEvTitle=n=>`優惠券到期：${n.title||n.value}`;
const ntEvNotes=n=>[n.value,n.code?'優惠碼 '+n.code:'',n.body,'（來自記事）'].filter(Boolean).join('\n');
function ntCtx(){return ntAll().filter(n=>!(n.kind==='coupon'&&n.used)).slice(0,40).map(n=>({id:n.id,kind:n.kind,title:n.title,value:n.value||undefined,code:n.code||undefined,exp:n.exp||undefined,body:n.body?n.body.slice(0,80):undefined}))}
function ntMake(a,now=Date.now()){
  const kind=a.kind==='note'?'note':'coupon',title=String(a.title||'').trim().slice(0,60),body=String(a.body||'').trim().slice(0,1000);
  const value=kind==='coupon'?String(a.value||'').trim().slice(0,40):'',code=kind==='coupon'?String(a.code||'').trim().slice(0,40):'',exp=kind==='coupon'&&okDate(a.exp)?a.exp:'';
  if(!title&&!body&&!value)return null;
  return {id:'nt-'+uid().slice(-9),cfg:'note',kind,title,value,code,exp,body,pin:false,cal:!!exp,used:false,usedAt:0,created:now,updatedAt:now};
}
function ntReconcile(){
  let ch=false;const now=Date.now(),nts=new Map(events.filter(e=>e.cfg==='note').map(e=>[e.id,e]));
  for(const ev of events){
    if(!ev.nt||ev.cfg)continue;const n=nts.get(ev.nt);
    if(ev.deleted){if(n&&!n.deleted&&n.cal&&n.exp===ev.date&&(ev.updatedAt||0)>(n.updatedAt||0)){n.cal=false;n.updatedAt=now;ch=true}continue}
    if(!(n&&!n.deleted&&n.kind==='coupon'&&n.cal&&n.exp)){ev.deleted=true;ev.updatedAt=now;ch=true;continue}
    const t=ntEvTitle(n),nb=ntEvNotes(n);
    if(!!ev.done!==!!n.used||ev.date!==n.exp||ev.title!==t||ev.notes!==nb){
      if((ev.updatedAt||0)>(n.updatedAt||0)){n.used=!!ev.done;n.usedAt=ev.done?(n.usedAt||now):0;if(okDate(ev.date))n.exp=ev.date;n.updatedAt=now}
      else{ev.done=!!n.used;ev.date=n.exp;ev.title=t;ev.notes=nb;ev.updatedAt=now}
      ch=true;
    }
  }
  const linked=new Set(events.filter(e=>e.nt&&!e.deleted&&!e.cfg).map(e=>e.nt));
  for(const n of nts.values()){
    if(n.deleted||n.kind!=='coupon'||!n.cal||!n.exp||linked.has(n.id))continue;
    const data={title:ntEvTitle(n),date:n.exp,allDay:true,start:'',end:'',location:'',notes:ntEvNotes(n),color:COLORS[2],done:!!n.used,nt:n.id,deleted:false,updatedAt:now};
    const old=events.find(e=>e.id==='ev-'+n.id);
    if(old)Object.assign(old,data);else events.push({id:'ev-'+n.id,...data});
    ch=true;
  }
  return ch;
}
function ntCard(n){
  if(n.kind==='coupon'){
    const d=ntDays(n),ex=!n.used&&d!==null&&d<0,v=n.value||'優惠';
    const acts=(n.code?`<button class="code" data-ntcopy="${n.id}" aria-label="複製優惠碼 ${esc(n.code)}">${esc(n.code)}${NT_COPY}</button>`:'')+(!n.used&&!ex?`<button data-ntuse="${n.id}">已使用</button>`:'');
    return `<div class="ntc ${n.used?'used':''} ${ex?'expired':''}" data-ntitem="${n.id}"><div class="ntc-v"><b class="${v.length>5?'sm':''}">${esc(v)}</b></div><div class="ntc-b"><div class="ntc-t">${esc(n.title||'優惠券')}</div>${n.body?`<div class="ntc-d">${esc(n.body)}</div>`:''}<div class="ntc-m">${ntBadge(n)}<span>${n.exp?'有效至 '+mdShort(n.exp):'沒有到期日'}</span></div>${acts?`<div class="ntc-acts">${acts}</div>`:''}</div></div>`;
  }
  return `<div class="ntn" data-ntitem="${n.id}"><div class="ntn-t">${n.pin?NT_PIN:''}${esc(n.title||'記事')}</div>${n.body?`<div class="ntn-d">${esc(n.body)}</div>`:''}<div class="ntn-m">更新於 ${mdShort(ymd(new Date(n.updatedAt>1e6?n.updatedAt:Date.now())))}</div></div>`;
}
function noteCard(){
  const all=ntAll(),cps=all.filter(n=>n.kind==='coupon'&&!n.used&&!(ntDays(n)<0)),soon=cps.filter(n=>n.exp&&ntDays(n)<=7).sort(ntByExp),pins=all.filter(n=>n.kind==='note'&&n.pin);
  const quick='<div class="nt-quick"><button data-ntnew="coupon">＋ 優惠券</button><button data-ntnew="note">＋ 記事</button></div>';
  const head=`<div class="sh"><b>記事</b>${all.length?`<span class="cnt">${all.length}</span>`:''}${cps.length?`<span class="sd">優惠券 ${cps.length} 張未使用</span>`:''}${all.length?'<button class="r" data-ntopen>全部</button>':''}</div>`;
  if(!all.length)return `<section class="glass sect ntcard">${head}<div class="sempty">記下優惠券、會員號碼或任何想保存的資料。優惠券的到期日會顯示在今日頁及日曆。</div>${quick}</section>`;
  const show=[...soon.slice(0,3),...pins.slice(0,2)];
  let h=`<section class="glass sect ntcard">${head}`;
  if(show.length)h+=`<div class="nt-items">${show.map(ntCard).join('')}</div>`;
  else{const nx=cps.filter(n=>n.exp).sort(ntByExp)[0];h+=`<div class="nt-line">${cps.length?`共 ${cps.length} 張優惠券未使用${nx?`，最近一張於 ${mdShort(nx.exp)} 到期`:''}。`:`共 ${all.length} 項記事。`}</div>`}
  return h+quick+'</section>';
}
function ntBriefLine(a=0,b=3){
  const s=ntAll().filter(n=>n.kind==='coupon'&&!n.used&&n.exp).map(n=>[n,ntDays(n)]).filter(([,d])=>d>=a&&d<=b).sort((a,b)=>a[1]-b[1]);
  if(!s.length)return '';
  return `<button class="ntbrief" data-ntopen><b>優惠券</b>${s.slice(0,3).map(([n,d])=>`「${esc(n.title||n.value)}」${d===0?'今日':d===1?'明天':d+' 天後'}到期`).join('，')}${s.length>3?`，另有 ${s.length-3} 張`:''}</button>`;
}
const ntRerender=()=>{const y=window.scrollY;render();window.scrollTo(0,y);if($('#ovNotes').classList.contains('show'))renderNotes();if($('#ovEdit').classList.contains('show'))ntEdBox()};
function openNotes(f){ntFilt=f||'all';$('#ntQ').value='';renderNotes();openOv('#ovNotes')}
function renderNotes(){
  const q=$('#ntQ').value.trim().toLowerCase(),all=ntAll().filter(n=>!q||[n.title,n.value,n.code,n.body].join(' ').toLowerCase().includes(q));
  const arch=n=>n.kind==='coupon'&&(n.used||ntDays(n)<0);
  const act=all.filter(n=>!arch(n)),cp=act.filter(n=>n.kind==='coupon').sort(ntByExp),nt=act.filter(n=>n.kind==='note').sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||(b.updatedAt||0)-(a.updatedAt||0)),ar=all.filter(arch).sort((a,b)=>(b.usedAt||0)-(a.usedAt||0)||ntByExp(b,a));
  const F=[['all','全部',act.length,'#4FE3FF'],['coupon','優惠券',cp.length,'#FF9E5E'],['note','記事',nt.length,'#A98BFF'],['arch','已使用及過期',ar.length,'#8C97B8']];
  $('#ntFilter').innerHTML=F.map(([k,l,n,c])=>`<button class="${ntFilt===k?'on':''}" data-ntf="${k}" style="--c:${c}"><i></i>${l}<em>${n}</em></button>`).join('');
  let h='';
  if(ntFilt==='all'){if(cp.length)h+='<div class="nt-sec">優惠券</div>'+cp.map(ntCard).join('');if(nt.length)h+='<div class="nt-sec">記事</div>'+nt.map(ntCard).join('')}
  else h=(ntFilt==='coupon'?cp:ntFilt==='note'?nt:ar).map(ntCard).join('');
  $('#ntList').innerHTML=h||`<div class="sempty">${q?'找不到相符的內容。':ntFilt==='arch'?'暫無已使用或已過期的優惠券。':'暫無內容。點選上方按鈕新增。'}</div>`;
}
$('#ntQ').addEventListener('input',renderNotes);
function openNote(id,kind){
  const n=id?ntById(id):null;if(id&&!n)return;ntEditing=n;ntKind=n?n.kind:(kind==='note'?'note':'coupon');ntDelArmed=false;
  $('#ntTitle').value=n?n.title:'';$('#ntValue').value=n?n.value||'':'';$('#ntCode').value=n?n.code||'':'';$('#ntExp').value=n?n.exp||'':'';$('#ntBody').value=n?n.body||'':'';
  $('#ntPin').checked=!!(n&&n.pin);$('#ntCal').checked=n?!!n.cal:true;$('#ntPaste').value='';$('#ntPasteBox').open=false;
  $('#ntDel').style.display=n?'':'none';$('#ntDel').textContent='刪除';ntPaintKind();openOv('#ovNote');
}
function ntPaintKind(){
  const c=ntKind==='coupon',n=ntEditing;
  document.querySelectorAll('#ntKind button').forEach(b=>b.classList.toggle('on',b.dataset.k===ntKind));
  $('#ntHead').textContent=(n?'編輯':'新增')+(c?'優惠券':'記事');
  $('#ntTitleL').textContent=c?'商戶或名稱':'標題';$('#ntBodyL').textContent=c?'使用條件及備註':'內容';
  $('.ntcp').style.display=c?'':'none';$('#ntBody').style.minHeight=c?'72px':'150px';
  $('#ntUse').style.display=c&&n?'':'none';$('#ntUse').textContent=n&&n.used?'標記未使用':'標記已使用';
}
$('#ntKind').onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;ntKind=b.dataset.k;ntPaintKind()};
function ntParseLocal(t){
  const s=String(t),o={},p2=x=>String(x).padStart(2,'0'),td=todayStr(),y0=+td.slice(0,4),ds=[];let m;
  const re1=/(20\d{2})\s*[年\/.\-]\s*(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})/g;while((m=re1.exec(s)))ds.push(`${m[1]}-${p2(m[2])}-${p2(m[3])}`);
  const re2=/(\d{1,2})\/(\d{1,2})\/(20\d{2})/g;while((m=re2.exec(s)))ds.push(`${m[3]}-${p2(m[2])}-${p2(m[1])}`);
  if(!ds.length){const re3=/(\d{1,2})\s*月\s*(\d{1,2})\s*[日號]/g;while((m=re3.exec(s))){let d=`${y0}-${p2(m[1])}-${p2(m[2])}`;if(d<td)d=`${y0+1}-${p2(m[1])}-${p2(m[2])}`;ds.push(d)}}
  const ok=ds.filter(okDate).sort();if(ok.length)o.exp=ok[ok.length-1];
  if((m=s.match(/(?:優惠碼|折扣碼|兌換碼|推廣碼|promo\s*code|coupon\s*code|code)\s*[:：]?\s*([A-Za-z0-9][A-Za-z0-9\-]{3,19})/i)))o.code=m[1].toUpperCase();
  if((m=s.match(/滿\s*\$?\s*\d+\s*減\s*\$?\s*\d+|\d+(?:\.\d+)?\s*折|減\s*\$\s*\d+|\$\s*\d+\s*(?:現金券|優惠券|禮券|coupon)|買一送一|第二件半價|免運費/i)))o.value=m[0].replace(/\s+/g,'');
  const lines=s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);o.title=(lines[0]||'').slice(0,30);o.body=lines.slice(1).join('\n').slice(0,1000);
  o.kind=o.value||o.code||o.exp?'coupon':'note';return o;
}
async function ntParseAI(t){
  const sys=`從使用者貼上的文字抽取資料。今天是 ${todayStr()}。只輸出 JSON：{"kind":"coupon 或 note","title":"商戶或標題（簡短）","value":"優惠內容（簡短，例如 滿$200減$30、8折）","code":"優惠碼，沒有則空字串","exp":"到期日 YYYY-MM-DD，沒有則空字串","body":"使用條件及其他重要資料，精簡分行"}。不是優惠券就用 note，並把重點整理在 body。`;
  return parseJSON(await askAI([{role:'system',content:sys},{role:'user',content:String(t).slice(0,3000)}]));
}
$('#ntParse').onclick=async()=>{
  const t=$('#ntPaste').value.trim();if(!t){toast('請先貼上文字');$('#ntPaste').focus();return}
  const b=$('#ntParse');b.disabled=true;b.textContent='正在讀取…';let o=null;
  if(aiOn()){try{o=await ntParseAI(t)}catch(e){o=null}}
  if(!o||typeof o!=='object')o=ntParseLocal(t);
  b.disabled=false;b.textContent='自動填寫';
  if(o.kind==='note'||o.kind==='coupon')ntKind=o.kind;
  if(o.title)$('#ntTitle').value=String(o.title).slice(0,60);if(o.value)$('#ntValue').value=String(o.value).slice(0,40);
  if(o.code)$('#ntCode').value=String(o.code).slice(0,40);if(okDate(o.exp))$('#ntExp').value=o.exp;if(o.body)$('#ntBody').value=String(o.body).slice(0,1000);
  ntPaintKind();$('#ntPasteBox').open=false;toast('已自動填寫，請檢查後儲存');
};
$('#ntSave').onclick=()=>{
  const c=ntKind==='coupon',title=$('#ntTitle').value.trim().slice(0,60),body=$('#ntBody').value.trim().slice(0,1000);
  const value=c?$('#ntValue').value.trim().slice(0,40):'',code=c?$('#ntCode').value.trim().slice(0,40):'',exp=c&&okDate($('#ntExp').value)?$('#ntExp').value:'';
  if(!title&&!body&&!value){toast('請填寫內容');$('#ntTitle').focus();return}
  const now=Date.now(),data={kind:ntKind,title,value,code,exp,body,pin:$('#ntPin').checked,cal:c&&!!exp&&$('#ntCal').checked,updatedAt:now},isNew=!ntEditing;
  if(ntEditing)Object.assign(ntEditing,data);else events.push({id:'nt-'+uid().slice(-9),cfg:'note',used:false,usedAt:0,created:now,...data});
  persist();scheduleSync();closeOv($('#ovNote'));ntRerender();toast(isNew?(c?'已新增優惠券':'已新增記事'):'已儲存');
};
$('#ntUse').onclick=()=>{const n=ntEditing;if(!n)return;n.used=!n.used;n.usedAt=n.used?Date.now():0;n.updatedAt=Date.now();persist();scheduleSync();closeOv($('#ovNote'));ntRerender();toast(n.used?'已標記為已使用':'已標記為未使用')};
$('#ntDel').onclick=()=>{
  const n=ntEditing;if(!n)return;
  if(!ntDelArmed){ntDelArmed=true;$('#ntDel').textContent='再按一次確認';setTimeout(()=>{ntDelArmed=false;$('#ntDel').textContent='刪除'},2500);return}
  n.deleted=true;n.updatedAt=Date.now();persist();scheduleSync();closeOv($('#ovNote'));ntRerender();toast('已刪除');
};
document.addEventListener('click',e=>{
  let b=e.target.closest('[data-ntcopy]');if(b){const n=ntById(b.dataset.ntcopy);if(n&&n.code)copyText(n.code,'優惠碼');return}
  b=e.target.closest('[data-ntuse]');if(b){const n=ntById(b.dataset.ntuse);if(n){n.used=!n.used;n.usedAt=n.used?Date.now():0;n.updatedAt=Date.now();persist();scheduleSync();ntRerender();toast(n.used?`已標記「${n.title||n.value}」為已使用`:'已標記為未使用')}return}
  b=e.target.closest('[data-ntnew]');if(b){const ov=b.closest('.overlay');if(ov&&ov.id!=='ovNotes')closeOv(ov);openNote(null,b.dataset.ntnew);return}
  b=e.target.closest('[data-ntitem]');if(b){openNote(b.dataset.ntitem);return}
  b=e.target.closest('[data-ntopen]');if(b){const ov=b.closest('.overlay');if(ov)closeOv(ov);openNotes();return}
  b=e.target.closest('[data-ntf]');if(b){ntFilt=b.dataset.ntf;renderNotes()}
});
