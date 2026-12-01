/* ---------- 每日簡報 ---------- */
let briefKind='day';
const XBTN='<button class="x" data-close aria-label="關閉"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
function briefHTML(kind){
  const t=todayStr(),tm=ymd(addDays(new Date(),1));
  const tmr=eventsOn(tm).filter(e=>!e.done&&!e.nt);
  if(kind==='eve')return `<h3><span>明日預告</span>${XBTN}</h3><p class="hint" style="margin:-8px 0 14px">${md(tm)}，共 ${tmr.length} 項安排。</p>`+
    (tmr.length?`<div class="blist">${tmr.slice(0,8).map(e=>tdRow(e)).join('')}</div>`:'<p class="hint">明日暫無安排。</p>')+ntBriefLine(1,1)+
    `<div class="actions">${remCandidates(tm).length?`<button class="btn ghost" data-bremd="${tm}">加入提醒事項</button>`:''}<button class="btn primary" data-close>確定</button></div>`;
  const today=eventsOn(t).filter(e=>!e.done&&!e.nt),od=overdueList();
  return `<h3><span>${greetWord()}！</span>${XBTN}</h3><p class="hint" style="margin:-8px 0 14px">${md(t)}</p>
    <div class="brief-stats"><div><b>${today.length}</b><span>今日待辦</span></div><div class="${od.length?'warnc':''}"><b>${od.length}</b><span>逾期事項</span></div><div><b>${tmr.length}</b><span>明日待辦</span></div></div>`+
    (today.length?`<div class="blist">${today.slice(0,6).map(e=>tdRow(e)).join('')}</div>`:'<p class="hint">今日暫無安排。</p>')+
    (today.length>6?`<p class="hint" style="margin:-4px 0 12px">另有 ${today.length-6} 項，請至「今日」頁查看。</p>`:'')+
    ntBriefLine()+(od.length?`<button class="btn ghost" style="width:100%;margin-bottom:10px" data-bmoveall="1">將 ${od.length} 項逾期事項改至今日</button>`:'')+
    `<div class="actions">${remCandidates(t).length?`<button class="btn ghost" data-bremd="${t}">加入提醒事項</button>`:''}<button class="btn primary" data-close data-gotodo="1">進入今日</button></div>`;
}
function showBrief(k){briefKind=k;$('#briefBody').innerHTML=briefHTML(k);openOv('#ovBrief')}
function maybeBrief(){
  if(document.querySelector('.overlay.show')||!live().length)return;
  const t=todayStr(),h=new Date().getHours(),hasTmr=eventsOn(ymd(addDays(new Date(),1))).some(e=>!e.done);
  const eveDue=settings.eve!==false&&h>=20&&store.get('cal.eveDay','')!==t&&hasTmr;
  if(settings.brief!==false&&store.get('cal.briefDay','')!==t){store.set('cal.briefDay',t);if(eveDue){store.set('cal.eveDay',t);showBrief('eve')}else showBrief('day');return}
  if(eveDue){store.set('cal.eveDay',t);showBrief('eve')}
}
$('#briefBody').addEventListener('click',e=>{
  if(e.target.closest('[data-ntitem],[data-ntcopy],[data-ntuse],[data-ntopen]'))return;
  const dn=e.target.closest('[data-done]');if(dn){e.stopPropagation();toggleDone(dn.dataset.done);$('#briefBody').innerHTML=briefHTML(briefKind);return}
  const rm=e.target.closest('[data-bremd]');if(rm){closeOv($('#ovBrief'));sendToReminders(remCandidates(rm.dataset.bremd));return}
  if(e.target.closest('[data-bmoveall]')){moveTo(overdueList().map(x=>x.id),todayStr());return}
  if(e.target.closest('[data-gotodo]')){if(view!=='todo')setView('todo');return}
  const td=e.target.closest('.td');if(td){closeOv($('#ovBrief'));openEditor(events.find(x=>x.id===td.dataset.id))}
});
let lastDay=todayStr();
setInterval(()=>{
  const t=todayStr();
  if(t!==lastDay){lastDay=t;futExpanded=false;if(selected<t)selected=t;if(view!=='ai'){render()}maybeBrief();return}
  if(view==='todo'&&!document.querySelector('.overlay.show')&&document.activeElement?.id!=='qIn'){const y=window.scrollY;render();window.scrollTo(0,y)}
},60000);

