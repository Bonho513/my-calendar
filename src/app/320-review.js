/* ---------- 每週回顧及目標步驟排期 ---------- */
let rvWeek='',rvBusy=false;
const rvRec=w=>events.find(e=>e.cfg==='review'&&e.week===w&&!e.deleted);
const rvRange=w=>{const a=parseYmd(w),b=addDays(a,6);return `${a.getMonth()+1}月${a.getDate()}日 – ${a.getMonth()===b.getMonth()?'':b.getMonth()+1+'月'}${b.getDate()}日`};
const rvMd=ds=>{const d=parseYmd(ds);return `${d.getMonth()+1}月${d.getDate()}日（${WK[d.getDay()]}）`};
const ICON_REVIEW='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16"/><path d="M8 15l3-4 3 2 5-6"/></svg>';
function reviewBanner(){
  const w=rvDueWeek(Date.now(),x=>!!rvRec(x));
  if(!w||!events.some(e=>!e.cfg&&!e.deleted&&e.date>=w&&e.date<=ymd(addDays(parseYmd(w),6))))return '';
  return `<button class="rv-banner" data-rvopen="${w}"><i>${ICON_REVIEW}</i><span><b>${w===startOfWeekStr()?'本週':'上週'}回顧</b><small>花 1 分鐘看看完成了甚麼，再計劃下星期</small></span></button>`;
}
const startOfWeekStr=()=>ymd(startOfWeek(new Date()));
function rvStatTile(n,l){return `<div class="rv-t"><b>${n}</b><span>${l}</span></div>`}
function rvList(title,items,cls){return items.length?`<div class="rv-sec ${cls||''}"><h5>${title}</h5><ul>${items.join('')}</ul></div>`:''}
function renderReview(){
  const w=rvWeek,s=reviewStats(events,w,Date.now(),CATS),rec=rvRec(w),cur=startOfWeekStr(),nxt=ymd(addDays(parseYmd(w),7));
  let h=`<div class="rv-nav"><button data-rvweek="${ymd(addDays(parseYmd(w),-7))}" aria-label="上一週">‹</button><b>${rvRange(w)}${w===cur?'<em>本週</em>':''}</b><button data-rvweek="${nxt}" aria-label="下一週" ${nxt>cur?'disabled':''}>›</button></div>`;
  h+=`<div class="rv-tiles">${rvStatTile(`${s.ev.done}<small>/${s.ev.total}</small>`,'完成行程')}${rvStatTile(fmtH(s.ev.hours)+'<small>小時</small>','已排時間')}${rvStatTile(s.sport+'<small>次</small>','運動')}${rvStatTile(s.lists+'<small>項</small>','完成清單')}</div>`;
  if(s.ev.byCat.length)h+=`<div class="rv-cats">${s.ev.byCat.map(([k,v])=>`<span style="--c:${cv((CATS.find(c=>c[0]===k)||CATS[6])[1])}"><i></i>${k} ${fmtH(v)} 小時</span>`).join('')}</div>`;
  const wins=[...s.life.goalsDone.map(t=>`<li><span class="tg ok">目標達成</span>${esc(t)}</li>`),...s.life.achs.map(t=>`<li><span class="tg">成就</span>${esc(t)}</li>`),...s.life.steps.map(x=>`<li><span class="tg">步驟</span>${esc(x.step)}<small>${esc(x.goal)}</small></li>`)];
  if(s.coupons.used)wins.push(`<li><span class="tg">優惠券</span>用了 ${s.coupons.used} 張</li>`);
  h+=rvList('本週成果',wins);
  const warn=[...s.life.stuck.map(x=>`<li><span class="tg warn">${x.days} 日未有進展</span>${esc(x.title)}<small>下一步：${esc(x.next)}</small><button class="rv-go" data-rvsched="${x.id}|${x.nextId}">排入日曆</button></li>`),
    ...s.life.dueSoon.slice(0,3).map(x=>`<li><span class="tg warn">${x.left?`尚餘 ${x.left} 日`:'今日到期'}</span>${esc(x.title)}</li>`)];
  h+=rvList('需要留意',warn,'warn');
  const nx=[`<li>下星期共 <b>${s.next.total}</b> 個行程${s.next.busiest&&s.next.busiest.count>1?`，最忙是 ${rvMd(s.next.busiest.date)}（${s.next.busiest.count} 個）`:''}</li>`,
    ...s.next.deadlines.map(d=>`<li><span class="tg warn">截止</span>${esc(d.title)}<small>${rvMd(d.date)}</small></li>`),
    ...s.coupons.expiring.map(t=>`<li><span class="tg">優惠券</span>${esc(t)} 下星期到期</li>`)];
  h+=rvList('下星期',nx);
  const ai=rec&&rec.ai;
  if(ai){
    h+=`<div class="rv-ai"><h5>${ICON_SPARK}AI 回顧</h5><p>${esc(ai.summary||'')}</p>`+
      (ai.wins&&ai.wins.length?`<h6>做得好</h6><ul>${ai.wins.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:'')+
      (ai.stuck&&ai.stuck.length?`<h6>卡住了</h6><ul>${ai.stuck.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:'')+
      (ai.next&&ai.next.length?`<h6>下星期建議</h6><ul class="rv-next">${ai.next.map((x,i)=>`<li><span>${esc(x.title)}${okDate(x.date)?`<small>${rvMd(x.date)}</small>`:''}</span>${x.ev&&events.some(e=>e.id===x.ev&&!e.deleted)?'<em>已排入</em>':`<button class="rv-go" data-rvnext="${i}">排入日曆</button>`}</li>`).join('')}</ul>`:'')+
      `<button class="rv-redo" data-rvai>重新撰寫</button></div>`;
  }else{
    h+=`<div class="rv-ai empty"><button class="btn primary" data-rvai style="width:100%">${ICON_SPARK}用 AI 撰寫回顧及下週建議</button><p class="hint">會傳送本週統計、目標及步驟名稱給 AI 服務，不會傳送備忘錄內容。</p></div>`;
  }
  h+=`<div class="field" style="margin-top:16px"><label for="rvNote">我的反思（可留空）</label><textarea id="rvNote" style="min-height:64px" placeholder="這星期最大的收穫是…">${esc(rec&&rec.note||'')}</textarea></div>`;
  $('#rvBody').innerHTML=h;
}
function openReview(w){
  rvWeek=w&&okDate(w)?ymd(startOfWeek(parseYmd(w))):rvDueWeek(Date.now(),x=>!!rvRec(x))||startOfWeekStr();
  renderReview();openOv('#ovReview');
}
function rvSave(patch){
  const w=rvWeek,id='rv-'+w;let r=events.find(e=>e.id===id);
  if(!r){r={id,created:Date.now()};events.push(r)}
  delete r.deleted;Object.assign(r,{cfg:'review',week:w},patch,{updatedAt:Date.now()});persist();scheduleSync();return r;
}
async function rvWrite(){
  if(rvBusy)return;rvBusy=true;
  const b=document.querySelector('[data-rvai]');if(b){b.disabled=true;b.innerHTML='<span class="spin"></span>撰寫中…'}
  try{
    const s=reviewStats(events,rvWeek,Date.now(),CATS);
    const goals=lfGoals().filter(g=>g.status!=='done').slice(0,8).map(g=>({id:g.id,title:g.title,area:lfN(g.area),due:g.due||'',steps:(g.steps||[]).map(x=>({id:x.id,t:x.t,done:!!x.done}))}));
    const wkEv=events.filter(e=>!e.cfg&&!e.deleted&&e.date>=s.week.start&&e.date<=s.week.end).slice(0,30).map(e=>({t:e.title,d:e.date,done:!!e.done}));
    const nMon=ymd(addDays(parseYmd(rvWeek),7)),nSun=ymd(addDays(parseYmd(rvWeek),13));
    const sys=`你是用戶的個人效率教練。用繁體中文書面語（香港用字）撰寫每週回顧，語氣溫暖而直接，不要說空話，不要捏造數據。
只輸出 JSON：{"summary":"兩至三句總結：肯定一項成果，再指出下星期最重要的一件事","wins":["最多 3 項具體成果"],"stuck":["最多 2 項卡住的地方及可能原因"],"next":[{"title":"下星期具體行動（15 字內）","goalId":"相關目標 id，沒有則留空","stepId":"相關步驟 id，沒有則留空","date":"${nMon} 至 ${nSun} 之間的建議日子"}]}
next 最多 3 項，優先推進「需要留意」的目標的下一步，並避開下星期最忙的日子。`;
    const user=JSON.stringify({週:s.week,統計:s,本週行程:wkEv,進行中目標:goals});
    const out=parseJSON(await askAI([{role:'system',content:sys},{role:'user',content:user}]));
    const okG=id=>goals.find(g=>g.id===id);
    const clean={summary:String(out.summary||'').slice(0,400),wins:(out.wins||[]).slice(0,3).map(x=>String(x).slice(0,80)),stuck:(out.stuck||[]).slice(0,2).map(x=>String(x).slice(0,80)),
      next:(out.next||[]).slice(0,3).map(x=>{const g=okG(x.goalId),st=g&&g.steps.find(y=>y.id===x.stepId&&!y.done);return {title:String(x.title||'').slice(0,40),date:okDate(x.date)&&x.date>=nMon&&x.date<=nSun?x.date:'',goalId:g?g.id:'',stepId:st?st.id:''}}).filter(x=>x.title)};
    rvSave({ai:clean,stats:{done:s.ev.done,total:s.ev.total,hours:s.ev.hours,sport:s.sport}});
  }catch(e){toast(netErr(e.message||String(e)),4500)}
  rvBusy=false;renderReview();
}
/* ---------- 目標步驟 ↔ 日曆行程 ---------- */
const LF_CAT={事業:'工作',學習:'學習',健康:'健康',財務:'其他',家庭:'生活',人際:'生活',興趣:'生活',旅遊:'生活'};
function goalSchedule(gid,sid,date,title){
  const g=events.find(e=>e.id===gid&&e.cfg==='goal'&&!e.deleted),st=g&&(g.steps||[]).find(x=>x.id===sid);
  const d=okDate(date)?date:rvPickDay(events,todayStr());
  const color=(CATS.find(c=>c[0]===LF_CAT[lfN(g?g.area:0)])||CATS[6])[1];
  const ev={id:uid(),title:String(title||(st&&st.t)||'目標步驟').slice(0,60),date:d,allDay:true,start:'',end:'',location:'',notes:g?`目標：${g.title}`:'',color,done:false,updatedAt:Date.now()};
  if(st){ev.gl=g.id;ev.gs=st.id;st.ev=ev.id;g.updatedAt=Date.now()}
  events.push(ev);persist();scheduleSync();
  return ev;
}
/* 行程完成 → 步驟完成（反之亦然） */
function goalLinkDone(ev){
  if(!ev||!ev.gl)return;
  const g=events.find(e=>e.id===ev.gl&&e.cfg==='goal'&&!e.deleted),st=g&&(g.steps||[]).find(x=>x.id===ev.gs);
  if(!st||!!st.done===!!ev.done)return;
  st.done=!!ev.done;st.doneAt=st.done?Date.now():0;g.updatedAt=Date.now();persist();
  if(st.done&&(g.steps||[]).every(x=>x.done))setTimeout(()=>toast(`「${g.title}」所有步驟已完成，可以到人生規劃標記達成`,4500),600);
}
function goalStepsToEvents(g){
  const now=Date.now();
  for(const x of g.steps||[]){if(!x.ev)continue;const e=events.find(y=>y.id===x.ev&&!y.deleted);if(e&&!!e.done!==!!x.done){e.done=!!x.done;e.updatedAt=now}}
}
const stepEv=x=>x&&x.ev?events.find(e=>e.id===x.ev&&!e.deleted):null;
function glCommit(){
  if(!lfCur)return;
  Object.assign(lfCur,{title:$('#glTitle').value.trim()||lfCur.title,area:lfArea,hz:lfHz,due:$('#glDue').value||'',why:$('#glWhy').value.trim(),steps:lfSteps,updatedAt:Date.now()});persist();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-glsch]');if(!b)return;
  if(!lfCur){toast('請先儲存目標，再排入日曆');return}
  const x=lfSteps[+b.dataset.glsch];if(!x)return;
  const ex=stepEv(x);closeOv($('#ovGoal'));closeOv($('#ovLife'));
  if(ex){openEditor(ex);return}
  glCommit();const ev=goalSchedule(lfCur.id,x.id);lfRerender();toast(`已排入 ${rvMd(ev.date)}，可以再修改`);openEditor(ev);
});
$('#ovReview').addEventListener('click',e=>{
  const t=e.target;
  const wb=t.closest('[data-rvweek]');if(wb){rvWeek=wb.dataset.rvweek;renderReview();return}
  if(t.closest('[data-rvai]')){rvWrite();return}
  const sc=t.closest('[data-rvsched]');if(sc){const[g,s]=sc.dataset.rvsched.split('|');const ev=goalSchedule(g,s);closeOv($('#ovReview'));toast(`已排入 ${rvMd(ev.date)}，可以再修改`);openEditor(ev);return}
  const nx=t.closest('[data-rvnext]');if(nx){const r=rvRec(rvWeek),x=r&&r.ai&&r.ai.next[+nx.dataset.rvnext];if(!x)return;const ev=goalSchedule(x.goalId,x.stepId,x.date,x.title);x.ev=ev.id;rvSave({ai:r.ai});renderReview();toast(`已排入 ${rvMd(ev.date)}`);return}
});
$('#ovReview').addEventListener('change',e=>{if(e.target.id==='rvNote')rvSave({note:e.target.value.trim().slice(0,1000)})});
document.addEventListener('click',e=>{const o=e.target.closest('[data-rvopen]');if(o){const ov=o.closest('.overlay');if(ov)closeOv(ov);openReview(o.dataset.rvopen||'')}});
